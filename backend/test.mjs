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

// Isolated API fixtures can place actors directly. Production movement
// tests and worker tests use the actual world spawn and timer code.
const fixture='test-'+crypto.randomUUID()
function setup(wake,defaultRoom=wake?'world':fixture){
  const db=testDb(), messages=[]
  const handler=createHandler(db,{send:({input})=>messages.push([input.ConnectionId,JSON.parse(input.Data)])},'players',wake)
  const run=(connectionId,routeKey,body)=>handler({requestContext:{connectionId,routeKey},body:JSON.stringify(body&&{room:defaultRoom,...body})})
  const join=async(id,x,room=defaultRoom)=>{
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
  const row=db.rows.get('room:'+fixture)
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

test('one shared kill, contested pickup, respawn and stale life rejection',async()=>{
  const {db,run,join,messages}=setup()
  await join('a',4)
  await join('b',6)
  const sync=(id,seq,extra)=>run(id,'sync',{x:id==='a'?4:6,z:0,seq,push:true,...extra})
  const hit={id:0,life:0,kind:'Melee',damage:12}
  await Promise.all(['a','b'].map(id=>sync(id,2,{hits:[hit]})))
  const replies=seq=>messages.map(([,m])=>m).filter(m=>m.seq===seq)
  assert.equal(replies(2).filter(m=>m.receipt.hits[0].kill).length,1)
  assert.equal(replies(2).reduce((n,m)=>n+m.receipt.hits[0].damage,0),20)
  const {scene}=messages.at(-1)[1]
  assert.equal(scene.npcs[0].hp,0)
  assert.equal(scene.drops.length,1)
  const claim=scene.drops[0].id
  await Promise.all(['a','b'].map(id=>sync(id,3,{claim})))
  assert.equal(replies(3).filter(m=>m.receipt.loot?.Coins===30).length,1)
  assert.equal(replies(3).filter(m=>m.receipt.loot===null).length,1)
  assert.equal(messages.at(-1)[1].scene.drops.length,0)
  const row=db.rows.get('room:'+fixture),state=JSON.parse(row.scene.S)
  state.npcs[0].revive=Date.now()-1
  row.scene.S=JSON.stringify(state)
  await sync('a',4,{hits:[hit]})
  const revived=replies(4)[0].scene.npcs[0]
  assert.equal(revived.life,1)
  assert.equal(revived.hp,20)
  await sync('b',4,{hits:[{...hit,life:1}]})
  assert.equal(replies(4)[1].scene.npcs[0].hp,8)
})

test('invalid attacks, remote pickup and unauthorized NPC movement are rejected',async()=>{
  const {run,join,messages}=setup()
  await join('a',4)
  await join('b',12)
  const hit={id:0,life:0,kind:'Melee',damage:1}
  const sync=(id,x,seq,extra)=>run(id,'sync',{x,z:0,seq,push:true,...extra})
  for(const extra of [{hits:[null]},{hits:[{...hit,damage:-1}]},{hits:[{...hit,id:99}]},{claim:'coins'}]){
    assert.equal((await sync('a',4,2,extra)).statusCode,400)
  }
  await sync('a',4,2,{hits:[hit]})
  await sync('b',12,2,{hits:[hit],follow:{id:0,life:0,x:6,z:0}})
  const npc=messages.at(-1)[1].scene.npcs[0]
  assert.equal(npc.x,5)
  assert.equal(npc.hp,19)
  await sync('a',4,3,{hits:[{...hit,damage:20}]})
  const claim=messages.at(-1)[1].scene.drops[0].id
  await sync('b',12,3,{claim})
  assert.equal(messages.at(-1)[1].receipt.loot,null)
  assert.equal(messages.at(-1)[1].scene.drops.length,1)
})

test('NPC pursuit and retaliation reach observers and late joiners',async()=>{
  const {run,join,messages}=setup()
  await join('a',8)
  await join('b',7)
  await run('a','sync',{seq:2,x:8,z:0,push:true,hits:[{id:0,life:0,kind:'Bow',damage:3}]})
  await run('a','sync',{seq:3,x:8,z:0,push:true,follow:{id:0,life:0,x:6,z:0,swing:'Melee'}})
  const npc=id=>messages.filter(([to])=>to===id).at(-1)[1].scene.npcs[0]
  assert.equal(npc('b').x,6)
  assert.equal(npc('b').swing.kind,'Melee')
  assert.equal(npc('b').aggro,false)
  assert.equal(npc('a').aggro,true)
  await join('late',9)
  assert.equal(npc('late').hp,17)
  assert.equal(npc('late').x,6)
})

test('long shots reach both nearby observers and players near the target',async()=>{
  const {run,join,messages}=setup()
  await join('archer',-24)
  await join('friend',-23)
  await join('watcher',6)
  const hits=[{kind:'Bow',style:'Long range',rocket:true,id:0,life:0,damage:3}]
  const send=(seq,x,extra)=>run('archer','sync',{seq,x,z:0,push:true,...extra})
  await send(2,-24,{hits})
  const last=id=>messages.filter(([to])=>to===id).at(-1)[1]
  assert.deepEqual(last('archer').volleys,[])
  assert.equal(last('watcher').players.length,0)
  for(const id of ['friend','watcher']){
    assert.deepEqual(last(id).volleys[0].list,hits)
    assert.equal(last(id).volleys[0].x,-24)
  }
  await send(3,-23,{kit:'Rune shield'})
  assert.equal(last('friend').volleys[0].seq,2)
  assert.equal(last('friend').volleys[0].list[0].rocket,true)
})

const profile=(extra={})=>({
  enabled:true,mode:'Melee',prayer:null,style:'Accurate',spell:'Bolt',
  stock:{Apple:3,Pie:1,Arrows:10,Fire:10,Water:10,Earth:10},...extra
})

test('Open attacks lock three rounds and support retreat and pursuit',async()=>{
  const {run,join,messages,db}=setup()
  await join('a',6)
  await join('b',7)
  const last=id=>messages.filter(([to])=>to===id).at(-1)[1].pvp
  const seq={a:1,b:1}
  const send=(id,extra={},x=id==='a'?6:7)=>run(id,'sync',{
    seq:++seq[id],x,z:0,push:true,hp:90,max:90,level:10,pvp:profile(extra)
  })
  await send('a')
  await send('b')
  // A normal click from an older tab sends the empty opener as JSON null.
  await send('a',{target:last('b').id,command:'attack',ability:null})
  assert.equal(last('b').bout.stage,'locked')
  assert.ok(last('b').hp<90)
  assert.equal(last('a').bout.stage,'locked')
  await send('a',{command:'retreat',rounds:99},12)
  assert.equal(last('a').x,6)
  assert.equal(last('a').bout.rounds,1)
  const advance=()=>{
    const row=db.rows.get('room:'+fixture),players=JSON.parse(row.roster.S)
    for(const p of players){if(p.bout)p.bout.next=0;p.reload=0;p.stunned=0}
    row.roster.S=JSON.stringify(players)
  }
  await Promise.all([send('a'),send('b')])
  assert.equal(last('a').bout.rounds,1)
  assert.equal(last('b').bout.rounds,1)
  assert.ok(last('a').hp<90)
  advance()
  await send('a',{command:'Apple'})
  assert.equal(last('a').spent.Apple,1)
  assert.equal(last('a').fx.food,'Apple')
  advance()
  await send('a',{mode:'Bow'})
  assert.equal(last('a').spent.Arrows,1)
  assert.equal(last('a').spent.Apple,1)
  assert.equal(last('a').bout.rounds,3)
  await send('a',{command:'retreat'})
  assert.equal(last('b').bout,undefined)
  const foe=last('a').id
  await send('b',{command:'attack',target:foe})
  assert.equal(last('b').bout,undefined)
  advance()
  await send('a',{},11)
  await send('b',{command:'attack',target:foe})
  assert.equal(last('b').bout,undefined)
  await send('b',{command:'attack',target:foe},10)
  assert.equal(last('a').bout.stage,'locked')
  assert.equal(last('b').bout.rounds,1)
  await run('a','$disconnect')
  assert.equal(last('b').bout,undefined)
})

import {advancePvp,validPvp} from './src/pvp.mjs'
test('PvP validates supplies and protects sanctuaries, resolves prayer, spells and knockout',()=>{
  assert.equal(validPvp(profile({stock:{Apple:-10}})),false)
  assert.equal(validPvp(profile({spell:'unknown'})),false)
  assert.equal(validPvp(profile({ability:'unknown'})),false)
  assert.equal(validPvp(profile({ability:['Bow']})),false)
  const a={id:'a',x:-5,z:0,hp:40,max:40,level:12,kit:'Dragon storm staff'}
  const b={...a,id:'b',x:-4,profile:profile(),spent:{}}
  let now=10000
  function act(input){
    const old=structuredClone(a)
    now+=2000
    advancePvp([a,b],a,old,profile(input),now,now,()=>.99)
  }
  act({command:'attack',target:'b'})
  assert.equal(a.bout,undefined)
  a.x=5;b.x=11
  a.bout={foe:'b',stage:'locked',until:50000,next:0,rounds:0}
  b.bout={...a.bout,foe:'a'}
  b.profile.prayer='Magic'
  act({mode:'Magic'})
  const reduced=a.fx.damage
  assert.equal(a.spent.Fire,1)
  b.profile.prayer=null
  act({mode:'Magic'})
  assert.equal(reduced,Math.floor(a.fx.damage/4))
  act({mode:'Magic',spell:'Root'})
  assert.ok(b.root>now)
  b.hp=1
  a.kit='Dragon bazooka'
  act({mode:'Bow'})
  assert.equal(a.fx.rocket,true)
  assert.equal(a.spent.Arrows,undefined)
  assert.equal(a.result.message,'Victory')
  assert.equal(b.result.message,'Defeated')
  assert.equal(b.x,-5)
  assert.equal(b.hp,b.max)
  assert.equal(b.bout,undefined)
})

test('shield absorbs after prayer and cannot refill on an equipment replay',()=>{
  const player={id:'a',x:6,z:0,hp:40,max:40,level:10,kit:'Dragon shield',spent:{},
    profile:profile(),bout:{stage:'locked',foe:'b',rounds:0,next:0,until:50000}}
  const other={...player,id:'b',x:7,kit:'',profile:profile(),spent:{},bout:{...player.bout,foe:'a'}}
  const tick=now=>advancePvp([player,other],player,structuredClone(player),
    profile({guard:20,prayer:'Melee'}),now,now,()=>.99)
  tick(1000)
  assert.equal(other.fx.absorbed,1)
  assert.equal(player.hp,40)
  assert.equal(player.guard.hp,9)
  tick(2500)
  assert.equal(player.guard.hp,8)
  tick(7000)
  assert.equal(other.fx.absorbed,0)
  assert.equal(player.hp,39)
})

test('open ranged combat hits immediately, but neither side can fire across sanctuary boundaries',()=>{
  for(const [x,enemyX] of [[-5,5],[5,-5],[5,16]]){
    const p={id:'a',x,z:0,hp:40,max:40,level:10}
    const q={...p,id:'b',x:enemyX,profile:profile(),spent:{}}
    advancePvp([p,q],p,null,profile({mode:'Bow',command:'attack',target:'b'}),1,1000,()=>.5)
    if(x<0||enemyX<0){
      assert.equal(q.hp,40)
      assert.equal(q.bout,undefined)
      assert.equal(p.spent.Arrows,undefined)
    }else{
      assert.equal(p.bout,undefined)
      assert.equal(q.bout,undefined)
      assert.equal(p.spent.Arrows,1)
      assert.ok(q.hp<40)
      assert.equal(p.hp,40)
    }
  }
})

test('a defender can run to safety before melee contact',()=>{
  const p={id:'a',x:9,z:0,hp:40,max:40,level:10}
  const q={...p,id:'b',x:2,profile:profile({mode:'Bow'}),spent:{}}
  advancePvp([p,q],p,null,profile({command:'attack',target:'b'}),1,1000)
  assert.equal(q.bout,undefined)
  const old=structuredClone(q)
  q.x=-2
  advancePvp([p,q],q,old,profile({mode:'Bow'}),2,2000)
  assert.equal(p.bout,undefined)
  assert.equal(q.hp,40)
})

function place(db,id,x){
  const row=db.rows.get('room:world')
  const roster=JSON.parse(row.roster.S)
  roster.find(p=>p.socket===id).x=x
  row.roster.S=JSON.stringify(roster)
}

import {runSimulation} from './src/worker.mjs'
import {changeRoom} from './src/room.mjs'
import {schedule,tickAt} from './src/simulation.mjs'

test('idle rooms stay asleep, NPC respawns without input and the worker releases its lease',async()=>{
  const events=[],frames=[]
  const {db,join,run}=setup(event=>events.push(event))
  await join('a',4)
  place(db,'a',4)
  assert.equal(events.length,0)
  await run('a','sync',{x:4,z:0,seq:2,push:true,hits:[{id:0,life:0,kind:'Melee',damage:20}]})
  assert.equal(events.length,1)
  const row=()=>db.rows.get('room:world')
  let time=Number(row().serverTime.N)
  const context={awsRequestId:'worker',getRemainingTimeInMillis:()=>900000}
  await runSimulation(events[0],context,db,'players',(_,frame)=>frames.push(frame),()=>time,async ms=>{
    assert.ok(ms>0&&ms<=4000)
    time+=ms
  })
  assert.equal(row().lease,undefined)
  assert.equal(frames[0].scene.npcs[0].life,1)
  assert.equal(frames[0].scene.npcs[0].hp,20)
  assert.equal(frames[0].seq,undefined)
  assert.equal(frames[0].tick,tickAt(frames[0].serverTime))
  assert.equal(JSON.parse(row().roster.S).length,0)
})

test('competing workers and duplicate inputs cannot double advance a locked round',async()=>{
  const events=[],frames=[]
  const {db,join,run,messages}=setup(e=>events.push(e))
  await join('a',6)
  await join('b',7)
  place(db,'a',6);place(db,'b',7)
  const sync=(id,seq,extra)=>run(id,'sync',{seq,x:id==='a'?6:7,z:0,push:true,
    hp:90,max:90,level:10,pvp:profile(extra)})
  await sync('b',2)
  const target=messages.at(-1)[1].pvp.id
  await sync('a',2,{command:'attack',target})
  assert.equal(events.length,1)
  const row=()=>db.rows.get('room:world')
  const roster=()=>JSON.parse(row().roster.S)
  const time=roster()[0].bout.next+200
  const step=owner=>changeRoom(db,'players','world',null,null,(_,frame)=>frames.push(frame),
    {clock:()=>time,worker:{owner,ticket:events[0].ticket}})
  const waits=await Promise.all([step('one'),step('two')])
  assert.equal(waits.filter(Boolean).length,1)
  assert.equal(frames.length,2)
  assert.ok(frames.every(f=>f.pvp.bout.rounds===2&&f.seq===undefined))
  await sync('a',2,{command:'attack',target})
  assert.ok(roster().every(p=>p.bout.rounds===2))
  await run('b','$disconnect')
  assert.equal(row().lease,undefined)
  assert.equal(await step('one'),undefined)
  assert.equal(await step('two'),undefined)
})

test('a missed wake or timed handoff replaces the ticket and fences old invocations',async()=>{
  const events=[]
  const {db,join,run}=setup(e=>events.push(e))
  await join('a',4)
  place(db,'a',4)
  await run('a','sync',{x:4,z:0,seq:2,push:true,hits:[{id:0,life:0,kind:'Melee',damage:20}]})
  const row=()=>db.rows.get('room:world')
  const lease=JSON.parse(row().lease.S)
  const clock=()=>lease.until+1
  await changeRoom(db,'players','world','a',{seq:3,x:4,z:0},()=>{},{clock,wake:e=>events.push(e)})
  assert.equal(events.length,2)
  assert.notEqual(events[0].ticket,events[1].ticket)
  const rev=row().revision.N
  await changeRoom(db,'players','world',null,null,assert.fail,{clock,worker:{...events[0],owner:'late'}})
  assert.equal(row().revision.N,rev)
  const renewed={...lease,until:lease.rotate+5000}
  assert.equal(schedule(renewed,null,lease.rotate,lease.rotate+1,()=> 'replacement').ticket,'replacement')
})

test('last disconnect cancels pending work and private test rooms never launch workers',async()=>{
  const events=[]
  const {db,run,join}=setup(e=>events.push(e))
  const hit={x:4,z:0,seq:2,hits:[{id:0,life:0,kind:'Melee',damage:20}]}
  const room='test-'+crypto.randomUUID()
  await join('test',4,room)
  await run('test','sync',{...hit,room})
  assert.equal(events.length,0)
  await join('a',4)
  place(db,'a',4)
  await run('a','sync',hit)
  assert.equal(events.length,1)
  await run('a','$disconnect')
  const row=db.rows.get('room:world')
  assert.equal(row.lease,undefined)
  await runSimulation(events[0],{awsRequestId:'late',getRemainingTimeInMillis:()=>50000},
    db,'players',assert.fail,Date.now,assert.fail)
  assert.equal(db.rows.get('room:world'),row)
})

test('world ignores supplied origins and paths, moves on deadlines and pushes range exits',async()=>{
  const events=[]
  const {db,run,join,messages}=setup(e=>events.push(e))
  await join('a',45)
  await join('b',30)
  const last=id=>messages.filter(([to])=>to===id).at(-1)[1]
  assert.deepEqual(last('a').self,{preview:'',x:-5,z:0,seq:1,goal:null})
  const sync=(seq,extra)=>run('a','sync',{seq,x:45,z:0,steps:'EEEE',push:true,...extra})
  for(const walk of [{x:0,z:5},{x:-8,z:3},{x:51,z:0},{x:1.1,z:0},'bad']){
    assert.equal((await sync(2,{walk})).statusCode,400)
  }
  await sync(2,{})
  assert.equal(last('a').self.x,-5)
  await sync(3,{walk:{x:21,z:0}})
  assert.equal(last('a').self.x,-4)
  assert.equal(last('b').players[0].x,-4)
  const approved=JSON.parse(db.rows.get('room:world').roster.S).find(p=>p.socket==='a').walk
  assert.ok(approved.length>20)
  assert.equal(last('b').players[0].preview,approved)
  assert.equal(last('a').self.preview,approved)
  assert.equal(events.length,1)
  let now=last('a').serverTime
  const push=(id,msg)=>messages.push([id,msg])
  const worker={ticket:events[0].ticket,owner:'clock'}
  const step=()=>changeRoom(db,'players','world',null,null,push,{worker,clock:()=>now})
  now+=199
  assert.equal(await step(),1)
  assert.equal(last('a').self.x,-4)
  let prev=last('a').self
  now++
  for(let i=0;i<40;i++){
    const wait=await step()
    const tile=last('a').self
    assert.equal(Math.abs(tile.x-prev.x)+Math.abs(tile.z-prev.z),1)
    assert.ok(tile.x!==5||tile.z!==0,'must route around Rowan')
    assert.equal(tile.seq,3)
    prev=tile
    if(!wait)break
    assert.equal(wait,200)
    now+=wait
  }
  assert.deepEqual(prev,{preview:'',x:21,z:0,seq:3,goal:null})
  assert.deepEqual(last('b').players,[])
  assert.equal(db.rows.get('room:world').lease,undefined)
})

test('changing destinations cannot buy extra steps, cancellation fences delayed workers',async()=>{
  const events=[]
  const {db,join,messages}=setup(e=>events.push(e))
  await join('a',-5)
  let now=messages[0][1].serverTime
  const input=(seq,walk)=>changeRoom(db,'players','world','a',{seq,x:50,z:0,walk,push:true},
    (_,msg)=>messages.push(['a',msg]),{wake:e=>events.push(e),clock:()=>now})
  await input(2,{x:-1,z:0})
  await input(3,{x:-4,z:2})
  await input(4,{x:-4,z:3})
  assert.equal(events.length,1)
  assert.deepEqual(messages.at(-1)[1].self,{preview:'SSS',x:-4,z:0,seq:4,goal:{x:-4,z:3}})
  now+=200
  await input(5,{x:-4,z:3})
  assert.equal(messages.at(-1)[1].self.z,1)
  await input(6,null)
  await input(5,{x:8,z:0})
  assert.deepEqual(messages.at(-1)[1].self,{preview:'',x:-4,z:1,seq:6,goal:null})
  assert.equal(db.rows.get('room:world').lease,undefined)
})

import {advanceWalk,requestWalk} from './src/movement.mjs'

test('roots, combat locks and NPC charges respect server movement restrictions',()=>{
  const scene={npcs:{}}
  const foe={id:'b',x:9,z:0}
  const old={x:6,z:0,profile:profile(),bout:{stage:'locked',foe:'b',root:1200}}
  const p={id:'a'}
  requestWalk(p,old,{walk:{x:8,z:0}},scene,1000)
  assert.equal(p.walk,undefined)
  requestWalk(p,old,{walk:{x:6,z:4}},scene,1300)
  advanceWalk(p,[p,foe],scene,1300)
  assert.equal(p.z,0)
  assert.equal(p.walk,undefined)
  requestWalk(p,old,{walk:{x:10,z:0}},scene,1500)
  for(const t of [1500,1700,1900])advanceWalk(p,[p,foe],scene,t)
  assert.equal(p.x,8)
  assert.equal(p.walk,undefined)
  const charge={charge:0,hits:[{id:0,life:0,kind:'Melee'}]}
  const actor={kit:'Bow'}
  requestWalk(actor,{x:-5,z:0},charge,scene,2000)
  assert.equal(actor.x,-5)
  actor.kit='Steel sword'
  requestWalk(actor,{x:-5,z:0},charge,scene,2000)
  assert.equal(actor.x,4)
  assert.equal(actor.chargeAt,17000)
  requestWalk(actor,{...actor,x:2},charge,scene,2200)
  assert.equal(actor.x,2)
})

test('heartbeats keep the committed position and a private resume ticket survives disconnect',async()=>{
  const {db,run,join,messages}=setup(()=>{})
  const last=id=>messages.filter(([to])=>to===id).at(-1)[1]
  await join('a',30)
  const {resume}=last('a')
  assert.ok(resume)
  await join('b',30)
  const publicId=last('b').players[0].id
  assert.notEqual(publicId,resume)
  await run('a','sync',{seq:2,x:-5,z:0,push:true,walk:{x:-4,z:0}})
  const start=last('a').serverTime
  for(const seq of [3,4]){
    await changeRoom(db,'players','world','a',{seq,x:-5,z:0,push:true},
      (id,msg)=>messages.push([id,msg]),{clock:()=>start+(seq-2)*15000})
    assert.equal(last('a').self.x,-4)
  }
  assert.ok(!JSON.stringify(messages.filter(([to])=>to==='b')).includes(resume))
  await run('a','$disconnect')
  await run('fake','$connect')
  await run('fake','sync',{seq:1,x:40,z:0,resume:publicId})
  assert.equal(last('fake').self.x,-5)
  await run('new','$connect')
  await run('new','sync',{seq:1,x:40,z:0,push:true,resume})
  assert.equal(last('new').self.x,-4)
  assert.equal(last('b').players.find(p=>p.id===publicId).x,-4)
  assert.equal(db.rows.get('room:world').parked,undefined)
})

test('reconnect before delayed disconnect transfers one player and rejects stale movement',async()=>{
  const {db,run,join,messages}=setup(()=>{})
  await join('old',-5)
  const {resume}=messages[0][1]
  await run('old','sync',{seq:2,x:-5,z:0,walk:{x:-4,z:0}})
  await run('new','$connect')
  await run('new','sync',{seq:1,x:-5,z:0,resume})
  await run('old','sync',{seq:3,x:10,z:0,walk:{x:10,z:0}})
  await run('old','$disconnect')
  const roster=JSON.parse(db.rows.get('room:world').roster.S)
  assert.deepEqual(roster.map(p=>[p.socket,p.x]),[['new',-4]])
})

test('delayed movement wakes consume elapsed steps without crossing an obstacle or a PvP target',()=>{
  const scene={npcs:{}}
  const p={x:-5,z:0,walk:'EEEEEEEE',stepAt:1000}
  assert.ok(advanceWalk(p,[p],scene,1800))
  assert.equal(p.x,0)
  assert.equal(p.stepAt,2000)
  assert.equal(advanceWalk(p,[p],scene,1999),false)
  scene.npcs[0]={x:2,z:0,hp:5}
  advanceWalk(p,[p],scene,2600)
  assert.equal(p.x,1)
  assert.equal(p.walk,undefined)
  const a={id:'a',x:6,z:0,walk:'EEE',stepAt:1000,hp:90,level:10,profile:profile(),spent:{}}
  const b={id:'b',x:10,z:0,hp:90,level:10,profile:profile(),spent:{}}
  advanceWalk(a,[a,b],scene,2000)
  assert.equal(a.x,9)
  advancePvp([a,b],a,structuredClone(a),profile({command:'attack',target:'b'}),2,2000,()=>.5)
  assert.equal(a.bout.stage,'locked')
  assert.equal(b.bout.rounds,1)
})

test('Double Tap and Empower respect costs and cooldowns without forcing retaliation',()=>{
  const a={id:'a',x:6,z:0,hp:90,max:90,level:10,kit:'Bow'}
  const b={...a,id:'b',x:10,profile:profile(),spent:{}}
  const fire=(time,extra={})=>advancePvp([a,b],a,structuredClone(a),
    profile({command:'attack',target:'b',mode:'Bow',ability:'Bow',...extra}),time,time,()=>.5)
  fire(1000)
  assert.equal(a.fx.special,'Double Tap')
  assert.equal(a.spent.Arrows,2)
  assert.equal(b.hp,90-a.fx.damage-a.fx.second.damage)
  const hp=b.hp
  fire(1100)
  assert.equal(b.hp,hp)
  fire(2300)
  assert.equal(a.spent.Arrows,3)
  assert.equal(a.fx.special,undefined)
  a.kit='Staff'
  fire(2400,{mode:'Magic',ability:'Staff',spell:'Root'})
  assert.equal(b.root,6400)
  assert.equal(a.spent.Earth,2)
  assert.ok(!a.bout&&!b.bout&&!b.fx)
  const old=structuredClone(b)
  b.hp=90
  advancePvp([a,b],b,old,profile(),2500,2500)
  assert.equal(b.hp,old.hp)
})

import {lands,pvpSafe,openPvp} from './src/rules.mjs'

test('only Alderford protects players, up to its edge on the main bridge',()=>{
  assert.deepEqual(lands.filter(pvpSafe).map(l=>l.name),['Alderford'])
  for(const [x,z,enemyX,enemyZ,allowed] of [
    [-1,0,0,0,false],[0,0,-1,0,false],[0,0,1,0,true],
    [-39,-33,-38,-33,true],[13,33,14,33,true],
    [-2,-33,2,-33,true],[-2,33,2,33,true],[25,0,26,0,true]
  ]){
    const p={id:'a',x,z,hp:40,max:40,level:10,kit:'Bow'}
    const q={...p,id:'b',x:enemyX,z:enemyZ,profile:profile(),spent:{}}
    assert.equal(openPvp(p,q),allowed)
    advancePvp([p,q],p,null,profile({mode:'Bow',command:'attack',target:'b'}),1,1000,()=>.5)
    assert.equal(q.hp<40,allowed)
    assert.equal(p.spent.Arrows??0,allowed?1:0)
  }
})

test('shortcuts between melee rounds fire once without advancing the lock',()=>{
  const a={id:'a',x:6,z:0,hp:100,max:100,level:10,kit:'Steel sword'}
  const b={...a,id:'b',x:7,profile:profile(),spent:{}}
  const attack=(time,ability,mode='Melee')=>advancePvp([a,b],a,structuredClone(a),
    profile({command:'attack',target:'b',mode,ability}),time,time,()=>.5)
  attack(1000)
  const first=b.hp
  attack(1100,'Steel sword')
  assert.equal(a.fx.special,'Charge')
  assert.ok(b.hp<first)
  const after=b.hp
  attack(1150,'Steel sword')
  assert.equal(b.hp,after)
  a.kit='Bow'
  attack(1300,'Bow','Bow')
  assert.equal(a.fx.special,'Double Tap')
  assert.equal(a.spent.Arrows,2)
  assert.equal(a.bout.next,2200)
  assert.equal(a.bout.rounds,1)
  assert.equal(b.bout.rounds,1)
  assert.equal(b.fx.revision,1000)
})
