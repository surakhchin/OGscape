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
