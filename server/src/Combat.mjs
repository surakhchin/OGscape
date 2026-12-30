import {Duel,abilities,bowModes,catalog,chargeRange,distance,openPvp,rangeDistance,route,shieldPower,spawns,weapons,sharedFrontier} from '../../world.js'
import {clips} from '../../motion.js'
import {validPvp} from '../../backend/src/pvp.mjs'

// The room owns HP, deadlines and rolls. Guest inventory and XP changes
// are still reported by the client in this local build.
export class Combat {
  fighters=new Map()
  serial=0
  constructor(room){this.room=room}
  get now(){return this.room.state.tick*50}
  join(id,p){
    const d=new Duel({},{},()=>{},()=>{})
    d.starterKit()
    this.fighters.set(id,{id,p,d,spent:{},reload:0,root:0,weak:0,guard:0,shieldAt:0,nextFood:0})
    Object.assign(p,{kit:'Steel sword|Shield',level:10,max:d.maxHP,hp:d.maxHP,dueling:false})
  }
  leave(id){
    const a=this.fighters.get(id)
    this.fighters.delete(id)
    if(a?.bout)this.end(a)
  }
  stop(a){
    a.p.preview=''
    const pending=this.room.pending.get(a.id)
    if(pending)a.p.ack=pending.seq
    this.room.pending.delete(a.id)
  }
  frozen(id){
    const a=this.fighters.get(id)
    return !a?.p.hp||!!a.bout||a?.root>this.now
  }
  send(a,message){
    const {id,p,bout,spent}=a
    a.ack=++this.serial
    const client=this.room.clients.find(c=>c.sessionId===id)
    client?.send('battle',{id,hp:p.hp,x:p.x,z:p.z,spent,
      guard:{hp:a.guard,token:a.token},rooted:Math.max(0,a.root-this.now),
      reload:Math.max(0,a.reload-this.now),
      result:{revision:a.ack,message},
      bout:bout&&{foe:bout.foe,stage:'locked',rounds:bout.rounds,wait:bout.next-this.now,expires:15000}})
  }
  end(a,loser){
    const b=this.fighters.get(a.bout?.foe)
    for(const f of [a,b]){
      if(!f)continue
      delete f.food
      f.bout=null
      f.p.dueling=false
      this.send(f,loser?f===loser?'Defeated':'Victory':'Combat ended')
    }
  }
  configure(a,input,look){
    if(!input||!validPvp(input)||!look||typeof look.kit!=='string'||look.kit.length>240)return false
    const {p,d}=a
    const saved=this.room.guests.get(a.id)?.character.loadout
    if(!saved)return false
    const parts=look.kit?look.kit.split('|'):[]
    if(parts.some(item=>!saved.count(item)))return false
    const slots=parts.map(n=>Object.hasOwn(catalog,n)?catalog[n].slot:n)
    if(new Set(slots).size!==slots.length||slots.some(s=>!weapons.includes(s)&&s!=='Shield'&&!Object.hasOwn(d.armor,s)))return false
    const weapon=slots.find(s=>weapons.includes(s))
    if((input.mode==='Magic'&&weapon!=='Staff')||(input.mode==='Bow')!==(weapon==='Bow'))return false
    if(slots.includes('Shield')&&(weapon==='Bow'||parts.some(n=>Object.hasOwn(catalog,n)&&catalog[n].two)))return false
    d.weapon=weapon
    d.staffMelee=weapon==='Staff'&&input.mode==='Melee'
    d.fitted={}
    parts.forEach((n,i)=>{if(Object.hasOwn(catalog,n))d.fitted[slots[i]]=n})
    d.shield=slots.includes('Shield')&&!d.twoHands
    for(const s in d.armor)d.armor[s]=slots.includes(s)
    if(['Controlled','Accurate','Aggressive','Defensive'].includes(look.style))d.style=look.style
    d.restoreSkills(saved.xp)
    p.kit=look.kit
    p.level=d.characterLevel
    p.hp=Math.min(d.maxHP,p.hp+Math.max(0,d.maxHP-p.max))
    p.max=d.maxHP
    Object.assign(d,{bowMode:input.style,prayer:input.prayer,spell:input.spell})
    // Only refresh local inventory after the client has applied all previous debits.
    if(!a.stock||input.seen===a.ack){
      a.stock={}
      for(const item of ['Apple','Pie',...Object.keys(saved.stock)]){
        const amount=input.stock[item]
        a.stock[item]=Number.isSafeInteger(amount)&&amount>=0?Math.min(amount,saved.count(item)):0
      }
    }
    if(input.guard&&input.guard!==a.token&&d.shield&&this.now>=a.shieldAt){
      a.token=input.guard
      a.guard=shieldPower(catalog[d.fitted.Shield])
      a.shieldAt=this.now+15000
      a.guardUntil=this.now+5000
    }
    return true
  }
  spend(a,cost){
    if(Object.entries(cost).some(([k,n])=>!(a.stock[k]>=n)))return false
    for(const [k,n] of Object.entries(cost)){
      a.stock[k]-=n
      a.spent[k]=(a.spent[k]||0)+n
    }
    return true
  }
  heal(a,n){a.p.hp=Math.min(a.p.max,a.p.hp+n)}
  input(id,input,look,rest){
    const a=this.fighters.get(id)
    if(!a||!this.configure(a,input,look))return false
    this.command(a,input,rest)
    return true
  }
  command(a,input,rest){
    const id=a.id
    const {command,target,ability}=input
    const b=this.fighters.get(a.bout?.foe??target)
    if(rest&&!a.bout&&[[8,31],[17,36],[9,27]].some(([x,z])=>distance(a.p,{x,z})<=1))this.heal(a,a.p.max)
    if(command==='Apple'||command==='Pie'){
      if(a.bout)a.food=command
      else this.eat(a,command)
    }
    if(command==='retreat'&&a.bout?.rounds>=3&&this.now>=a.root){
      b.stunned=this.now+2000
      return this.end(a)
    }
    if(command==='attack'&&b?.p.hp&&a!==b&&b.stock&&openPvp(a.p,b.p)&&!(a.stunned>this.now)&&(!b.bout||b.bout.foe===id)){
      if(!a.bout&&a.d.mode==='Melee'){
        if(ability==='Steel sword'&&this.canCharge(a,b.p)){
          const path=route(a.p,b.p,1,distance,this.room.encounters.obstacles())
          const end=path?.at(-1)
          if(end&&openPvp(end,b.p)){
            a.dashGap=rangeDistance(a.p,end)
            a.p.x=end.x
            a.p.z=end.z
          }
        }
        if(distance(a.p,b.p)===1){
          for(const [f,g] of [[a,b],[b,a]]){
            this.stop(f)
            f.p.dueling=true
            f.p.heading=Math.atan2(g.p.x-f.p.x,g.p.z-f.p.z)
            // The defender joins the attack cycle after taking melee damage.
            f.bout={foe:g.id,next:this.now,rounds:0,attacking:f===a}
          }
          return this.round(a,b,ability)
        }
      }else if(!a.bout||ability||!a.bout.attacking){
        if(a.bout){
          if(target!==b.id)return this.send(a)
          delete a.bout.counterAt
          a.bout.attacking=true
        }
        this.hit(a,b,ability)
        if(this.finish(a,b))return
        this.send(b)
      }
    }
    this.send(a)
  }
  eat(a,key){
    if(this.now<a.nextFood||a.p.hp>=a.p.max||!this.spend(a,{[key]:1}))return false
    this.heal(a,key==='Pie'?16:6)
    a.nextFood=this.now+1200
    return true
  }
  canCharge(a,q){
    return a.d.weapon==='Steel sword'&&this.now>=a.root&&this.now>=a.d.abilityReady['Steel sword']&&rangeDistance(a.p,q)<=chargeRange
  }
  roll(a,q,ability){
    const {d,p}=a,now=this.now
    const bow=d.mode==='Bow',magic=d.mode==='Magic'
    if(d.mode==='Melee'?distance(p,q)!==1:rangeDistance(p,q)>d.reach)return
    const kind=magic?d.spell:d.mode
    if(!kind)return
    const special=ability===d.weapon&&now>=d.abilityReady[ability]&&(!d.staffMelee||ability!=='Staff')?abilities[ability]:undefined
    if(!special&&a.reload>now)return
    const double=special==='Double Tap',boost=special==='Empower'
    const cost=magic?Object.fromEntries(d.cost(kind)):bow&&!d.launching?{Arrows:double?2:1}:{}
    if(!this.spend(a,cost))return {empty:true}
    if(special)d.abilityReady[ability]=now+15000
    const style=d.bowMode
    a.reload=now+200*Math.max(2,(bow?bowModes[style].ticks:magic?8:6)-(d.weaponSpec?.speed||0))
    const damage=()=>{
      const chance=bow?bowModes[style].accuracy+.01*(d.level('Ranged')-1):magic?1:d.meleeStyle[0]+.015*(d.level('Attack')-1)
      const [lo,hi]=magic?d.spellRange(kind):[1,d.maxHit]
      let n=Math.random()<chance?lo+Math.floor(Math.random()*(hi-lo+1)):0
      if(special==='Charge')n+=Math.ceil(hi/2)
      if(boost&&hi>lo)n=Math.ceil(n*1.5)
      return a.weak>now?Math.floor(n/2):n
    }
    return {kind,special,rocket:d.launching,style,damage:damage(),second:double?{damage:damage()}:undefined}
  }
  hurt(b,kind,n){
    const mode=kind==='Bow'?'Range':kind==='Melee'?'Melee':'Magic'
    n=Math.round(n*(1-b.d.armorReduction/100))
    if(b.d.prayer===mode)n=Math.floor(n/4)
    const absorbed=Math.min(n,b.guard)
    b.guard-=absorbed
    b.p.hp=Math.max(0,b.p.hp-n+absorbed)
    return {damage:n-absorbed,absorbed}
  }
  hit(a,b,ability){
    const fx=this.roll(a,b.p,ability)
    if(!fx)return
    if(fx.kind){
      Object.assign(fx,this.hurt(b,fx.kind,fx.damage))
      a.p.heading=Math.atan2(b.p.x-a.p.x,b.p.z-a.p.z)
      if(!b.p.preview)b.p.heading=Math.atan2(a.p.x-b.p.x,a.p.z-b.p.z)
      if(fx.special==='Charge'){
        fx.landing={x:a.p.x,z:a.p.z}
        fx.duration=Math.round(280+85*Math.sqrt(a.dashGap??0))
        delete a.dashGap
      }
      if(fx.kind==='Melee'&&fx.damage>0&&b.p.hp&&b.bout?.foe===a.id&&
          !b.bout.attacking&&distance(a.p,b.p)===1){
        const contact=fx.duration??clips['Melee:'+a.d.style][1]
        b.bout.counterAt??=Math.max(this.now+contact,b.reload)
      }
      if(fx.second)fx.second=this.hurt(b,fx.kind,fx.second.damage)
      const boost=fx.special?2:1
      if(fx.kind==='Drain')this.heal(a,Math.min(2*boost,fx.damage))
      if(fx.kind==='Weaken')b.weak=this.now+6000*boost
      if(['Root','Frost'].includes(fx.kind)&&!(b.immune>this.now)){
        this.stop(b)
        b.root=this.now+(fx.kind==='Root'?2000:1000)*boost
        b.immune=b.root+2000
      }
    }
    this.room.broadcast('effect',{id:a.id,fx:{...fx,foe:b.id,revision:++this.serial}})
  }
  finish(a,b){
    if(a.p.hp&&b.p.hp)return false
    const loser=a.p.hp?b:a
    this.defeat(loser)
    if(a.bout)this.end(a,loser)
    else {this.send(loser,'Defeated');this.send(loser===a?b:a,'Victory')}
    return true
  }
  defeat(a){
    this.stop(a)
    // Allow time for the final projectile, collapse and a brief resting pose.
    a.respawnAt=this.now+2500
    a.root=a.weak=a.guard=0
    this.room.encounters.leave(a.id)
    this.room.publish()
  }
  round(a,b,ability){
    for(const [f,g] of [[a,b],[b,a]]){
      f.bout.next=this.now+1200
      f.bout.rounds++
      const food=f.food
      delete f.food
      const ate=food&&this.eat(f,food)
      if(ate&&f.bout.counterAt)f.bout.counterAt=f.bout.next
      if(ate&&f.bout.responding)f.reload=Math.max(f.reload,f.bout.next)
      if(f.bout.attacking&&!f.bout.responding&&!ate)this.hit(f,g,f===a?ability:undefined)
      if(this.finish(f,g))return
    }
    this.send(a);this.send(b)
  }
  retaliate(n){
    const a=this.fighters.get(n.owner)
    if(!a?.p.hp||!a.stock||!n.hp||!sharedFrontier(n,a.p)||n.attackAt>this.now)return
    const [name,role]=spawns[n.id]
    const melee=distance(a.p,n)===1
    const kind=melee?'Melee':name==='Pike'?'Bow':({dragon:'Ember',mage:'Frost',wraith:'Weaken'})[role]
    if(!kind||rangeDistance(a.p,n)>8)return
    if(n.attackAt==null){n.attackAt=this.now+600;return}
    n.attackAt=this.now+(melee?1200:2000)
    const max=role==='dragon'?12:role==='chicken'?1:role==='hog'?3:5
    const damage=melee?(Math.random()<(a.d.shield ? .65 : .8)?1+Math.floor(Math.random()*max):0):role==='dragon'?6:name==='Pike'?4:2
    const hit=this.hurt(a,kind,n.weak>this.now?Math.min(1,damage):damage)
    this.room.broadcast('effect',{npc:n.id,fx:{kind,...hit,foe:a.id,revision:++this.serial}})
    if(!a.p.hp){
      this.defeat(a)
      return this.end(a,a)
    }
    this.send(a)
  }
  tick(){
    for(const a of this.fighters.values()){
      if(a.respawnAt){
        if(this.now<a.respawnAt)continue
        delete a.respawnAt
        this.stop(a)
        Object.assign(a.p,{x:-5,z:0,hp:a.p.max,heading:0,life:a.p.life+1})
        this.send(a,'Respawned')
        this.room.publish()
        continue
      }
      if(a.guardUntil<=this.now)a.guard=0
      // Reply on contact without advancing the three-round movement lock.
      if(a.bout?.counterAt<=this.now){
        const b=this.fighters.get(a.bout.foe)
        delete a.bout.counterAt
        if(b?.bout?.foe===a.id&&distance(a.p,b.p)===1&&openPvp(a.p,b.p)){
          a.bout.attacking=true
          a.bout.responding=true
        }
      }
      if(a.bout?.responding&&a.reload<=this.now&&!a.food){
        const b=this.fighters.get(a.bout.foe)
        this.hit(a,b)
        if(this.finish(a,b))continue
        if(a.reload<=this.now)delete a.bout.responding
        this.send(a);this.send(b)
      }
      if(a.bout?.next<=this.now)this.round(a,this.fighters.get(a.bout.foe))
    }
  }
}
