import {changeRoom} from './room.mjs'
import {randomUUID} from 'node:crypto'
import { DynamoDBClient, PutItemCommand, DeleteItemCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb'
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi'

export function createHandler(db, gateway, table) {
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
        if(name!==undefined&&(typeof name!=='string'||!/^([a-zA-Z0-9_][a-zA-Z0-9_ -]{0,15})?$/.test(name)||name!==name.trim()))return {statusCode:400}
        if(chat!==undefined&&(typeof chat!=='string'||!chat.trim()||chat.length>90||/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(chat)))return {statusCode:400}
        // Cosmetic hints only. No inventory, damage, or target data is accepted.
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
        await changeRoom(db,table,room,connectionId,{x,z,seq,heading,steps,kit,clip,hp,max,level,name,chat,push:data.push===true},send)
        break
      }
      default:
        return {statusCode: 400}
    }
    return {statusCode: 200}
  }
}

export const handler = createHandler(
  new DynamoDBClient({}),
  new ApiGatewayManagementApiClient({endpoint: process.env.CALLBACK}),
  process.env.TABLE
)
