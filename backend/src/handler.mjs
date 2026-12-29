import { DynamoDBClient, PutItemCommand, DeleteItemCommand } from '@aws-sdk/client-dynamodb'
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi'

export function createHandler(db, gateway, table) {
  return async ({requestContext: {routeKey, connectionId}}) => {
    const key = {connectionId: {S: connectionId}}
    switch (routeKey) {
      case '$connect':
        // Fallback cleanup when a disconnect event never arrives.
        await db.send(new PutItemCommand({
          TableName: table,
          Item: {...key, expiresAt: {N: String(Math.floor(Date.now() / 1000) + 7200)}}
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
