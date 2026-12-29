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
  assert.deepEqual(calls[1].input, {TableName:'players', Key:{connectionId:{S:'caller'}}, ReturnValues:'ALL_OLD'})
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

import {testDb} from './test-db.mjs'

function setup(){
  const db=testDb(), messages=[]
  const handler=createHandler(db,{send:({input})=>messages.push([input.ConnectionId,JSON.parse(input.Data)])},'players')
  const run=(connectionId,routeKey,body)=>handler({requestContext:{connectionId,routeKey},body:JSON.stringify(body)})
  const join=async(id,x,room='world')=>{
    await run(id,'$connect')
    return run(id,'sync',{seq:1,x,z:0,push:true,room,connectionId:'spoof'})
  }
  return {db,messages,run,join}
}

test('idle observer receives nearby joins, movement, range exits and disconnects',async()=>{
  const {messages,run,join}=setup()
  await join('a',0)
  await join('b',1)
  const view=()=>messages.filter(([id])=>id==='a').map(([,msg])=>msg)
  const [peer]=view().at(-1).players
  assert.deepEqual(Object.keys(peer),['id','x','z','steps','seq'])
  assert.notEqual(peer.id,'b')
  assert.equal(view().length,2)
  await join('far',40)
  await join('isolated',1,'test-'+crypto.randomUUID())
  const move=(seq,x)=>run('b','sync',{seq,x,z:0,push:true})
  await move(2,1)
  assert.equal(view().length,2)
  await move(3,3)
  await move(2,2)
  assert.deepEqual(view().at(-1).players,[{...peer,x:3,seq:3}])
  await move(4,26)
  assert.deepEqual(view().at(-1).players,[])
  await move(5,2)
  assert.equal(view().at(-1).players.length,1)
  await run('b','$disconnect')
  await move(6,4)
  assert.deepEqual(view().at(-1).players,[])
})

test('concurrent updates survive contention and stale players expire',async()=>{
  const {db,messages,run,join}=setup()
  await Promise.all([join('a',1),join('b',2)])
  const row=db.rows.get('room:world')
  const players=JSON.parse(row.roster.S)
  assert.equal(players.length,2)
  players.find(p=>p.socket==='b').until=0
  row.roster.S=JSON.stringify(players)
  await run('a','sync',{seq:2,x:1,z:0})
  assert.deepEqual(messages.at(-1)[1].players,[])
})

test('invalid coordinates, forged identities and room changes cannot create peers',async()=>{
  const {db,run,join}=setup()
  for(const x of [99,1.5,'3',null]){
    assert.equal((await run('a','sync',{x,z:0,seq:1})).statusCode,400)
  }
  assert.equal(db.rows.size,0)
  await join('a',0)
  assert.equal((await run('a','sync',{x:1,z:0,seq:1,room:'test-'+crypto.randomUUID()})).statusCode,409)
  assert.equal(db.rows.size,2)
})

test('turns and canceled paths reach idle peers, malformed motion is rejected',async()=>{
  const {messages,run,join}=setup()
  await join('a',0)
  await join('b',1)
  const send=(seq,heading,steps)=>run('b','sync',{seq,x:1,z:0,heading,steps,push:true})
  const view=()=>messages.filter(([id])=>id==='a').at(-1)[1].players[0]
  await send(2,1,'EESS')
  assert.equal(view().steps,'EESS')
  await send(3,1,'')
  assert.equal(view().steps,'')
  await send(4,-2,'')
  assert.equal(view().heading,-2)
  for(const args of [[4,''],[0,'EEEEE'],[0,'X'],[0,{}]]){
    assert.equal((await send(5,...args)).statusCode,400)
  }
  assert.equal(view().seq,4)
})

test('appearance persists across moves, changes while idle and clears on unequip',async()=>{
  const {messages,run,join}=setup()
  await join('a',0)
  await join('b',1)
  const send=(seq,extra)=>run('b','sync',{seq,x:1,z:0,push:true,hp:19,max:20,level:3,...extra})
  const view=()=>messages.filter(([id])=>id==='a').at(-1)[1].players[0]
  const kit='Dragon scimitar|Rune shield|Helm|Cloak'
  await send(2,{kit,inventory:['coins']})
  assert.equal(view().kit,kit)
  assert.equal(view().inventory,undefined)
  await send(3,{x:2})
  assert.equal(view().kit,kit)
  await send(4,{x:2,clip:'Melee:Accurate'})
  assert.deepEqual(view().attack,{seq:4,clip:'Melee:Accurate'})
  await send(5,{x:2,hp:12})
  assert.equal(view().hp,12)
  assert.equal(view().attack.seq,4)
  await send(6,{x:2,hp:12,kit:''})
  assert.equal(view().kit,'')
  for(const bad of [{kit:{}},{kit:'x'.repeat(161)},{level:101},{hp:21},{clip:['Bolt']}]){
    assert.equal((await send(7,bad)).statusCode,400)
  }
  assert.equal(view().seq,6)
})

test('nearby speech is bounded, rate limited and separate from identity',async()=>{
  const {messages,run,join}=setup()
  await join('a',0)
  await join('b',1)
  await join('far',40)
  messages.length=0
  const send=(seq,fields)=>run('b','sync',{seq,x:1,z:0,push:true,...fields})
  const view=()=>messages.filter(([id])=>id==='a').at(-1)[1].players[0]
  await send(2,{name:'Oak',chat:'Hello!',id:'fake'})
  assert.equal(view().name,'Oak')
  assert.notEqual(view().id,'fake')
  assert.deepEqual(view().speech,{text:'Hello!',seq:2})
  await send(3,{chat:'spam',x:2})
  assert.equal(view().speech.seq,2)
  assert.equal(view().name,'Oak')
  assert.equal(view().x,2)
  await send(4,{name:''})
  assert.equal(view().name,'')
  assert.ok(!messages.some(([id])=>id==='far'))
  for(const fields of [{name:'<bad>'},{chat:[]},{chat:'a'.repeat(91)},{chat:'a\nb'}]){
    assert.equal((await send(5,fields)).statusCode,400)
  }
})
