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

// Play confirmed tiles in server time, with a small jitter buffer. Movement
// revisions can change even while the player's input sequence stays fixed.
function samplePeer(a,p){
 if(p.revision<=a.motionRevision)return
 a.motionRevision=p.revision
 const pos=a.model.position
 const queue=a.samples??=[]
 a.waypoints=[]
 a.x=p.x;a.z=p.z
 a.finalHeading=p.heading
 const last=queue.at(-1)
 if(last&&last.x===p.x&&last.z===p.z)return
 const gap=Math.hypot(p.x-pos.x,p.z-pos.z)
 if(gap>5||queue.length>=8){
  pos.x=p.x;pos.z=p.z
  queue.length=0
 }
 const target={x:p.x,z:p.z,t:p.serverTime}
 if(!queue.length||a.playTime>=last.t&&p.serverTime-last.t>400){
  a.playTime=p.serverTime-260
  queue.length=0
  queue.push({x:pos.x,z:pos.z,t:p.serverTime-200})
 }
 queue.push(target)
}

function interpolatePeer(a,dt){
 const q=a.samples,pos=a.model.position
 const lag=q.at(-1).t-a.playTime
 a.playTime=Math.min(q.at(-1).t,a.playTime+dt*(lag>400?1.3:1))
 while(q.length>1&&q[1].t<=a.playTime)q.shift()
 const [from,to=from]=q
 const f=Math.max(0,Math.min(1,(a.playTime-from.t)/Math.max(1,to.t-from.t)))
 const x=from.x+(to.x-from.x)*f,z=from.z+(to.z-from.z)*f
 const dx=x-pos.x,dz=z-pos.z
 if(dx||dz)a.heading=Math.atan2(dx,dz)
 else if(q.length===1&&Number.isFinite(a.finalHeading))a.heading=a.finalHeading
 pos.x=x;pos.z=z
 return Math.hypot(dx,dz)
}

// Both local clicks and server confirmations can start behind the rendered
// character. Keep the untraversed part of a shared path, including corners.
function passedTiles(pos,tiles){
  for(let i=tiles.length-1;i>0;i--){
   const t=tiles[i],prev=tiles[i-1]
   const along=(pos.x-prev.x)*(t.x-prev.x)+(pos.z-prev.z)*(t.z-prev.z)
   const across=(pos.x-prev.x)*(t.z-prev.z)-(pos.z-prev.z)*(t.x-prev.x)
   if(along>0&&along<=1&&Math.abs(across)<.001){
    return i
   }
  }
  return 0
}
export function previewRoute(actor,path){
 const tiles=[{x:actor.x,z:actor.z},...path]
 const start=Math.max(1,passedTiles(actor.model.position,tiles))
 return tiles.slice(start,start+3)
}

export function setPeerMotion(a,p){
 // A worker can confirm several tiles for one input sequence. Reconcile
 // the visual path by room revision, leaving gameplay on confirmed x/z.
 if(typeof p.preview==='string'){
  if(p.revision<=a.motionRevision)return
  a.motionRevision=p.revision
  // Confirmations along the same route update logical tiles only. Keep the
  // render cursor and stride untouched, even if several updates arrive at once.
  const plan=a.routePlan
  const index=plan&&plan.steps.length-p.preview.length
  if(plan&&index>=plan.index&&plan.steps.endsWith(p.preview)&&
     plan.tiles[index].x===p.x&&plan.tiles[index].z===p.z){
   plan.index=index
   a.walkRate=1
   a.x=p.x;a.z=p.z
   if(!p.preview)a.finalHeading=p.heading
   return
  }
  p={...p,steps:p.preview,seq:undefined}
 }else if(Number.isFinite(p.serverTime))return samplePeer(a,p)
 delete a.samples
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
 if(typeof p.preview==='string'){
  a.routePlan={steps:p.preview,tiles:next.slice(),index:0}
 }
 // Preserve unvisited corners when the next confirmation is farther ahead.
 const pending=a.waypoints??[]
 const index=pending.findIndex(t=>t.x===p.x&&t.z===p.z)
 if(index>0&&index<=4&&gap<=10)next.unshift(...pending.slice(0,index))
 else if(index<0&&next.length>1){
  // We may already be partway along the new path. Avoid walking backwards.
  next.splice(0,passedTiles(pos,next))
 }
 if(typeof p.preview==='string'&&next.length){
  // Estimate the distance to the confirmation along the remaining route.
  // Ease down if the renderer is leading the server and up if it lags.
  const remaining=next.length-1+Math.hypot(next[0].x-pos.x,next[0].z-pos.z)
  const error=remaining-p.steps.length-1
  const rate=1+Math.max(-.22,Math.min(.25,error*.16))
  a.walkRate=p.steps.length ? .6*(a.walkRate??1)+.4*rate:1
 }
 a.waypoints=next
 a.finalHeading=p.steps?undefined:p.heading
 // Reserve snapping for teleports. Catch up gradually after network jitter.
 if(gap>10&&!a.dash&&p.fx?.special!=='Charge'){
  pos.x=p.x
  pos.z=p.z
 }
 // Catch up to confirmed positions without speeding through predicted turns.
 // Otherwise a continuous path can retain the same backlog indefinitely.
 a.catchUp=Math.max(0,next.length-(p.steps?.length??0))
 a.peerSpeed=gap>1?Math.min(.012,Math.max(.005,gap/350)):.005
}

