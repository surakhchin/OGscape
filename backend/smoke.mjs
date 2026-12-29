// Run with Node 22 after the prod stage has deployed.
import {setTimeout as delay} from 'node:timers/promises'

function ping(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url)
    const timer = setTimeout(() => finish(new Error('WebSocket timeout')), 12000)
    function finish(error) {
      clearTimeout(timer)
      error ? reject(error) : resolve()
      socket.close()
    }
    socket.onopen = () => socket.send('{"action":"ping"}')
    socket.onmessage = ({data}) => {
      try {
        if (JSON.parse(data).action !== 'pong') throw Error('Expected pong')
        finish()
      } catch (error) { finish(error) }
    }
    socket.onerror = () => finish(new Error('WebSocket error'))
    socket.onclose = () => finish(new Error('Closed before pong'))
  })
}

for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    await ping(process.argv[2])
    console.log('WebSocket ping passed')
    break
  } catch (error) {
    if (attempt === 3) throw error
    await delay(5000)
  }
}

// Exercise the public protocol in an isolated room, away from real players.
class ServerError extends Error {}
function decode(event){
  const msg=JSON.parse(event.data)
  if(msg?.message==='Internal server error'){
    throw new ServerError('WebSocket internal server error, request ID '+msg.requestId)
  }
  return msg
}
async function verify(){
const room='test-'+crypto.randomUUID()
const sockets=[]
async function join(){
  const ws=new WebSocket(process.argv[2])
  sockets.push(ws)
  await waitFor(ws,'open')
  let seq=0
  return async (x,extra)=>{
    // Stagger the two clients so each sends at most twice a second.
    await delay(250)
    const result=waitFor(ws,'message')
    ws.send(JSON.stringify({action:'sync',seq:++seq,x,z:0,room,...extra,
      name:seq===1?'Traveler':undefined,chat:x===-6?'Hello!':undefined,
      kit:seq===1?'Rune storm staff|Cloak':undefined,hp:18,max:20,level:2,
      clip:x===-6?'Bolt':undefined,steps:x===-6?'WN':'',heading:-1.5,push:ws===sockets[1]}))
    const msg=decode(await result)
    if(msg?.action!=='world'||msg.seq!==seq||!Array.isArray(msg.players)){
      const {action,seq:received,message,requestId,statusCode}=msg??{}
      throw Error('Expected world snapshot for client '+sockets.indexOf(ws)+
        ' seq '+seq+', got '+JSON.stringify({action,received,message,requestId,statusCode}).slice(0,500))
    }
    if(!Number.isSafeInteger(msg.serverTime)||!Number.isSafeInteger(msg.tick)||
       msg.tick!==Math.floor(msg.serverTime/200))throw Error('Missing or inconsistent simulation clock')
    return extra?msg:msg.players
  }
}
function waitFor(ws,type){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(null),12000)
    function finish(event){
      clearTimeout(timer)
      ws.removeEventListener(type,finish)
      ws.removeEventListener('error',finish)
      ws.removeEventListener('close',finish)
      if(event?.type===type)resolve(event)
      else reject(Error('WebSocket failed waiting for '+type))
    }
    for(const name of [type,'error','close'])ws.addEventListener(name,finish)
  })
}
try{
  const a=await join(), b=await join()
  if((await a(-5)).length)throw Error('Unexpected peer')
  const [first]=await b(-4)
  if(first?.x!==-5)throw Error('Missing peer')
  // B stays idle. Only a server push can deliver A's new position.
  const [event,seen]=await Promise.all([waitFor(sockets[1],'message'),a(-6)])
  const update=decode(event)
  const moved=update.players?.[0]
  if(seen[0]?.x!==-4||update.action!=='world'||update.seq!==undefined||
     moved?.id!==first.id||moved.x!==-6||moved.heading!==-1.5||moved.steps!=='WN'||
     moved.kit!=='Rune storm staff|Cloak'||moved.hp!==18||moved.level!==2||
     moved.name!=='Traveler'||moved.speech?.text!=='Hello!'||moved.attack?.clip!=='Bolt')throw Error('Movement push failed: '+event.data.slice(0,300))
  console.log('Two-player WebSocket movement, equipment, attack and chat passed')
  const strike=damage=>({hits:[{id:0,life:0,kind:'Melee',damage}]})
  const rocket={id:0,life:0,kind:'Bow',style:'Long range',rocket:true,damage:8}
  const [watch]=await Promise.all([waitFor(sockets[1],'message'),a(-6,{hits:[rocket],kit:'Dragon bazooka'})])
  const observed=decode(watch)
  if(observed.scene?.npcs[0]?.hp!==12)throw Error('Shared damage missing')
  const shot=observed.volleys?.[0]?.list?.[0]
  if(!shot?.rocket||shot.id!==0||shot.style!=='Long range')throw Error('Missing remote rocket')
  console.log('Remote long-range rocket passed')
  const kill=await b(6,strike(12))
  const drop=kill.scene.drops[0]
  if(!kill.receipt.hits[0]?.kill||!drop)throw Error('Missing shared kill')
  const [removed,won]=await Promise.all([waitFor(sockets[1],'message'),a(4,{claim:drop.id})])
  if(decode(removed).scene.drops.length||won.receipt.loot?.Coins!==30)throw Error('Shared pickup failed')
  if((await b(6,{claim:drop.id})).receipt.loot!==null)throw Error('Duplicate loot')
  console.log('Shared NPC damage, kill and exclusive loot passed')
  const duel=(command,target)=>({pvp:{command,target,enabled:true,mode:'Melee',
    style:'Accurate',prayer:null,spell:null,
    stock:{Apple:1,Pie:0,Fire:0,Water:0,Earth:0,Arrows:0}}})
  const defender=await b(6,duel())
  const [incoming,attacker]=await Promise.all([
    waitFor(sockets[1],'message'),a(7,duel('attack',defender.pvp.id))
  ])
  const hit=decode(incoming).pvp
  if(hit?.bout?.stage!=='locked'||hit.hp>=18||attacker.pvp.hp>=18)throw Error('Missing opening hits')
  const round=await b(9,duel('retreat'))
  if(round.pvp?.bout?.stage!=='locked'||round.pvp.bout.rounds<1||round.pvp.x!==6||round.pvp.hp>=18||
     round.players[0]?.hp>=18)throw Error('Duel lock or damage failed')
  console.log('Open PvP, round damage and early retreat blocking passed')
}finally{
  for(const ws of sockets)ws.close()
}

}

// A failed send may already have committed its sequence. Restart both
// connections in a new room so the entire exchange must pass together.
try{
  await verify()
}catch(error){
  if(!(error instanceof ServerError))throw error
  console.warn(error.message+' — retrying once in a fresh room')
  await delay(5000)
  await verify()
}
