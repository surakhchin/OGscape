// The local simulation takes one cardinal step every 200 ms. Only advertise
// the next few known steps, so a delayed packet cannot cause endless drift.
const peerSteps={E:[1,0],W:[-1,0],S:[0,1],N:[0,-1]}
function previewSteps({x,z},path){
 let steps=''
 for(const next of path.slice(0,4)){
  const dir=Object.keys(peerSteps).find(k=>{
   const [dx,dz]=peerSteps[k]
   return next.x===x+dx&&next.z===z+dz
  })
  if(!dir)break
  steps+=dir
  x=next.x
  z=next.z
 }
 return steps
}

export function setPeerMotion(a,p){
 // An unrelated player's update can carry this same snapshot again.
 if(p.seq!==undefined&&p.seq<=a.peerSeq)return
 a.peerSeq=p.seq
 a.x=p.x
 a.z=p.z
 const pos=a.model.position
 const gap=Math.hypot(p.x-pos.x,p.z-pos.z)
 const next=[{x:p.x,z:p.z}]
 let x=p.x,z=p.z
 for(const dir of p.steps??''){
  const [dx,dz]=peerSteps[dir]
  x+=dx
  z+=dz
  next.push({x,z})
 }
 // Preserve unvisited corners when the next confirmation is farther ahead.
 const pending=a.waypoints??[]
 const index=pending.findIndex(t=>t.x===p.x&&t.z===p.z)
 if(index>0&&index<=4&&gap<=10)next.unshift(...pending.slice(0,index))
 else if(index<0&&next.length>1){
  // We may already be partway along the new path. Avoid walking backwards.
  for(let i=next.length-1;i>0;i--){
   const t=next[i],prev=next[i-1]
   const along=(pos.x-prev.x)*(t.x-prev.x)+(pos.z-prev.z)*(t.z-prev.z)
   const across=(pos.x-prev.x)*(t.z-prev.z)-(pos.z-prev.z)*(t.x-prev.x)
   if(along>0&&along<=1&&Math.abs(across)<.001){
    next.splice(0,i)
    break
   }
  }
 }
 a.waypoints=next
 a.finalHeading=p.steps?undefined:p.heading
 // Reserve snapping for teleports. Catch up gradually after network jitter.
 if(gap>10){
  pos.x=p.x
  pos.z=p.z
 }
 // Catch up to confirmed positions without speeding through predicted turns.
 // Otherwise a continuous path can retain the same backlog indefinitely.
 a.catchUp=Math.max(0,next.length-(p.steps?.length??0))
 a.peerSpeed=gap>1?Math.min(.012,Math.max(.005,gap/350)):.005
}

export function advancePeer(a,dt){
 const pos=a.model.position
 let remaining=dt,travel=0
 while(a.waypoints.length){
  const target=a.waypoints[0]
  const dx=target.x-pos.x,dz=target.z-pos.z
  const distance=Math.hypot(dx,dz)
  if(distance>0){
   if(remaining<=0)break
   a.heading=Math.atan2(dx,dz)
   const speed=a.catchUp>0?a.peerSpeed:.005
   const step=Math.min(remaining*speed,distance)
   pos.x+=dx*step/distance
   pos.z+=dz*step/distance
   remaining-=step/speed
   travel+=step
   if(step<distance)break
  }
  pos.x=target.x
  pos.z=target.z
  a.waypoints.shift()
  if(a.catchUp>0)a.catchUp--
 }
 if(!a.waypoints.length&&Number.isFinite(a.finalHeading))a.heading=a.finalHeading
 return travel
}

