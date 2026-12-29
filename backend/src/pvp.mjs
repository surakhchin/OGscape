import {abilities,shieldPower,catalog,recipes,bowModes,rangeDistance,distance,openPvp} from './rules.mjs'

const foods={Apple:6,Pie:16}
const supplies=['Apple','Pie','Arrows','Fire','Water','Earth']
const commands=['attack','retreat','Apple','Pie']
export function validPvp(p){
  if(p===undefined)return true
  return !!p&&typeof p.enabled==='boolean'&&['Melee','Bow','Magic'].includes(p.mode)&&
    ['Melee','Magic','Range',null].includes(p.prayer)&&
    (p.ability==null||typeof p.ability==='string'&&Object.hasOwn(abilities,p.ability))&&
    (p.guard===undefined||Number.isSafeInteger(p.guard)&&p.guard>0)&&
    (p.command===undefined||commands.includes(p.command))&&
    (p.target===undefined||typeof p.target==='string'&&p.target.length<=36)&&
    (p.spell===null||typeof p.spell==='string'&&Object.hasOwn(recipes,p.spell))&&
    typeof p.style==='string'&&Object.hasOwn(bowModes,p.style)&&
    supplies.every(k=>Number.isSafeInteger(p.stock?.[k])&&p.stock[k]>=0)
}

const equipped=p=>(p.kit||'').split('|').filter(n=>Object.hasOwn(catalog,n)).map(n=>catalog[n])
function loadout(p){
  const gear=equipped(p)
  const mode=p.profile.mode
  const slot=mode==='Magic'?'Staff':mode==='Bow'?'Bow':'Steel sword'
  const weapon=gear.find(g=>g.slot===slot)
  const rocket=weapon?.type==='rocket'
  const range=mode==='Melee'?1:mode==='Magic'?24:bowModes[p.profile.style].reach
  return {mode,weapon,rocket,reach:range+(weapon?.reach||0)}
}
export function inRange(p,q){
  const {mode,reach}=loadout(p)
  return mode==='Melee'?distance(p,q)===1:rangeDistance(p,q)<=reach
}
function spend(p,cost){
  for(const [key,n] of Object.entries(cost))if(!(p.profile.stock[key]>=n))return false
  for(const [key,n] of Object.entries(cost)){
    p.profile.stock[key]-=n
    p.spent[key]=(p.spent[key]||0)+n
  }
  return true
}
function turn(p,q,now,random,specialOnly=false){
  const b=p.bout??p
  if(b.food&&!specialOnly){
    const food=b.food
    delete b.food
    if(p.hp<p.max&&spend(p,{[food]:1})){
      const heal=Math.min(p.max-p.hp,foods[food])
      p.hp+=heal
      return {food,heal}
    }
  }
  if(!inRange(p,q))return
  const {mode,weapon,rocket}=loadout(p)
  const magic=mode==='Magic',bow=mode==='Bow'
  const kind=magic?p.profile.spell:mode
  if(!kind)return {empty:true}
  const slot=magic?'Staff':bow?'Bow':'Steel sword'
  const equippedSlot=weapon||p.kit?.split('|')[0]===slot
  const special=equippedSlot&&b.ability===slot&&!(p.cooldowns?.[slot]>now)?abilities[slot]:undefined
  delete b.ability
  if(!special&&(specialOnly||p.reload>now))return
  const double=special==='Double Tap',boost=special==='Empower'?2:1
  const cost=magic?{...recipes[kind]}:bow&&!rocket?{Arrows:double?2:1}:{}
  delete cost.Air
  if(!spend(p,cost))return {empty:true}
  const style=p.profile.style
  const ticks=magic?8:bow?bowModes[style].ticks:6
  if(special)(p.cooldowns??={})[slot]=now+15000
  p.reload=now+Math.max(3,ticks-(weapon?.speed||0))*200
  const armor=new Map(equipped(q).filter(g=>g.category==='Armor').map(g=>[g.slot,g.rank]))
  const reduction=[...armor.values()].reduce((sum,n)=>sum+n,0)
  const power=5+Math.floor(p.level/4)+(weapon?.power||0)+(magic?weapon?.onHit||0:0)
  if(kind==='Weaken')q.weak=now+6000*boost
  if((kind==='Root'||kind==='Frost')&&!(q.rootGuard>now)){
    q.root=now+(kind==='Root'?2000:1000)*boost
    q.rootGuard=q.root+2000
    delete q.walk
    delete q.goal
    q.steps=''
  }
  function roll(){
    let damage=1+Math.floor(random()*power)
    if(bow&&random()>bowModes[style].accuracy)damage=0
    if(kind==='Root'||kind==='Weaken')damage=weapon?.onHit||0
    if(special==='Charge')damage+=Math.ceil(power/2)
    if(boost===2&&kind!=='Root'&&kind!=='Weaken')damage=Math.ceil(damage*1.5)
    if(p.weak>now)damage=Math.floor(damage/2)
    damage=Math.round(damage*(1-reduction/100))
    if(q.profile.prayer===(bow?'Range':mode))damage=Math.floor(damage/4)
    const absorbed=q.guard?.until>now?Math.min(q.guard.hp,damage):0
    if(absorbed)q.guard.hp-=absorbed
    return {damage:damage-absorbed,absorbed}
  }
  const first=roll()
  return {kind,...first,second:double?roll():undefined,special,rocket,style:bow?style:undefined}
}

