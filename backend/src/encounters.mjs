import {bowModes,spawns,rewards,rollGear,distance,rangeDistance,sharedFrontier,safe,open,recipes} from './rules.mjs'

const tile=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
export function validEncounter({hits=[],follow,claim}){
  if(!Array.isArray(hits)||hits.length>6)return false
  for(const h of hits){
    if(!h||!Number.isInteger(h.id)||!spawns[h.id]||!Number.isSafeInteger(h.life)||
      typeof h.kind!=='string'||!(h.kind==='Melee'||h.kind==='Bow'||Object.hasOwn(recipes,h.kind))||
      !Number.isInteger(h.damage)||h.damage<0||h.damage>84)return false
  }
  if(follow!==undefined&&(!follow||!Number.isInteger(follow.id)||!spawns[follow.id]||
    !tile(follow.x,-76,50)||!tile(follow.z,-174,44)||!Number.isSafeInteger(follow.life)))return false
  if(follow?.swing!==undefined&&!['Melee','Bow','Frost','Ember','Weaken'].includes(follow.swing))return false
  return claim===undefined||Number.isSafeInteger(claim)&&claim>0
}

// Mutate only the speculative room copy. Deliver receipts only after its
// conditional write succeeds, so competing claims cannot both pay out.
export function encounter(state,actor,move,revision,now){
  const {npcs,drops}=state
  const result={}
  for(const n of Object.values(npcs)){
    if(n.revive<=now)npcs[n.id]=fresh(n.id,n.life+1)
    else if(n.owner&&n.lease<=now){delete n.owner;delete n.lease}
  }
  state.drops=drops.filter(d=>d.expires>now)
  if(!actor)return result
  const follow=move.follow
  if(follow){
    const n=npcs[follow.id]
    // The engaged player's existing pathfinder knows about scenery and doors.
    if(n?.owner===actor.id&&n.life===follow.life&&n.hp&&
      distance(n,follow)<=Math.min(10,Math.ceil((now-n.walk)/200)+1)&&
      open(follow.x,follow.z)&&!safe(follow)&&rangeDistance(actor,follow)<=48){
      if(distance(n,follow)){n.x=follow.x;n.z=follow.z;n.walk=now}
      if(follow.swing)n.swing={kind:follow.swing,seq:revision,x:actor.x,z:actor.z,until:now+900}
      n.lease=now+5000
    }
  }
  for(const hit of move.hits??[]){
    // Allow a short burst for buffered hits and Double Tap.
    if(actor.readyAt>now+2000)break
    const n=npcs[hit.id]??fresh(hit.id,0)
    if(!n.hp||n.life!==hit.life)continue
    const bow=hit.kind==='Bow'
    if(!sharedFrontier(actor,n)&&!(bow&&!safe(n)&&(actor.x<0)!==(n.x<0)))continue
    if(hit.kind==='Melee'?distance(actor,n)!==1:rangeDistance(actor,n)>(bow?48:30))continue
    actor.readyAt=Math.max(now,actor.readyAt||0)+400
    if(!n.owner){n.owner=actor.id;n.walk=now}
    if(n.owner===actor.id)n.lease=now+5000
    npcs[n.id]=n
    const damage=Math.min(n.hp,hit.damage)
    n.hp-=damage
    result.hits??=[]
    result.hits.push({id:n.id,kind:hit.kind,damage,kill:!n.hp})
    if(hit.kind!=='Melee'){
      const style=bow&&typeof hit.style==='string'&&Object.hasOwn(bowModes,hit.style)?hit.style:undefined
      actor.shots??={x:actor.x,z:actor.z,seq:move.seq,until:now+1200,list:[]}
      actor.shots.list.push({id:n.id,life:n.life,kind:hit.kind,style,rocket:bow&&hit.rocket===true,damage})
    }
    if(!n.hp){
      delete n.owner
      n.revive=now+6000
      const role=spawns[n.id][1],items={...rewards[role]}
      const gear=rollGear({x:spawns[n.id][2],z:spawns[n.id][3],role},actor.level??10)
      if(gear)items[gear]=1
      // Cap unclaimed loot so even a crowded snapshot stays small.
      if(state.drops.length>=48)state.drops.shift()
      state.drops.push({id:revision*32+n.id,x:n.x,z:n.z,items,expires:now+60000})
    }
  }
  if(move.claim){
    const index=state.drops.findIndex(d=>d.id===move.claim&&distance(actor,d)<=1)
    result.loot=index<0?null:state.drops.splice(index,1)[0].items
  }
  return result
}
function fresh(id,life){
  const [,,x,z,hp]=spawns[id]
  return {id,life,x,z,hp}
}
export function view(state,recipient,now){
  return {
    npcs:Object.values(state.npcs).map(({id,life,x,z,hp,owner,revive,swing})=>({
      swing:swing?.until>now&&owner!==recipient.id?swing:undefined,
      id,life,x,z,hp,aggro:owner===recipient.id,wait:revive?revive-now:undefined
    })),
    drops:state.drops.filter(d=>rangeDistance(d,recipient)<=48)
      .map(({id,x,z,items,expires})=>({id,x,z,items,wait:expires-now}))
  }
}
