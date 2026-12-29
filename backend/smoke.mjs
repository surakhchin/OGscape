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
const room='test-'+crypto.randomUUID()
const sockets=[]
async function join(){
  const ws=new WebSocket(process.argv[2])
  sockets.push(ws)
  await waitFor(ws,'open')
  let seq=0
  return async x=>{
    // Stagger the two clients so each sends at most twice a second.
    await delay(250)
    const result=waitFor(ws,'message')
    ws.send(JSON.stringify({action:'sync',seq:++seq,x,z:0,room,
      name:seq===1?'Traveler':undefined,chat:x===-6?'Hello!':undefined,
      kit:seq===1?'Rune storm staff|Cloak':undefined,hp:18,max:20,level:2,
      clip:x===-6?'Bolt':undefined,steps:x===-6?'WN':'',heading:-1.5,push:ws===sockets[1]}))
    const msg=JSON.parse((await result).data)
    if(msg?.action!=='world'||msg.seq!==seq||!Array.isArray(msg.players)){
      const {action,seq:received,message,requestId,statusCode}=msg??{}
      throw Error('Expected world snapshot for client '+sockets.indexOf(ws)+
        ' seq '+seq+', got '+JSON.stringify({action,received,message,requestId,statusCode}).slice(0,500))
    }
    return msg.players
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
  const update=JSON.parse(event.data)
  const moved=update.players?.[0]
  if(seen[0]?.x!==-4||update.action!=='world'||update.seq!==undefined||
     moved?.id!==first.id||moved.x!==-6||moved.heading!==-1.5||moved.steps!=='WN'||
     moved.kit!=='Rune storm staff|Cloak'||moved.hp!==18||moved.level!==2||
     moved.name!=='Traveler'||moved.speech?.text!=='Hello!'||moved.attack?.clip!=='Bolt')throw Error('Movement push failed: '+event.data.slice(0,300))
  console.log('Two-player WebSocket movement, equipment, attack and chat passed')
}finally{
  for(const ws of sockets)ws.close()
}