// Both input and timer invocations use the same conditional room write.
// A committed round advances both deadlines together.
export function advancePvp(roster,p,old,input,revision,now,random=Math.random,automatic=false){
  const find=id=>roster.find(r=>r.id===id)
  const dirty=new Set()
  const mark=r=>dirty.add(r.id)
  function end(r,message){
    delete r.bout
    r.result={revision,message}
    mark(r)
  }
  if(p){
    for(const k of ['stunned','root','rootGuard','weak','reload','cooldowns'])p[k]=old?.[k]
    p.spent=old?.spent??{}
    p.bout=old?.bout
    p.result=old?.result
    p.fx=old?.fx
    p.guard=old?.guard
    if(input?.guard&&p.guard?.token!==input.guard&&!(p.guard?.ready>now)){
      const shield=equipped(p).find(g=>g.slot==='Shield')
      if(shield||p.kit?.split('|').includes('Shield')){
        p.guard={token:input.guard,hp:shieldPower(shield),until:now+5000,ready:now+15000}
      }
    }
    if(input){
      const {enabled,mode,prayer,style,spell,stock}=input
      p.profile={enabled,mode,prayer,style,spell,stock:Object.fromEntries(supplies.map(k=>[k,stock[k]]))}
    }
    const opponent=find(old?.bout?.foe)
    const closing=opponent&&distance(p,opponent)>0&&old.bout.stage==='locked'&&p.profile&&!inRange({...p,x:old.x,z:old.z},opponent)&&
      distance(p,opponent)<distance(old,opponent)&&distance(p,old)<=Math.min(14,Math.ceil((now-(old.movedAt??now))/200)+1)&&openPvp(p,opponent)
    const locked=old?.bout?.stage==='locked'
    if((locked||old?.result&&old.result.revision!==input?.seen)&&old.profile&&p.profile){
      // A delayed equipment update must not put a spent arrow back.
      for(const k of supplies)p.profile.stock[k]=Math.min(p.profile.stock[k],old.profile.stock[k])
    }
    if(locked||old?.result&&old.result.revision!==input?.seen){
      Object.assign(p,{hp:old.hp,max:old.max,level:old.level})
      if(locked?!closing:old.result?.message==='Defeated'){
        Object.assign(p,{x:old.x,z:old.z,steps:''})
      }
    }
    if(old?.root>now)Object.assign(p,{x:old.x,z:old.z,steps:''})
    p.movedAt=old&&distance(old,p)===0?old.movedAt:now
    if(!!p.profile?.enabled!==!!old?.profile?.enabled)mark(p)
  }
  for(const r of roster){
    if(!r.bout)continue
    const other=find(r.bout.foe)
    if(r.bout.stage!=='locked'||!other||other.bout?.foe!==r.id||r.bout.until<=now||!openPvp(r,other)||
       rangeDistance(r,other)>24||!r.profile?.enabled||!other.profile?.enabled){
      end(r,'Combat ended')
      if(other?.bout?.foe===r.id)end(other,'Combat ended')
    }
  }
  if(automatic){
    for(const actor of roster){
      if(!actor.bout)continue
      const opponent=find(actor.bout.foe)
      if(actor.bout.stage==='locked'&&opponent?.bout?.foe===actor.id)resolveRound(actor,opponent,revision,now,random,mark,end)
    }
    return dirty
  }
  if(!p||!input?.enabled||!p.hp)return dirty
  const cmd=input.command
  if(cmd==='attack'&&p.stunned>now)return dirty
  const q=find(p.bout?.foe??input.target)
  if(!q||q===p||!q.profile?.enabled||!q.hp||!openPvp(p,q)||rangeDistance(p,q)>24)return dirty
  // A shot changes health and supplies without pairing the two players.
  if(cmd==='attack'&&!p.bout&&!q.bout&&input.mode!=='Melee'){
    p.ability=input.ability
    const event=turn(p,q,now,random)
    delete p.ability
    if(!event)return dirty
    recordHit(p,q,event,revision,now,mark)
    q.hp=Math.max(0,q.hp-damageOf(event))
    p.result=q.result={revision}
    mark(q)
    finish(p,q,end)
    return dirty
  }
  if(!p.bout){
    if(cmd!=='attack'||q.bout||input.mode!=='Melee'||!inRange(p,q))return dirty
    for(const [a,b] of [[p,q],[q,p]]){
      a.bout={foe:b.id,stage:'locked',until:now+15000,rounds:0,next:now}
      a.steps=''
      delete a.walk
      delete a.goal
    }
  }
  if(cmd==='attack'&&input.ability&&input.target===q.id){
    p.bout.ability=input.ability
    // Like NPC abilities, a shortcut between swings does not advance rounds.
    if(now<p.bout.next){
      const event=turn(p,q,now,random,true)
      delete p.bout.ability
      if(event){
        recordHit(p,q,event,revision,now,mark)
        q.hp=Math.max(0,q.hp-damageOf(event))
        mark(q)
        finish(p,q,end)
      }
      return dirty
    }
  }
  if(cmd==='retreat'&&p.bout.rounds>=3&&!(p.root>now)){
    end(p,'Combat ended');end(q,'Combat ended')
    q.stunned=now+2000
    return dirty
  }
  if(cmd&&Object.hasOwn(foods,cmd))p.bout.food=cmd
  resolveRound(p,q,revision,now,random,mark,end)
  return dirty
}

