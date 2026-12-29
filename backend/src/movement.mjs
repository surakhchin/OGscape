import {route,distance,rangeDistance,chargeRange,canFight,open,key,catalog,spawns,openPvp} from './rules.mjs'
import {scenery} from './terrain.mjs'
import {stepMs} from './simulation.mjs'
import {inRange} from './pvp.mjs'

const walls=new Set(scenery.flatMap(([z,...xs])=>xs.map(x=>key(x,z))))
const dirs={E:[1,0],W:[-1,0],N:[0,-1],S:[0,1]}
export const validGoal=g=>g==null||Number.isInteger(g.x)&&Number.isInteger(g.z)&&
  open(g.x,g.z)&&!walls.has(key(g.x,g.z))

function obstacles(scene){
  const occupied=new Set(walls)
  spawns.forEach(([,,x,z],id)=>{
    const npc=scene.npcs[id]
    if(!npc||npc.hp)occupied.add(key(npc?.x??x,npc?.z??z))
  })
  return occupied
}

function directions(start,path){
  let result='',from=start
  for(const to of path){
    result+=to.x>from.x?'E':to.x<from.x?'W':to.z>from.z?'S':'N'
    from=to
  }
  return result
}

export function stopWalk(p){
  delete p.walk
  delete p.goal
  p.steps=''
}

// Only the previous committed tile is a valid origin, including on retries.
export function requestWalk(p,old,move,scene,time,peers=[]){
  p.x=old?.x??-5
  p.z=old?.z??0
  p.walk=old?.walk
  p.goal=old?.goal
  p.stepAt=old?.stepAt??0
  p.chargeAt=old?.chargeAt??0
  p.steps=''
  delete p.charge
  p.bout=old?.bout
  p.profile=old?.profile
  p.root=old?.root
  if(!old||p.root>time||old.bout?.root>time)return stopWalk(p)
  const weapon=p.kit?.split('|')[0]
  const input=move.pvp
  const rival=input?.enabled&&!(old.stunned>time)&&!(old.cooldowns?.['Steel sword']>time)&&input.command==='attack'&&input.mode==='Melee'&&input.ability==='Steel sword'&&
    peers.find(q=>q.id===input.target&&q.profile?.enabled&&!q.bout&&q.hp&&openPvp(p,q))
  if((rival||move.charge!==undefined&&
     move.hits?.some(h=>h.id===move.charge&&h.kind==='Melee'&&h.life===(scene.npcs[h.id]?.life??0)))&&!old.bout&&time>=p.chargeAt&&
     (weapon==='Steel sword'||catalog[weapon]?.slot==='Steel sword')){
    const id=move.charge
    const [,,x,z]=spawns[id]??[]
    const enemy=rival||(scene.npcs[id]??{x,z,hp:1})
    if(enemy.hp&&rangeDistance(p,enemy)<=chargeRange){
      const path=route(p,enemy,1,distance,obstacles(scene))
      const end=path?.at(-1)??p
      if(path&&(rival?distance(end,rival)===1&&openPvp(end,rival):canFight({...end,pk:true},enemy))){
        p.x=end.x;p.z=end.z
        p.chargeAt=time+15000
        p.stepAt=time+stepMs
        return stopWalk(p)
      }
    }
  }
  if(move.walk===undefined)return
  stopWalk(p)
  if(!move.walk||!distance(p,move.walk))return
  const {x,z}=move.walk
  const occupied=obstacles(scene)
  if(occupied.has(key(x,z)))return
  const path=route(p,{x,z},0,distance,occupied)
  if(!path?.length)return
  p.goal={x,z}
  p.walk=directions(p,path)
  p.stepAt=Math.max(time,p.stepAt)
}

export function advanceWalk(p,roster,scene,time){
  if(!p.walk)return false
  // Service time can exceed one step. Consume only elapsed deadlines on
  // the existing route, checking collisions and combat at every tile.
  let changed=false
  for(let i=0;i<8&&p.walk;i++){
    if(!advanceTile(p,roster,scene,time))break
    changed=true
  }
  if(p.walk&&p.stepAt<=time)p.stepAt=time+stepMs
  return changed
}

function advanceTile(p,roster,scene,time){
  const [dx,dz]=dirs[p.walk[0]]
  const next={x:p.x+dx,z:p.z+dz}
  const foe=roster.find(other=>other.id===p.bout?.foe)
  const locked=p.bout?.stage==='locked'
  if(p.root>time||p.bout?.root>time||!validGoal(next)||spawns.some(([,,x,z],id)=>{
    const n=scene.npcs[id]??{x,z,hp:1}
    return n.hp&&!distance(n,next)
  })||
    locked&&(!foe||inRange(p,foe)||!distance(next,foe)||
      distance(next,foe)>=distance(p,foe)||!openPvp(next,foe))){
    stopWalk(p)
    return true
  }
  if(time<p.stepAt)return false
  Object.assign(p,next,{heading:Math.atan2(dx,dz),movedAt:time})
  p.stepAt+=stepMs
  p.walk=p.walk.slice(1)
  if(!p.walk)stopWalk(p)
  return true
}
