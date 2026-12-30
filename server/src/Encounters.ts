import type { Combat } from './Combat.mjs'
import { encounter, validEncounter, view } from '../../backend/src/encounters.mjs'
import { canFight, chargeRange, distance, island, key, rangeDistance, route, safe, sharedFrontier, spawns } from '../../backend/src/rules.mjs'
import { scenery } from '../../backend/src/terrain.mjs'

type Tile = {x:number,z:number}
type Npc = Tile & {id:number, life:number, hp:number, owner?:string, lease?:number,
  revive?:number, weak?:number, walk?:number, root?:number, flee?:number, swing?:unknown}
type Hit = {id:number,life:number,kind:string,special?:string,damage:number,style?:string,rocket?:boolean}
export type Action = {life:number,pvp:unknown,look:unknown,rest?:boolean,hits?:Hit[],claim?:number,charge?:number,level?:number,
  follow?:Tile & {id:number,life:number,swing?:string,flee?:boolean,stunned?:boolean}}
type Actor = Tile & {preview:string, nextStep:number}
type Scene = {npcs:Record<number,Npc>,drops:(Tile & {id:number,expires:number})[]}
const walls = new Set(scenery.flatMap(([z,...xs]) => xs.map(x => key(x,z))))

// One copy per room. The shared rules resolve NPC lives and exclusive claims
// synchronously, so two simultaneous pickups cannot both award the same pile.
export class Encounters {
  private scene:Scene = {npcs:{},drops:[]}
  private serial = 0
  constructor(private combat:Combat) {
    spawns.forEach(([,,x,z,hp],id) => {
      this.scene.npcs[id] = {id,x:Number(x),z:Number(z),hp:Number(hp),life:0}
    })
  }

  obstacles(exclude?:number) {
    const occupied = new Set(walls)
    for (const n of Object.values(this.scene.npcs)) {
      if (n.hp && n.id !== exclude) occupied.add(key(n.x,n.z))
    }
    return occupied
  }

  visibilityChanged(from:Tile,to:Tile) {
    return this.scene.drops.some(d=>(rangeDistance(d,from)<=48)!==(rangeDistance(d,to)<=48))
  }

  snapshot(id:string, p:Tile, now:number) {
    return view(this.scene,{id,x:p.x,z:p.z},now)
  }

  leave(id:string) {
    for (const n of Object.values(this.scene.npcs)) {
      if (n.owner === id) delete n.owner
    }
  }

  act(id:string,p:Actor,input:Action,now:number) {
    if (!input || typeof input!=='object' || !validEncounter(input) || input.charge!==undefined && !Number.isInteger(input.charge)) return
    const {claim,follow,charge} = input
    const a=this.combat.fighters.get(id)
    if(!a?.stock)return
    const request=input.hits?.[0]
    const enemy=request&&this.scene.npcs[request.id]
    const hits:Hit[]=[]
    if(request&&enemy?.hp&&request.life===enemy.life&&!a.bout){
      const bow=a.d.mode==='Bow'
      const special=charge===enemy.id?'Steel sword':input.hits?.length===2?'Bow':request.special==='Empower'?'Staff':undefined
      if(special==='Steel sword'&&this.combat.canCharge(a,enemy)){
        const end=route(p,enemy,1,distance,this.obstacles())?.at(-1)
        if(end&&canFight({...end,pk:true},enemy)){
          this.combat.stop(a)
          p.x=end.x;p.z=end.z
        }
      }
      if(sharedFrontier(p,enemy)||bow&&a.d.bowMode==='Long range'&&!safe(enemy)&&(p.x<0)!==(enemy.x<0)){
        const fx=this.combat.roll(a,enemy,special)
        if(fx?.kind){
          const hit={id:enemy.id,life:enemy.life,kind:fx.kind,style:fx.style,rocket:fx.rocket,damage:fx.damage,special:fx.special}
          hits.push(hit)
          if(fx.second)hits.push({...hit,damage:fx.second.damage})
          if(fx.kind==='Weaken')enemy.weak=now+(fx.special?12000:6000)
          if(fx.kind==='Drain')this.combat.heal(a,Math.min(enemy.hp,fx.special?4:2))
          this.combat.send(a)
        }
      }
    }
    const target = follow && this.scene.npcs[follow.id]
    // Never accept an NPC position from its attacker.
    if (target && follow && target.owner===id && target.life===follow.life) {
      if (follow.flee && (target.flee??0)<=now) target.flee=now+3000
      if (follow.stunned) target.root=Math.max(target.root??0,now+250)
    }
    const actor = {id,x:p.x,z:p.z,level:a.p.level,readyAt:0}
    const seq = ++this.serial
    const receipt = encounter(this.scene,actor,{hits,claim,seq,
      follow:target && follow && {id:target.id,life:follow.life,x:target.x,z:target.z,swing:follow.swing}
    },seq,now)
    const strikes = []
    for (const hit of receipt.hits??[]) {
      const n = this.scene.npcs[hit.id]
      const source = hits?.find(h=>h.id===hit.id && h.kind===hit.kind && h.life===n.life)
      if (hit.kind==='Root'||hit.kind==='Frost') n.root=now+(hit.kind==='Root'?2000:1000)*(source?.special==='Empower'?2:1)
      strikes.push({...hit,special:source?.special,life:n.life,rocket:source?.rocket===true,
        style:typeof source?.style==='string'?source.style.slice(0,16):undefined})
    }
    return {receipt,strikes}
  }

  advance(now:number,players:{get(id:string):Tile|undefined}) {
    let changed = this.scene.drops.some(d=>d.expires<=now)
    const before = Object.values(this.scene.npcs)
    if (before.some(n=>(n.revive??Infinity)<=now || n.owner && (n.lease??0)<=now)) changed=true
    encounter(this.scene,null,{},this.serial,now)
    for (const n of Object.values(this.scene.npcs)) {
      if(n.owner)this.combat.retaliate(n)
      if (!n.owner || !n.hp || (n.root??0)>now || now-(n.walk??0)<200) continue
      const target = players.get(n.owner)
      if (!target || !sharedFrontier(n,target)) continue
      const [name,role] = spawns[n.id]
      const ranged = ['mage','dragon','wraith'].includes(String(role)) || name==='Pike'
      const fleeing = (n.flee??0)>now
      if (!fleeing && (distance(n,target)<=1 || ranged && rangeDistance(n,target)<=8)) continue
      if (fleeing && now-(n.walk??0)<400) continue
      const goal = fleeing ? {x:island(n).x+(n.x>=target.x?8:-8),z:0} : target
      const next = route(n,goal,1,distance,this.obstacles(n.id))?.[0]
      n.walk=now
      if (!next || safe(next) || !distance(next,target)) continue
      n.x=next.x
      n.z=next.z
      changed=true
    }
    return changed
  }
}