export function advancePeer(a,dt){
 if(a.samples)return interpolatePeer(a,dt)
 const pos=a.model.position
 let remaining=dt,travel=0
 while(a.waypoints.length){
  const target=a.waypoints[0]
  const dx=target.x-pos.x,dz=target.z-pos.z
  const distance=Math.hypot(dx,dz)
  if(distance>0){
   if(remaining<=0)break
   a.heading=Math.atan2(dx,dz)
   const speed=a.walkRate!==undefined ? .005*a.walkRate : a.catchUp>0?a.peerSpeed:.005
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
export function multiplayer(hero, render, status, connect,getPath=()=>[],appearance=()=>null,measure=()=>{},world){
 // Standalone Play.html has no Colyseus bundle. Legacy transport is injection-only.
 if(!connect)return {offline:true,suspend(){},resume(){},hide(){},speak(){return 'local'}}
 let pendingChat, nextChat=0, socket, timer, enabled=false, retries=0
 // Keep the scene through a brief transport interruption. A fresh roster
 // always wins, including an empty one. Failed retries never extend the hold.
 let expiry,resumeTicket,reconnects=0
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
  reconnects++
  stop(retries<3)
  if(++retries>3){
   enabled=false
   status('Retry multiplayer',false)
   return
  }
  status('Reconnecting…',true)
  timer=setTimeout(start,250*2**(retries-1))
 }
 function start(){
  status('Joining…',true)
  try{ socket=connect() }catch{ return retry() }
  const ws=socket
  let seq=0, revision=0, sent, x, z, heading, steps, waiting=false, moveInterval=4000
  let combatInterval=500,controlled=false,lastGoal=null,inputInterval=200,lastPosition=0
  const goal=()=>getPath().at(-1)??null
  const same=(a,b)=>a?.x===b?.x&&a?.z===b?.z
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
   steps=controlled?'':previewSteps(hero,getPath())
   const walk=controlled&&!same(goal(),lastGoal)?goal():undefined
   if(controlled)lastGoal=goal()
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
   ws.send(JSON.stringify({action:'sync',seq:++seq,x,z,push:true,heading,steps,walk,resume:seq===1?resumeTicket:undefined,
    ...world?.outgoing(),name,chat,kit,clip,hp:look?.hp,max:look?.max,level:look?.level}))
  }
  function poll(){
   if(ws!==socket||waiting)return
   // Sleep through the rate limit, then check for input at 25 Hz locally.
   // Never queue extra updates while a previous send is awaiting its reply.
   const elapsed=Date.now()-sent
   const urgent=world?.dirty()
   const intent=controlled&&!same(goal(),lastGoal)
   const stalled=controlled&&lastGoal&&Date.now()-lastPosition>1200
   const interval=intent||stalled||controlled&&world?.shortcutPending?inputInterval:urgent?combatInterval:moveInterval
   if(elapsed<interval){
    const delay=controlled?40:world?Math.max(40,combatInterval-elapsed):interval
    timer=setTimeout(poll,Math.min(interval-elapsed,delay))
    return
   }
   const moved=controlled?intent||stalled||heading!==hero.heading:x!==hero.x||z!==hero.z||heading!==hero.heading||steps!==previewSteps(hero,getPath())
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
   if(msg?.action==='world'&&msg.seq===1&&typeof msg.resume==='string')resumeTicket=msg.resume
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
    if(msg.self&&world?.position){
     controlled=true
     inputInterval=Math.max(200,budget)
     moveInterval=combatInterval
     lastPosition=Date.now()
     const accepted=msg.self.seq===seq&&same(goal(),lastGoal)
     world.position({...msg.self,fx:msg.pvp?.fx},accepted,version,reconnects)
     if(accepted)lastGoal=msg.self.goal
     for(const peer of msg.players){
      peer.serverTime=msg.serverTime
      peer.revision=version
     }
    }
    show(msg.players,msg.volleys)
    if(msg.pvp)world?.battle(msg.pvp)
    // A join push can end the four-second solo cooldown early.
    if(!waiting){
     clearTimeout(timer)
     poll()
    }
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
   resumeTicket=undefined
   reconnects=0
   enabled=!enabled
   retries=0
   if(enabled)start()
   else {stop();status('Join multiplayer',false)}
  },
  suspend(){
   stop()
  },
  // Keep the socket while backgrounded. Page teardown still calls suspend.
  hide(){},
  resume(){
   if(enabled&&!socket){clearTimeout(timer);start()}
  }
 }
}