function resolveRound(p,q,revision,now,random,mark,end){
  if(now<p.bout.next)return
  const a=turn(p,q,now,random),b=turn(q,p,now,random)
  for(const [actor,enemy,event] of [[p,q,a],[q,p,b]]){
    actor.bout.rounds++
    actor.bout.until=now+15000
    actor.bout.next=now+1200
    if(event)recordHit(actor,enemy,event,revision,now,mark)
    else mark(actor)
  }
  p.hp=Math.max(0,p.hp-damageOf(b))
  q.hp=Math.max(0,q.hp-damageOf(a))
  finish(p,q,end)
}

const damageOf=event=>(event?.damage||0)+(event?.second?.damage||0)
function recordHit(actor,enemy,event,revision,now,mark){
  actor.fx={revision,foe:enemy.id,until:now+1800,...event}
  if(event?.kind==='Drain')actor.hp=Math.min(actor.max,actor.hp+Math.min(event.special?4:2,event.damage))
  mark(actor)
}
function finish(p,q,end){
  if(!p.hp||!q.hp){
    for(const actor of [p,q]){
      end(actor,actor.hp?'Victory':'Defeated')
      if(!actor.hp)Object.assign(actor,{x:-5,z:0,steps:'',walk:undefined,goal:undefined,hp:actor.max})
    }
  }
}

export function privatePvp(p,now){
  if(!p.profile)return
  const b=p.bout
  return {rooted:Math.max(0,(p.root||0)-now),reload:Math.max(0,(p.reload||0)-now),id:p.id,hp:p.hp,x:p.x,z:p.z,spent:p.spent,result:p.result,
    guard:p.guard&&{token:p.guard.token,hp:p.guard.until>now?p.guard.hp:0},
    fx:p.fx?.until>now?p.fx:undefined,
    bout:b&&{foe:b.foe,stage:b.stage,rounds:b.rounds,wait:Math.max(0,b.next-now),
      expires:b.until-now}}
}
