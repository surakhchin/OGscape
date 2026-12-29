import {setTimeout as sleep} from 'node:timers/promises'
import {DynamoDBClient} from '@aws-sdk/client-dynamodb'
import {ApiGatewayManagementApiClient,PostToConnectionCommand} from '@aws-sdk/client-apigatewaymanagementapi'
import {changeRoom} from './room.mjs'

const db=new DynamoDBClient({})
const gateway=new ApiGatewayManagementApiClient({endpoint:process.env.CALLBACK})
const send=(ConnectionId,message)=>gateway.send(new PostToConnectionCommand({
  ConnectionId,Data:Buffer.from(JSON.stringify(message))
}))

export async function runSimulation({room,ticket},context,store,table,push,clock=Date.now,pause=sleep){
  if(room!=='world'||!ticket||!context.awsRequestId)return
  const worker={ticket,owner:context.awsRequestId}
  // Heartbeats rotate the ticket before timeout. Never recursively invoke.
  while(context.getRemainingTimeInMillis()>15000){
    const wait=await changeRoom(store,table,room,null,null,push,{worker,clock})
    if(!wait)return
    await pause(wait)
  }
}

export const handler=(event,context)=>runSimulation(event,context,db,process.env.TABLE,send)
