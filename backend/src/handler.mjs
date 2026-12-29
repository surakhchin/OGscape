import {validGoal} from './movement.mjs'
import {spawns} from './rules.mjs'
import {LambdaClient,InvokeCommand} from '@aws-sdk/client-lambda'
import {validPvp} from './pvp.mjs'
import {validEncounter} from './encounters.mjs'
import {changeRoom} from './room.mjs'
import {randomUUID} from 'node:crypto'
import { DynamoDBClient, PutItemCommand, DeleteItemCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb'
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi'

export function createHandler(db, gateway, table, wake) {
  return async ({requestContext: {routeKey, connectionId}, body}) => {
    const key = {connectionId: {S: connectionId}}
    const send=(ConnectionId,message)=>gateway.send(new PostToConnectionCommand({
      ConnectionId, Data:Buffer.from(JSON.stringify(message))
    }))
    switch (routeKey) {
      case '$connect':
        // Fallback cleanup when a disconnect event never arrives.
        await db.send(new PutItemCommand({
          TableName: table,
          Item: {...key, playerId:{S:randomUUID()}, expiresAt: {N: String(Math.floor(Date.now() / 1000) + 7200)}}
        }))
        break
      case '$disconnect': {
        const {Attributes}=await db.send(new DeleteItemCommand({TableName:table,Key:key,ReturnValues:'ALL_OLD'}))
        if(Attributes?.lobby)await changeRoom(db,table,Attributes.lobby.S,connectionId,null,send)
        break
      }
      case 'ping':
        await send(connectionId,{action:'pong'})
        break
      case 'sync': {
        let data
        try { data = JSON.parse(body) } catch { return {statusCode:400} }
        const {x,z,seq,room='world',heading,steps='',kit,clip,hp,max,level,name,chat} = data ?? {}
        if(data?.resume!==undefined&&(seq!==1||typeof data.resume!=='string'||
          !/^[a-f0-9-]{36}$/.test(data.resume)))return {statusCode:400}
        if(!validGoal(data?.walk)||data?.charge!==undefined&&
          (!Number.isInteger(data.charge)||!spawns[data.charge]))return {statusCode:400}
        if(name!==undefined&&(typeof name!=='string'||!/^([a-zA-Z0-9_][a-zA-Z0-9_ -]{0,15})?$/.test(name)||name!==name.trim()))return {statusCode:400}
        if(chat!==undefined&&(typeof chat!=='string'||!chat.trim()||chat.length>90||/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(chat)))return {statusCode:400}
        if(!data||!validEncounter(data)||!validPvp(data.pvp)||(data.pvp&&!max))return {statusCode:400}
        // Appearance is cosmetic. Inventory and loot contents stay out of requests.
        if(kit!==undefined&&(typeof kit!=='string'||kit.length>160||!/^[a-zA-Z |\-]*$/.test(kit)))return {statusCode:400}
        if(clip!==undefined&&(typeof clip!=='string'||!/^[A-Za-z: ]{1,24}$/.test(clip)))return {statusCode:400}
        if([hp,max,level].some(n=>n!==undefined)&&
          (!Number.isInteger(level)||level<1||level>99||!Number.isInteger(max)||max<1||max>216||
           !Number.isInteger(hp)||hp<0||hp>max))return {statusCode:400}
        if (!Number.isInteger(x) || !Number.isInteger(z) || x < -76 || x > 50 ||
            z < -44 || z > 44 || !Number.isSafeInteger(seq) || seq < 1 ||
            (heading!==undefined&&(!Number.isFinite(heading)||Math.abs(heading)>Math.PI))||
            typeof steps!=='string'||!/^[NESW]{0,4}$/.test(steps)||
            typeof room !== 'string' || !/^(world|test-[a-f0-9-]{36})$/.test(room)) return {statusCode:400}
        // Bind each connection to one room. Old clients can still request snapshots.
        if(seq===1){
          try{
            await db.send(new UpdateItemCommand({
              TableName:table,Key:key,
              ConditionExpression:'attribute_exists(connectionId) AND (attribute_not_exists(#room) OR #room=:room)',
              UpdateExpression:'SET #room=:room',
              ExpressionAttributeNames:{'#room':'lobby'},
              ExpressionAttributeValues:{':room':{S:room}}
            }))
          }catch(error){
            if(error.name==='ConditionalCheckFailedException')return {statusCode:409}
            throw error
          }
        }
        await changeRoom(db,table,room,connectionId,{x,z,seq,heading,steps,walk:data.walk,charge:data.charge,kit,clip,hp,max,level,name,chat,hits:data.hits,follow:data.follow,claim:data.claim,pvp:data.pvp,push:data.push===true},send,{resume:data.resume,wake:room==='world'?wake:undefined})
        break
      }
      default:
        return {statusCode: 400}
    }
    return {statusCode: 200}
  }
}

const lambda=new LambdaClient({maxAttempts:1})
const handle = createHandler(
  new DynamoDBClient({}),
  new ApiGatewayManagementApiClient({endpoint: process.env.CALLBACK}),
  process.env.TABLE,
  process.env.SIMULATION?event=>lambda.send(new InvokeCommand({
    FunctionName:process.env.SIMULATION,InvocationType:'Event',
    Payload:Buffer.from(JSON.stringify(event))
  }),{abortSignal:AbortSignal.timeout(2000)}):undefined
)

export async function handler(event,context){
  try{
    return await handle(event)
  }catch(error){
    const {requestId,routeKey}=event.requestContext
    console.error('Socket request failed',{
      requestId,routeKey,lambdaRequestId:context.awsRequestId,
      error:error.name,serviceStatus:error.$metadata?.httpStatusCode
    })
    throw error
  }
}
