import {randomUUID} from 'node:crypto'
import { DynamoDBClient, PutItemCommand, DeleteItemCommand, UpdateItemCommand, ScanCommand } from '@aws-sdk/client-dynamodb'
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi'

export function createHandler(db, gateway, table) {
  return async ({requestContext: {routeKey, connectionId}, body}) => {
    const key = {connectionId: {S: connectionId}}
    switch (routeKey) {
      case '$connect':
        // Fallback cleanup when a disconnect event never arrives.
        await db.send(new PutItemCommand({
          TableName: table,
          Item: {...key, playerId:{S:randomUUID()}, expiresAt: {N: String(Math.floor(Date.now() / 1000) + 7200)}}
        }))
        break
      case '$disconnect':
        await db.send(new DeleteItemCommand({TableName: table, Key: key}))
        break
      case 'ping':
        await gateway.send(new PostToConnectionCommand({
          ConnectionId: connectionId,
          Data: Buffer.from(JSON.stringify({action: 'pong'}))
        }))
        break
      case 'sync': {
        let data
        try { data = JSON.parse(body) } catch { return {statusCode:400} }
        const {x,z,seq,room='world'} = data ?? {}
        if (!Number.isInteger(x) || !Number.isInteger(z) || x < -76 || x > 50 ||
            z < -44 || z > 44 || !Number.isSafeInteger(seq) || seq < 1 ||
            typeof room !== 'string' || !/^(world|test-[a-f0-9-]{36})$/.test(room)) return {statusCode:400}
        const now = Math.floor(Date.now()/1000)
        // Never recreate a disconnected player or overwrite a newer position.
        try {
          await db.send(new UpdateItemCommand({
            TableName:table, Key:key,
            ConditionExpression:'attribute_exists(connectionId) AND (attribute_not_exists(seqNo) OR seqNo < :s)',
            UpdateExpression:'SET px=:x, pz=:z, seqNo=:s, lobby=:r, expiresAt=:t',
            ExpressionAttributeValues:{
              ':x':{N:String(x)}, ':z':{N:String(z)}, ':s':{N:String(seq)},
              ':r':{S:room}, ':t':{N:String(now+20)}
            }
          }))
        } catch (error) {
          if (error.name === 'ConditionalCheckFailedException') return {statusCode:409}
          throw error
        }
        // Bound reads and response size for this small test world.
        const {Items} = await db.send(new ScanCommand({
          TableName:table, ConsistentRead:true, Limit:64,
          ProjectionExpression:'connectionId, playerId, px, pz, expiresAt, lobby'
        }))
        const players = Items.filter(p => p.connectionId.S !== connectionId &&
          p.lobby?.S === room && Number(p.expiresAt.N)>now)
          .map(p => ({id:p.playerId.S,x:Number(p.px.N),z:Number(p.pz.N)}))
          .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z)).slice(0,12)
        await gateway.send(new PostToConnectionCommand({
          ConnectionId: connectionId, Data: Buffer.from(JSON.stringify({action:'world',seq,players}))
        }))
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
