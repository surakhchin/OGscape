import {shieldPower,catalog,recipes,bowModes,rangeDistance,distance,sharedFrontier} from './rules.mjs'

const foods={Apple:6,Pie:16}
const supplies=['Apple','Pie','Arrows','Fire','Water','Earth']
const commands=['attack','cancel','retreat','chase','Apple','Pie']
export function validPvp(p){
  if(p===undefined)return true
  return !!p&&typeof p.enabled==='boolean'&&['Melee','Bow','Magic'].includes(p.mode)&&
    ['Melee','Magic','Range',null].includes(p.prayer)&&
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
function turn(p,q,now,random){
  const b=p.bout
  if(b.food){
    const food=b.food
    delete b.food
    if(p.hp<p.max&&spend(p,{[food]:1})){
      const heal=Math.min(p.max-p.hp,foods[food])
      p.hp+=heal
      return {food,heal}
    }
  }
  if(!inRange(p,q)||b.reload>now)return
  const {mode,weapon,rocket}=loadout(p)
  const magic=mode==='Magic',bow=mode==='Bow'
  const kind=magic?p.profile.spell:mode
  if(!kind)return {empty:true}
  const cost=magic?{...recipes[kind]}:bow&&!rocket?{Arrows:1}:{}
  delete cost.Air
  if(!spend(p,cost))return {empty:true}
  const style=p.profile.style
  const ticks=magic?8:bow?bowModes[style].ticks:6
  b.reload=now+Math.max(3,ticks-(weapon?.speed||0))*200
  const armor=new Map(equipped(q).filter(g=>g.category==='Armor').map(g=>[g.slot,g.rank]))
  const reduction=[...armor.values()].reduce((sum,n)=>sum+n,0)
  const power=5+Math.floor(p.level/4)+(weapon?.power||0)+(magic?weapon?.onHit||0:0)
  let damage=1+Math.floor(random()*power)
  if(bow&&random()>bowModes[style].accuracy)damage=0
  if(kind==='Root'||kind==='Weaken')damage=weapon?.onHit||0
  if(kind==='Weaken')q.bout.weak=now+6000
  if((kind==='Root'||kind==='Frost')&&!(q.bout.rootGuard>now)){
    q.bout.root=now+(kind==='Root'?2000:1000)
    q.bout.rootGuard=q.bout.root+2000
  }
  if(b.weak>now)damage=Math.floor(damage/2)
  damage=Math.round(damage*(1-reduction/100))
  if(q.profile.prayer===(bow?'Range':mode))damage=Math.floor(damage/4)
  const absorbed=q.guard?.until>now?Math.min(q.guard.hp,damage):0
  if(absorbed)q.guard.hp-=absorbed
  return {kind,damage:damage-absorbed,absorbed,rocket,style:bow?style:undefined}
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
      distance(p,opponent)<distance(old,opponent)&&distance(p,old)<=Math.min(14,Math.ceil((now-(old.movedAt??now))/200)+1)&&sharedFrontier(p,opponent)
    const locked=old?.bout?.stage==='locked'
    if(locked&&p.profile){
      // A delayed equipment update must not put a spent arrow back.
      for(const k of supplies)p.profile.stock[k]=Math.min(p.profile.stock[k],old.profile.stock[k])
    }
    if(locked||old?.result&&old.result.revision!==input?.seen){
      Object.assign(p,{hp:old.hp,max:old.max,level:old.level})
      if(locked?!closing:old.result?.message==='Defeated'){
        Object.assign(p,{x:old.x,z:old.z,steps:''})
      }
    }
    if(old?.bout?.root>now)Object.assign(p,{x:old.x,z:old.z,steps:''})
    p.movedAt=old&&distance(old,p)===0?old.movedAt:now
    if(!!p.profile?.enabled!==!!old?.profile?.enabled)mark(p)
  }
  for(const r of roster){
    if(!r.bout)continue
    const other=find(r.bout.foe)
    if(!other||other.bout?.foe!==r.id||r.bout.until<=now||!sharedFrontier(r,other)||
       rangeDistance(r,other)>24||!r.profile?.enabled||!other.profile?.enabled){
      end(r,'Combat ended')
      if(other?.bout?.foe===r.id)end(other,'Combat ended')
    }
  }
  if(automatic){
    for(const actor of roster){
      if(!actor.bout)continue
      const opponent=find(actor.bout.foe)
      if(actor.bout.stage==='chasing'&&actor.bout.pursuing&&opponent&&
         distance(actor,opponent)&&inRange(actor,opponent)){
        for(const r of [actor,opponent]){
          Object.assign(r.bout,{stage:'locked',next:now,rounds:0})
          r.steps=''
          delete r.walk
          delete r.goal
        }
      }
      if(actor.bout.stage==='locked'&&opponent?.bout?.foe===actor.id)resolveRound(actor,opponent,revision,now,random,mark,end)
    }
    return dirty
  }
  if(!p||!input?.enabled||!p.hp)return dirty
  const cmd=input.command
  const q=find(p.bout?.foe??input.target)
  if(!q||q===p||!q.profile?.enabled||!q.hp||!sharedFrontier(p,q)||rangeDistance(p,q)>24)return dirty
  function pair(stage,ttl,pursuer=p){
    for(const [a,b] of [[p,q],[q,p]]){
      a.bout={foe:b.id,stage,until:now+ttl,rounds:0,next:now+1200,pursuing:a===pursuer}
      if(stage==='locked'){a.steps='';delete a.walk;delete a.goal}
      mark(a)
    }
  }
  if(cmd==='attack'&&!p.bout&&!q.bout)pair('chasing',15000)
  if(!p.bout)return dirty
  if(cmd==='cancel'&&(p.bout.stage==='escaped'||p.bout.stage==='chasing'&&p.bout.pursuing)){
    end(p,'Combat ended');end(q,'Combat ended')
    return dirty
  }
  if(cmd==='chase'&&p.bout.stage==='escaped'&&now>=p.bout.next)pair('chasing',15000)
  if(p.bout.stage==='chasing'&&distance(p,q)){
    const attacker=p.bout.pursuing?p:q
    const defender=attacker===p?q:p
    if(inRange(attacker,defender)||cmd==='attack'&&input.target===q.id&&inRange(p,q)){
      pair('locked',15000,attacker)
      p.bout.next=q.bout.next=now
    }
  }
  if(p.bout.stage!=='locked')return dirty
  if(cmd==='retreat'&&p.bout.rounds>=3&&!(p.bout.root>now)){
    pair('escaped',12000)
    p.bout.next=q.bout.next=now+2000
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
    actor.fx={revision,foe:enemy.id,until:now+1800,...event}
    if(event?.kind==='Drain')actor.hp=Math.min(actor.max,actor.hp+Math.min(2,event.damage))
    mark(actor)
  }
  p.hp=Math.max(0,p.hp-(b?.damage||0))
  q.hp=Math.max(0,q.hp-(a?.damage||0))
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
  return {id:p.id,hp:p.hp,x:p.x,z:p.z,spent:p.spent,result:p.result,
    guard:p.guard&&{token:p.guard.token,hp:p.guard.until>now?p.guard.hp:0},
    fx:p.fx?.until>now?p.fx:undefined,
    bout:b&&{foe:b.foe,pursuing:b.pursuing,stage:b.stage,rounds:b.rounds,wait:Math.max(0,b.next-now),
      rooted:Math.max(0,(b.root||0)-now),expires:b.until-now}}
}
