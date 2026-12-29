// Keep the original five movement steps per second. Skip empty ticks rather
// than reading and writing DynamoDB five times a second per room.
export const stepMs=200
export const tickAt=time=>Math.floor(time/stepMs)
const leaseMs=12000
const rotateMs=840000

export function deadline(roster,scene){
  if(!roster.length)return Infinity
  let next=Infinity
  for(const {bout} of roster){
    if(!bout)continue
    next=Math.min(next,bout.until)
    if(bout.stage==='locked')next=Math.min(next,bout.next)
  }
  for(const n of Object.values(scene.npcs)){
    if(n.owner)next=Math.min(next,n.lease)
    if(!n.hp)next=Math.min(next,n.revive)
  }
  for(const drop of scene.drops)next=Math.min(next,drop.expires)
  next=Math.ceil(next/stepMs)*stepMs
  for(const p of roster)if(p.walk)next=Math.min(next,p.stepAt)
  return next
}

// The ticket identifies a wake request. Only the first Lambda invocation
// that claims it can renew it. A room revision fences every state transition.
export function schedule(prior,worker,now,next,newTicket){
  if(!Number.isFinite(next))return {}
  if(worker){
    const lease={...prior,owner:worker.owner,until:now+leaseMs}
    return {lease,wait:Math.max(1,Math.min(4000,next-now))}
  }
  if(prior?.until>now&&prior.rotate>now&&prior.wake<=next)return {lease:prior}
  const ticket=newTicket()
  return {lease:{ticket,until:now+leaseMs,rotate:now+rotateMs,wake:next},ticket}
}

export function owns(lease,worker,now){
  return lease?.ticket===worker.ticket&&lease.until>now&&
    (!lease.owner||lease.owner===worker.owner)
}
