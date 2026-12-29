// One outstanding snapshot at a time. Slow down when alone or stationary.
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
  let seq=0, sent, x, z, waiting=false
  function sync(){
   if(ws!==socket)return
   if(ws.readyState!==1)return retry()
   ;({x,z}=hero)
   sent=Date.now()
   waiting=true
   clearTimeout(timer)
   timer=setTimeout(retry,8000)
   ws.send(JSON.stringify({action:'sync',seq:++seq,x,z}))
  }
  timer=setTimeout(retry,10000)
  ws.onopen=sync
  ws.onclose=ws.onerror=()=>{if(ws===socket)retry()}
  ws.onmessage=({data})=>{
   if(ws!==socket||!waiting)return
   let msg
   try{msg=JSON.parse(data)}catch{return}
   if(msg?.action!=='world'||msg.seq!==seq||!Array.isArray(msg.players))return
   waiting=false
   clearTimeout(timer)
   retries=0
   render(msg.players)
   status('Leave · '+(msg.players.length+1)+' online',true)
   function poll(){
    const interval=!msg.players.length?4000:x===hero.x&&z===hero.z?1000:500
    if(Date.now()-sent>=interval)sync()
    else timer=setTimeout(poll,100)
   }
   poll()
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