// Pushes and acknowledgements can arrive out of order. Only acknowledgements
// release the next send, and only newer snapshots change the scene.
export function multiplayer(hero, render, status, connect=()=>new WebSocket('wss://c5o9dljre5.execute-api.us-east-2.amazonaws.com/prod'),getPath=()=>[],appearance=()=>null,measure=()=>{},world){
 let pendingChat, nextChat=0, socket, timer, enabled=false, retries=0
 // Keep the scene through a brief transport interruption. A fresh roster
 // always wins, including an empty one. Failed retries never extend the hold.
 let expiry,hiddenTimer
 function show(players,volleys){
  clearTimeout(expiry)
  expiry=undefined
  render(players,volleys)
 }
 function stop(recovering=false){
  clearTimeout(timer)
  const old=socket
  pendingChat=undefined
  socket=null
  old?.close()
  measure(null)
  if(!recovering){show([]);world?.leave()}
  else if(!retries)expiry=setTimeout(()=>show([]),4000)
 }
 function retry(){
  stop(retries<3)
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
  let seq=0, revision=0, sent, x, z, heading, steps, waiting=false, moveInterval=4000
  let combatInterval=500
  let lastLook,lastAttack=hero.attackEvent,startedAt
  function newAttack(){
   const event=hero.attackEvent
   return event&&event!==lastAttack&&performance.now()-event.at<1000?event:undefined
  }
  function sync(){
   if(ws!==socket)return
   if(ws.readyState!==1)return retry()
   x=hero.x
   z=hero.z
   heading=hero.heading
   steps=previewSteps(hero,getPath())
   sent=Date.now()
   startedAt=performance.now()
   waiting=true
   clearTimeout(timer)
   timer=setTimeout(retry,8000)
   const look=appearance()
   const kit=look?.kit!==lastLook?.kit?look?.kit:undefined
   const clip=newAttack()?.clip
   const name=look?.name!==lastLook?.name?look?.name:undefined
   const chat=pendingChat
   pendingChat=undefined
   if(chat)nextChat=Date.now()+1600
   lastLook=look
   lastAttack=hero.attackEvent
   ws.send(JSON.stringify({action:'sync',seq:++seq,x,z,push:true,heading,steps,
    ...world?.outgoing(),name,chat,kit,clip,hp:look?.hp,max:look?.max,level:look?.level}))
  }
  function poll(){
   if(ws!==socket||waiting)return
   // Sleep through the rate limit, then check for input at 25 Hz locally.
   // Never queue extra updates while a previous send is awaiting its reply.
   const elapsed=Date.now()-sent
   const urgent=world?.dirty()
   const interval=urgent?combatInterval:moveInterval
   if(elapsed<interval){
    const delay=world?Math.max(40,combatInterval-elapsed):interval
    timer=setTimeout(poll,Math.min(interval-elapsed,delay))
    return
   }
   const moved=x!==hero.x||z!==hero.z||heading!==hero.heading||steps!==previewSteps(hero,getPath())
   const look=appearance()
   const changed=look&&(look.name!==lastLook?.name||look.kit!==lastLook?.kit||look.hp!==lastLook?.hp||
    look.level!==lastLook?.level||look.max!==lastLook?.max||newAttack())
   if(urgent||pendingChat||moved||changed||elapsed>=15000)sync()
   else timer=setTimeout(poll,Math.min(40,15000-elapsed))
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
    combatInterval=Math.max(500,budget)
    moveInterval=msg.players.length?combatInterval:4000
    if(msg.scene)world?.apply(msg.scene,msg.seq===seq&&waiting)
    // A join push can end the four-second solo cooldown early.
    if(!waiting){
     clearTimeout(timer)
     poll()
    }
    show(msg.players,msg.volleys)
    if(msg.pvp)world?.battle(msg.pvp)
    status('Leave · '+msg.players.length+' nearby',true)
   }
   if(waiting&&msg.seq===seq){
    if(msg.receipt)world?.settle(msg.receipt)
    measure(Math.round(performance.now()-startedAt),seq)
    waiting=false
    clearTimeout(timer)
    retries=0
    poll()
   }
  }
 }
 return {
  speak(text){
   if(!enabled)return 'local'
   if(socket?.readyState!==1)return 'connecting'
   if(pendingChat||Date.now()<nextChat)return 'busy'
   pendingChat=text
   return 'queued'
  },
  toggle(){
   clearTimeout(hiddenTimer)
   enabled=!enabled
   retries=0
   if(enabled)start()
   else {stop();status('Join multiplayer',false)}
  },
  suspend(){
   clearTimeout(hiddenTimer)
   stop()
  },
  // Brief app switches and notification overlays should not churn player IDs.
  hide(){
   clearTimeout(hiddenTimer)
   if(enabled)hiddenTimer=setTimeout(()=>stop(),3000)
  },
  resume(){
   clearTimeout(hiddenTimer)
   if(enabled&&!socket){clearTimeout(timer);start()}
  }
 }
}
