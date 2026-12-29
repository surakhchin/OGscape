// Pushes and acknowledgements can arrive out of order. Only acknowledgements
// release the next send, and only newer snapshots change the scene.
export function multiplayer(hero, render, status, connect=()=>new WebSocket('wss://c5o9dljre5.execute-api.us-east-2.amazonaws.com/prod')){
 let socket, timer, enabled=false, retries=0
 function stop(){
  clearTimeout(timer)
  const old=socket
  socket=null
  old?.close()
  render([])
 }
 function retry(){
  stop()
  if(++retries>3){
   enabled=false
   status('Retry multiplayer',false)
   return
  }
  status('Reconnecting…',true)
  timer=setTimeout(start,1000*2**retries)
 }
 function start(){
  status('Joining…',true)
  try{ socket=connect() }catch{ return retry() }
  const ws=socket
  let seq=0, revision=0, sent, x, z, waiting=false, moveInterval=4000
  function sync(){
   if(ws!==socket)return
   if(ws.readyState!==1)return retry()
   x=hero.x
   z=hero.z
   sent=Date.now()
   waiting=true
   clearTimeout(timer)
   timer=setTimeout(retry,8000)
   ws.send(JSON.stringify({action:'sync',seq:++seq,x,z,push:true}))
  }
  function poll(){
   if(ws!==socket||waiting)return
   const moved=x!==hero.x||z!==hero.z
   const interval=moved?moveInterval:15000
   if(Date.now()-sent>=interval)sync()
   else timer=setTimeout(poll,100)
  }
  timer=setTimeout(retry,10000)
  ws.onopen=sync
  ws.onclose=ws.onerror=()=>{if(ws===socket)retry()}
  ws.onmessage=({data})=>{
   if(ws!==socket)return
   let msg
   try{msg=JSON.parse(data)}catch{return}
   if(msg?.action==='full'){
    enabled=false
    stop()
    status('Full · Retry',false)
    return
   }
   if(msg?.action!=='world'||!Array.isArray(msg.players))return
   // During a rolling deployment the previous backend only sends replies.
   const version=msg.revision??msg.seq
   if(version>revision){
    revision=version
    // Leave headroom on the shared 8 requests/sec sync route as the room fills.
    const budget=Math.ceil((msg.population??2)*1000/6)
    moveInterval=msg.players.length?Math.max(500,budget):4000
    render(msg.players)
    status('Leave · '+msg.players.length+' nearby',true)
   }
   if(waiting&&msg.seq===seq){
    waiting=false
    clearTimeout(timer)
    retries=0
    poll()
   }
  }
 }
 return {
  toggle(){
   enabled=!enabled
   retries=0
   if(enabled)start()
   else {stop();status('Join multiplayer',false)}
  },
  suspend(){stop()},
  resume(){if(enabled&&!socket){clearTimeout(timer);start()}}
 }
}
