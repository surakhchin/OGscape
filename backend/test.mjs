import test from 'node:test'
import assert from 'node:assert/strict'
import {createHandler} from './src/handler.mjs'

const event = routeKey => ({
  requestContext: {routeKey, connectionId: 'caller'},
  body: '{"connectionId":"someone-else"}'
})

test('connect writes an expiring record and disconnect deletes the same key', async () => {
  const calls = []
  const handler = createHandler({send: cmd => calls.push(cmd)}, null, 'players')
  const now = Math.floor(Date.now() / 1000)
  assert.equal((await handler(event('$connect'))).statusCode, 200)
  const [put] = calls
  assert.equal(put.constructor.name, 'PutItemCommand')
  assert.equal(put.input.TableName, 'players')
  assert.deepEqual(put.input.Item.connectionId, {S:'caller'})
  assert.ok(Math.abs(Number(put.input.Item.expiresAt.N) - now - 7200) <= 1)
  await handler(event('$disconnect'))
  assert.equal(calls[1].constructor.name, 'DeleteItemCommand')
  assert.deepEqual(calls[1].input, {TableName:'players', Key:{connectionId:{S:'caller'}}})
})

test('ping replies only to the gateway-provided caller', async () => {
  const calls = []
  const handler = createHandler(null, {send: cmd => calls.push(cmd)})
  await handler(event('ping'))
  assert.equal(calls[0].input.ConnectionId, 'caller')
  assert.deepEqual(JSON.parse(calls[0].input.Data), {action:'pong'})
  assert.equal((await handler(event('move'))).statusCode, 400)
  assert.equal(calls.length, 1)
})

test('failed writes do not accept a connection', async () => {
  const handler = createHandler({send: async () => { throw Error('write failed') }})
  await assert.rejects(handler(event('$connect')), /write failed/)
})

test('sync uses caller identity and excludes self, expired records and test rooms', async()=>{
  const calls=[]
  const row=(id,ttl=Date.now(),room='world')=>({
    connectionId:{S:id},playerId:{S:'public-'+id},px:{N:'4'},pz:{N:'2'},
    expiresAt:{N:String(ttl)},lobby:{S:room}
  })
  const handler=createHandler({send(cmd){
    calls.push(cmd.input)
    return {Items:[row('caller'),row('other'),row('old',1),row('test',Date.now(),'test')]}
  }},{send:cmd=>calls.push(cmd.input)},'players')
  for(const body of ['{','null','{"x":99,"z":0,"seq":1}','{"x":1,"z":0.5,"seq":2}']){
    assert.equal((await handler({...event('sync'),body})).statusCode,400)
  }
  assert.equal(calls.length,0)
  await handler({...event('sync'),body:JSON.stringify({connectionId:'other',x:-5,z:1,seq:1})})
  assert.equal(calls[0].Key.connectionId.S,'caller')
  assert.equal(calls[0].ExpressionAttributeValues[':x'].N,'-5')
  assert.equal(calls[2].ConnectionId,'caller')
  assert.deepEqual(JSON.parse(calls[2].Data),{action:'world',seq:1,players:[{id:'public-other',x:4,z:2}]})
})
