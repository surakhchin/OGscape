export const blocked=new Set(), key=(x,z)=>x+','+z
// The atlas, ground meshes and pathfinder share these regional centers.
export const lands=[
 ['Dawnwatch',-39,-33,0x849a61,'Castle · Royal vault',true],
 ['Bandit Ridge',-13,-33,0xa07859,'Bandit camp · Badges',false],
 ['Hushwick',13,-33,0x626581,'Ruins · Wraiths',false],
 ['Boar Hollow',-39,0,0xaba654,'Farm · Hogs · Pie',false],
 ['Alderford',-13,0,0x83aa56,'Market · Copper',true],
 ['East March',13,0,0x849852,'Rowan · Coins',false],
 ['Reedmire',-39,33,0x58765a,'Marsh · Wild hogs',false],
 ['Spellfen',-13,33,0x688878,'Tower · Magicians',false],
 ['Copper Kettle',13,33,0x9fa856,'Inn · Rest and heal',true],
 ['Briarwood',-65,0,0x59844c,'Orchard · Fern and Pike',false],
 ['Sunfall',39,0,0xbc9957,'Arena · Sol and Rhea',false],
 ['Deepforge',-65,-33,0x737572,'Iron · Silver · Forge',false],
 ['Cinderpeak',39,-33,0x834638,'Dragon · Scales',false]
].map(([name,x,z,color,detail,sanctuary])=>({name,x,z,color,detail,sanctuary,depth:z?23:37}))
export const crossings=[-33,0,33].map(z=>({x:0,z,vertical:false}))
export function island({x,z}){
 if(x<=-52)return lands[z<=-20?11:9]
 if(x>=26)return lands[z<=-20?12:10]
 return lands[(z<=-20?0:z>=20?6:3)+(x<=-26?0:x>=0?2:1)]
}
export const region=p=>island(p).name
export const safe=p=>island(p).sanctuary
export function open(x,z){
 if(blocked.has(key(x,z)))return false
 if(Math.abs(x)<=1)return crossings.some(c=>Math.abs(z-c.z)<=1)
 return (x>=-51&&x<=25&&Math.abs(z)<=44)||(x>=-76&&x<=50&&z>=-44&&z<=18)
}
export const spawns=[
 ['Rowan','duelist',5,0,20],
 ['Ash','bandit',-16,-27,15],['Flint','bandit',-10,-29,16],
 ['Bristle','hog',-33,0,10],['Tusk','hog',-37,-5,12],['Truffle','hog',-39,5,10],
 ['Iris','mage',-16,28,14],['Vesper','mage',-10,30,14],
 ['Echo','wraith',9,-30,17],['Lumen','wraith',17,-36,18],
 ['Sedge','hog',-35,30,13],['Moss','hog',-43,36,14],
 ['Fern','duelist',-61,-4,18],['Pike','duelist',-69,5,22],
 ['Sol','duelist',35,4,24],['Rhea','duelist',43,-4,26],
 ['Garnet','bandit',-61,-31,28],['Brim','dragon',42,-35,120],
 ['Pip','chicken',-37,-11,5],['Fluff','chicken',-42,-10,5]
].map(([name,role,x,z,hp])=>[name,role,x,z,hp+4*danger({x,z})])
export function danger({x,z}){
 return Math.floor(Math.hypot(x+13,z)/20)
}
export const rewards={
 dragon:{Scale:3,Coins:160,Apple:10},chicken:{Feather:2},wraith:{Crystal:2,Coins:15},duelist:{Apple:5,Coins:30},bandit:{Badge:1,Coins:12,Arrows:15},
 hog:{Hide:1,Apple:2},mage:{Crystal:1,Fire:8,Water:8,Earth:8,Air:8}
}
export const buyPrices={Apple:4,Arrows:2,Air:2,Fire:3,Earth:3,Water:3}
export const prices={Scale:100,Feather:3,Leather:28,Pie:16,Grain:2,Copper:4,Iron:9,Silver:18,Bronze:14,Steel:28,Ingot:50,Badge:18,Hide:10,Crystal:25,Apple:2,Arrows:1,Air:1,Earth:1,Water:1,Fire:1}
export function route(start,target,reach=0,metric=distance,occupied=new Set()){
 const queue=[{x:start.x,z:start.z}],seen=new Set([key(start.x,start.z)])
 for(const node of queue){
  const {x,z}=node
  if(metric(node,target)<=reach){
   const path=[]
   for(let cur=node;cur.prev;cur=cur.prev)path.push({x:cur.x,z:cur.z})
   return path.reverse()
  }
  for(const [i,j] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]){
   const id=key(i,j)
   if(!seen.has(id)&&!occupied.has(id)&&open(i,j)){
    seen.add(id)
    queue.push({x:i,z:j,prev:node})
   }
  }
 }
 return null
}
export function sharedFrontier(a,b){
 if(safe(a)||safe(b)||(a.x<0)!==(b.x<0))return false
 if(region(a)===region(b))return true
 const steps=Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z))
 for(let i=1;i<steps;i++){
  const p={x:Math.round(a.x+(b.x-a.x)*i/steps),z:Math.round(a.z+(b.z-a.z)*i/steps)}
  if(safe(p)||p.z>18&&(p.x< -51||p.x>25))return false
 }
 return true
}
export function canFight(player,enemy){
 return player.pk && sharedFrontier(player,enemy)&&enemy.hp>0&&Math.abs(player.x-enemy.x)+Math.abs(player.z-enemy.z)===1
}

export const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.z-b.z)
export const rangedReach=24
export const chargeRange=48
export const rangeDistance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const bowModes={
 Accurate:{reach:22,ticks:6,accuracy:1},
 'Rapid fire':{reach:22,ticks:4,accuracy:.78},
 'Long range':{reach:40,ticks:9,accuracy:.9}
}
export const pinned=['Steel sword','Shield','Bow','Staff']
export const pocketFor={Air:'runes',Water:'runes',Earth:'runes',Fire:'runes',Arrows:'quiver',Apple:'food'}
export const abilities={'Steel sword':'Charge',Bow:'Double Tap',Staff:'Empower'}
export const weapons=['Steel sword','Bow','Staff']
export const recipes={Bolt:{Air:2,Fire:1},Root:{Air:1,Earth:2},Weaken:{Air:1,Water:2},Frost:{Water:2,Earth:1},Ember:{Fire:3,Air:2},Drain:{Water:1,Earth:2,Fire:1}}
export const threshold=level=>20*level*(level-1)
export const skillLevel=xp=>Math.min(99,Math.floor((1+Math.sqrt(1+xp/5))/2))
export const metals=['Iron','Steel','Mithril','Adamant','Titanium','Rune','Dragon']
const finishes=['#9ca3ac','#cedae5','#749df6','#7dc582','#d4acfa','#42d9e5','#ff7859']
const shieldPower=spec=>3+(spec?.rank||0)
export const catalog={}
for(const [i,metal] of metals.entries()){
 const rank=i+1
 function add(type,slot,category,extra={}){
  const name=metal+' '+type
  const price=[150,600,2200,6500,15000,34000,90000][i]
  const armor=category==='Armor'
  const spec={name,type,metal,slot,category,rank,color:finishes[i],power:armor?0:rank,reach:0,speed:0,...extra}
  spec.detail=armor?rank+'% damage reduction':'+'+spec.power+' max hit'+(spec.two?' · Two hands':'')+(spec.reach?' · +'+spec.reach+' tiles':'')+(spec.speed>0?' · Faster':spec.speed<0?' · Slower':'')
  if(slot==='Shield')spec.detail+=' · '+shieldPower(spec)+' barrier HP'
  if(spec.onHit)spec.detail+=' · +'+spec.onHit+' on every spell'
  catalog[name]=spec
  prices[name]=price/2
  if(metal!=='Dragon')buyPrices[name]=price
 }
 for(const slot of ['Helm','Mail','Greaves','Boots','Shield'])add(slot.toLowerCase(),slot,'Armor')
 add('shortsword','Steel sword','Melee',{speed:1})
 add('longsword','Steel sword','Melee',{power:rank+2})
 add('scimitar','Steel sword','Melee',{power:rank+1,speed:1})
 add('axe','Steel sword','Melee',{power:rank+3,speed:-1})
 add('two-handed sword','Steel sword','Melee',{two:true,power:rank+5,speed:-1})
 add('shortbow','Bow','Bows',{speed:1,two:true})
 add('recurve bow','Bow','Bows',{power:rank+2,two:true})
 add('longbow','Bow','Bows',{power:rank+3,reach:8,speed:-1,two:true})
 add('swift staff','Staff','Staffs',{speed:2,onHit:1})
 add('storm staff','Staff','Staffs',{power:rank+2,onHit:2})
 add('spire staff','Staff','Staffs',{reach:6,power:rank+1,onHit:1})
 add('bazooka','Bow','Bows',{type:'rocket',power:rank+8,reach:8,speed:-5,two:true})
 catalog[metal+' bazooka'].detail+=' · Unlimited rockets'
}
export class Duel {
 constructor(player,rival,notify,animate,random=Math.random){
  Object.assign(this,{player,rival,notify,animate,random,style:'Controlled',food:3,wins:0,clock:0})
  this.xp={Attack:0,Strength:0,Defence:0,Ranged:0,Magic:0,Hitpoints:0,Mining:0,Smelting:0,Skinning:0,Cooking:0}
  this.fitted={}
  this.prayer=null
  this.loot={}
  this.spell=null
  this.bowMode='Accurate'
  this.staffMelee=false
  this.weapon=null
  this.shield=false
  this.barrier=0
  this.barrierUntil=0
  this.shieldReady=0
  this.abilityReady={'Steel sword':0,Bow:0,Staff:0}
  this.armor={Helm:false,Cloak:false,Mail:false,Greaves:false,Boots:false}
  this.stock={Arrows:1000,Air:1000,Fire:1000,Earth:1000,Water:1000}
  this.locations={...pocketFor}
  this.bagOrder=[]
  this.owned=new Set([...weapons,'Shield',...Object.keys(this.armor)])
  this.goods=Object.fromEntries(['Coins',...Object.keys(prices).filter(n=>!(n in pocketFor))].map(n=>[n,0]))
  this.vault=new Map()
  this.enemies=[rival]
  this.ground=new Map()
  this.reset()
 }
 starterKit(){
  this.style='Aggressive'
  this.spell='Root'
  this.bowMode='Rapid fire'
  this.prayer='Melee'
  this.goods.Coins=1000000
  this.food=300
  this.locations.Apple=''
  for(const skill in this.xp)this.xp[skill]=threshold(10)
  this.player.hp=this.maxHP
  this.weapon='Steel sword'
  this.shield=true
  for(const slot in this.armor)this.armor[slot]=true

 }
 // Save only character progress. The world and combat state start fresh.
 progress(){
  const {xp,goods,stock,food,armor,fitted,locations,bagOrder,loot,wins,
   weapon,shield,style,spell,staffMelee,bowMode,prayer}=this
  return JSON.stringify({xp,goods,stock,food,armor,fitted,locations,bagOrder,loot,wins,
   weapon,shield,style,spell,staffMelee,bowMode,prayer,owned:[...this.owned],vault:Object.fromEntries(this.vault)})
 }
 restoreSkills(xp){
  for(const skill in this.xp){
   const value=xp?.[skill]
   if(Number.isFinite(value)&&value>=0)this.xp[skill]=Math.max(threshold(10),Math.min(threshold(99),value))
  }
  this.player.hp=this.maxHP
 }
 restoreProgress(data){
  // Validate before changing the starter kit. Only known item names reach the UI.
  const count=n=>Number.isSafeInteger(n)&&n>=0
  const record=o=>o&&typeof o==='object'&&!Array.isArray(o)
  if(!record(data)||![data.goods,data.stock,data.xp,data.fitted,data.armor,data.locations,data.vault,data.loot].every(record)
   ||!Array.isArray(data.owned)||!Array.isArray(data.bagOrder)||!count(data.food)||!count(data.goods.Coins)
   ||![data.goods,data.stock,data.vault,data.loot].every(o=>Object.values(o).every(count)))return false
  const slots=new Set([...pinned,...Object.keys(this.armor)])
  const known=n=>typeof n==='string'&&(slots.has(n)||Object.hasOwn(this.goods,n)||Object.hasOwn(pocketFor,n))
  for(const field of ['goods','stock']){
   for(const n in this[field])this[field][n]=data[field][n]??0
  }
  this.food=data.food
  this.wins=count(data.wins)?data.wins:0
  this.owned=new Set(data.owned.filter(n=>slots.has(n)))
  this.vault=new Map(Object.entries(data.vault).filter(([n,q])=>known(n)&&q))
  this.loot=Object.fromEntries(Object.entries(data.loot).filter(([n])=>Object.hasOwn(prices,n)))
  this.bagOrder=data.bagOrder.map(n=>known(n)?n:null)
  for(const n in pocketFor)this.locations[n]=data.locations[n]===pocketFor[n]?pocketFor[n]:''
  this.fitted={}
  for(const [slot,n] of Object.entries(data.fitted)){
   if(slots.has(slot)&&typeof n==='string'&&catalog[n]?.slot===slot&&this.goods[n]>0)this.fitted[slot]=n
  }
  for(const n in this.armor)this.armor[n]=data.armor[n]===true&&!!this.count(n)
  this.weapon=weapons.includes(data.weapon)&&this.count(data.weapon)?data.weapon:null
  this.shield=data.shield===true&&!this.twoHands&&!!this.count('Shield')
  if(['Controlled','Aggressive','Accurate','Defensive'].includes(data.style))this.style=data.style
  if(typeof data.bowMode==='string'&&Object.hasOwn(bowModes,data.bowMode))this.bowMode=data.bowMode
  if(typeof data.spell==='string'&&Object.hasOwn(recipes,data.spell))this.spell=data.spell
  this.staffMelee=data.staffMelee===true
  if(['Melee','Magic','Range'].includes(data.prayer))this.prayer=data.prayer
  this.restoreSkills(data.xp)
  return true
 }
 level(skill){return skillLevel(this.xp[skill])}
 get characterLevel(){
  const skills=Object.keys(this.xp)
  return Math.round(skills.reduce((sum,s)=>sum+this.level(s),0)/skills.length)
 }
 get weaponSpec(){return catalog[this.fitted[this.weapon]]}
 get launching(){return this.weaponSpec?.type==='rocket'}
 get twoHands(){return this.weapon==='Bow'||!!this.weaponSpec?.two}
 get armorReduction(){
  return Object.entries(this.fitted).reduce((sum,[slot,n])=>sum+((slot==='Shield'?this.shield:this.armor[slot])?catalog[n].rank:0),0)
 }
 get spellBonus(){return this.tier('Magic')+Math.floor((this.level('Magic')-1)/3)+(catalog[this.fitted.Staff]?.power||0)}
 get spellReach(){return rangedReach+(catalog[this.fitted.Staff]?.reach||0)}
 get bowBonus(){return catalog[this.fitted.Bow]?.reach||0}
 fit(name){
  if(!catalog[name]||!this.count(name))return
  const {slot}=catalog[name]
  this.fitted[slot]=name
  if(this.twoHands)this.shield=false
  if(!(slot==='Shield'?this.shield:this.armor[slot]||this.weapon===slot))this.equip(slot)
  this.notify(name+' equipped. '+catalog[name].detail)
 }
 unfit(slot){
  if(this.opener===slot)this.opener=null
  if(this.weapon===slot){
   this.weapon=null
   if(this.action)this.action=this.mode
  }else if(slot==='Shield')this.shield=false
  else if(Object.hasOwn(this.armor,slot))this.armor[slot]=false
  delete this.fitted[slot]
 }
 compareGear(name){
  const slot=catalog[name]?.slot||name
  if(!pinned.includes(slot)&&!Object.hasOwn(this.armor,slot))return null
  const weapon=weapons.includes(slot)
  const active=weapon?this.weapon===slot:slot==='Shield'?this.shield:this.armor[slot]
  const current=this.fitted[slot]||((weapon||active)?slot:null)
  const rows=[]
  function stat(label,before,after,unit='',lower=false){
   const delta=+(after-before).toFixed(2)
   rows.push({label,before,after,unit,delta,score:Math.sign(lower?-delta:delta)})
  }
  const old=catalog[current],next=catalog[name]
  let note=''
  if(weapon){
   // Preview both choices in the same shortcut without changing combat state.
   const preview=item=>{
    const d=Object.create(this)
    d.fitted={...this.fitted,[slot]:item}
    d.weapon=slot
    if(slot==='Staff'&&!d.spell)d.spell='Bolt'
    return d
   }
   const a=preview(current),b=preview(name)
   stat('Max hit',a.maxHit,b.maxHit)
   if(slot==='Staff')stat('Spell on-hit',old?.onHit||0,next?.onHit||0)
   const ticks=slot==='Bow'?bowModes[this.bowMode].ticks:b.mode==='Magic'?8:6
   stat('Attack interval',(ticks-(old?.speed||0))/5,(ticks-(next?.speed||0))/5,'s',true)
   if(b.mode!=='Melee')stat('Range',a.reach,b.reach,' tiles')
   if(slot==='Steel sword')stat('Shield allowed',Number(!a.twoHands),Number(!b.twoHands))
   note=b.mode==='Magic'?b.spell+' spell':slot==='Bow'?b.bowMode:b.style+' melee'
   if(b.twoHands&&this.shield)note+=' · Removes shield'
  }else{
   stat('Damage reduction',old?.rank||0,next?.rank||0,'%')
   const dodge={Shield:12,Helm:6,Mail:5,Greaves:3,Boots:2}[slot]
   if(dodge)stat('Melee evasion',active||current?dodge:0,dodge,'%')
   if(slot==='Cloak')stat('Bow max hit',active?1:0,1)
   if(slot==='Shield'){
    stat('Barrier HP',current?shieldPower(old):0,shieldPower(next))
    note='Click · 5s barrier · 15s cooldown'+(this.twoHands?' · Puts away your two-handed weapon':'')
   }
  }
  const up=rows.some(r=>r.score>0),down=rows.some(r=>r.score<0)
  // Starter weapons progress through base, Fine, Royal and Dragon.
  const skill={'Steel sword':'Attack',Bow:'Ranged',Staff:'Magic'}[slot]
  const rank=item=>catalog[item]?.rank??(skill&&item===slot?[0,3,5,7][this.tier(skill)]:0)
  const change=rank(name)-rank(current)
  const verdict=current===name&&active?'Equipped':
   change>0?'Upgrade':change<0?'Downgrade':
   up&&down?'Trade-off':up?'Upgrade':down?'Downgrade':'Same stats'
  return {name:name===slot&&!this.fitted[slot]?this.gearName(slot):name,baseline:current?this.gearName(current):'Empty slot',rows,note,verdict}
 }
 get saleLoot(){
  const backpack=new Set(this.itemsIn(''))
  const protectedItems=new Set([...pinned,...Object.keys(pocketFor),...Object.values(this.fitted),'Pie'])
  return Object.entries(this.loot)
   .filter(([name])=>backpack.has(name)&&!protectedItems.has(name)&&!this.locations[name]&&Object.hasOwn(prices,name))
   .map(([name,n])=>[name,Math.min(n,this.count(name))])
   .filter(([,n])=>n>0)
 }
 sellLoot(){
  if(!safe(this.player))return 0
  const before=this.goods.Coins
  for(const [n,q] of this.saleLoot)this.trade('sell',n,q)
  return this.goods.Coins-before
 }
 takeLoot(pile,item,n){
  const update=this.give(item,n)
  if(update)this.notify(update,'upgrade')
  const amount=Math.min(n,pile.reward.get(item)||0)
  if(amount){
   pile.reward.set(item,pile.reward.get(item)-amount)
   if(item in prices&&!(item in pocketFor))this.loot[item]=(this.loot[item]||0)+amount
  }
 }
 scaleEnemy(enemy){
  if(!enemy.spawn)return
  const extra=Math.max(0,this.characterLevel-10)
  const old=enemy.spawn.hp
  enemy.baseHP??=old
  enemy.spawn.hp=enemy.baseHP+Math.floor(extra*1.5)
  if(enemy.hp)enemy.hp+=enemy.spawn.hp-old
  enemy.bonus=Math.floor(extra/4)
 }
 rollGear(enemy){
  const dragon=enemy.role==='dragon'
  if(!dragon&&(!['duelist','mage','bandit','wraith'].includes(enemy.role)||this.random()>=.45))return
  const offset=Math.max(0,this.characterLevel-10)
  const rank=dragon?Math.min(7,6+Math.floor(this.random()*2+offset/10)):
   Math.min(6,1+Math.floor(danger(enemy.spawn||enemy)/2+offset/5+this.random()*2))
  // Reserve one in four dragon drops for swords, keeping the regular pool intact.
  if(dragon&&this.random()<.25){
   const swords=['shortsword','longsword','scimitar','two-handed sword']
   return metals[rank-1]+' '+swords[Math.floor(this.random()*swords.length)]
  }
  const armor=this.random()<.6
  const pool=Object.values(catalog).filter(s=>s.rank===rank&&(s.category==='Armor')===armor)
  return pool[Math.floor(this.random()*pool.length)].name
 }
 get maxHP(){return 18+2*this.level('Hitpoints')}
 tier(skill){return [11,13,16].filter(min=>this.level(skill)>=min).length}
 gearName(item){
  if(this.fitted[item])return this.fitted[item]
  const skill={'Steel sword':'Attack',Bow:'Ranged',Staff:'Magic'}[item]
  if(!skill)return item
  return [item,'Fine '+item,'Royal '+item,'Dragon '+item][this.tier(skill)]
 }
 work(job){
  if(this.locked)return 'Finish melee first.'
  const recipes={
   Grain:[null,0,null,'Grain',0],
   Copper:['Mining',10,null,'Copper',100],Iron:['Mining',11,null,'Iron',130],Silver:['Mining',13,null,'Silver',170],
   Hide:['Skinning',10,'Hide','Leather',110],Oven:['Cooking',10,'Grain','Pie',100],
   Bronze:['Smelting',10,'Copper','Bronze',100],Steel:['Smelting',11,'Iron','Steel',130],Ingot:['Smelting',13,'Silver','Ingot',170]
  }
  if(job==='Forge'){
   job=['Ingot','Steel','Bronze'].find(n=>this.goods[recipes[n][2]]&&this.level('Smelting')>=recipes[n][1])
   if(!job)return 'Bring copper (Smelting 10), iron (11) or silver (13).'
  }
  const [skill,min,input,output,xp]=recipes[job]
  if(skill&&this.level(skill)<min)return skill+' level '+min+' required.'
  if(job==='Oven'&&(!this.food||!this.goods.Grain))return 'Apple pie needs one apple and one grain.'
  if(input&&!this.count(input))return 'You need '+input+'.'
  if(input)this.remove(input,1)
  if(job==='Oven')this.food--
  this.goods[output]++
  if(skill)this.gain([skill],xp)
  return 'Obtained '+(output==='Pie'?'apple pie':output)+' × 1.'
 }
 train(kind,damage){
  const allocation=kind==='Bow'?['Ranged']:kind!=='Melee'?['Magic']:
   ({Accurate:['Attack'],Aggressive:['Strength'],Defensive:['Defence'],Controlled:['Attack','Strength','Defence']})[this.style]
  const amount=damage*3+(['Weaken','Root'].includes(kind)?6:0)
  if(!amount)return
  this.gain(allocation,amount,damage)
 }
 gain(allocation,amount,healthXP=0){
  const levels=[]
  if(healthXP){
   const cap=this.maxHP
   this.xp.Hitpoints=Math.min(threshold(99),this.xp.Hitpoints+healthXP)
   if(this.maxHP>cap){
    this.player.hp+=this.maxHP-cap
    levels.push('Hitpoints '+this.level('Hitpoints'))
   }
  }
  for(const skill of allocation){
   const before=this.level(skill)
   this.xp[skill]=Math.min(threshold(99),this.xp[skill]+amount/allocation.length)
   if(this.level(skill)>before)levels.push(skill+' '+this.level(skill))
  }
  this.onXP?.(allocation,amount,levels)
 }
 moveStack(item){
  if(!Object.hasOwn(pocketFor,item)||!this.count(item))return
  this.locations[item]=this.locations[item]?'':pocketFor[item]
  return this.locations[item]
 }
 itemsIn(view){
  const stacks=Object.keys(pocketFor).filter(n=>this.locations[n]===view&&this.count(n))
  if(view)return stacks
  const armor=Object.keys(this.armor).filter(n=>this.owned.has(n)&&!this.armor[n])
  return [...pinned,...armor,...stacks,...Object.keys(this.goods).filter(n=>this.goods[n]&&n!=='Coins'&&!Object.values(this.fitted).includes(n))]
 }
 backpackSlots(){
  const remaining=new Set(this.itemsIn('').slice(pinned.length))
  const slots=this.bagOrder.map(n=>remaining.delete(n)?n:null)
  for(const item of remaining){
   const hole=slots.indexOf(null)
   if(hole<0)slots.push(item)
   else slots[hole]=item
  }
  while(slots.length&&slots.at(-1)===null)slots.pop()
  this.bagOrder=slots
  const result=[...pinned,...slots]
  while(result.length<16||result.length%4)result.push(null)
  return result
 }
 swapBackpack(item,to,expected){
  const slots=this.backpackSlots()
  const from=slots.indexOf(item)
  if(!item||from<pinned.length||!Number.isInteger(to)||to<pinned.length||to>=slots.length||from===to||slots[to]!==expected)return false
  slots[from]=slots[to]
  slots[to]=item
  this.bagOrder=slots.slice(pinned.length)
  return true
 }
 get name(){return this.rival.name||'Rowan'}
 get inventory(){return [...this.owned,...Object.keys(this.stock),'Apple',...Object.keys(this.goods)].filter(n=>this.count(n))}
 count(item){
  if(Object.hasOwn(this.goods,item))return this.goods[item]
  if(item==='Apple')return this.food
  if(Object.hasOwn(this.stock,item))return this.stock[item]
  return Number(this.owned.has(item)||!!this.fitted[item])
 }
 remove(item,amount){
  if(!Number.isInteger(amount)||amount<1||amount>this.count(item))return
  if(this.fitted[item])return false
  if(catalog[item]&&amount===this.count(item)&&this.fitted[catalog[item].slot]===item)this.unfit(catalog[item].slot)
  if(this.loot[item])this.loot[item]=Math.max(0,this.loot[item]-amount)
  if(item===this.weapon||item==='Shield'&&this.shield||this.armor[item])this.unfit(item)
  if(item==='Apple')this.food-=amount
  else if(Object.hasOwn(this.stock,item))this.stock[item]-=amount
  else if(Object.hasOwn(this.goods,item))this.goods[item]-=amount
  else this.owned.delete(item)
  return true
 }
 give(item,n){
  if(item==='Apple')this.food+=n
  else if(Object.hasOwn(this.stock,item))this.stock[item]+=n
  else if(Object.hasOwn(this.goods,item))this.goods[item]+=n
  else this.owned.add(item)
  // Fill empty armor slots and upgrade in place without interrupting combat.
  const slot=catalog[item]?.slot||item
  if(Object.hasOwn(this.armor,slot)){
   if(!this.armor[slot]||this.compareGear(item).verdict==='Upgrade'){
    const previous=this.armor[slot]?this.gearName(slot):null
    if(catalog[item])this.fitted[slot]=item
    this.armor[slot]=true
    return previous?'Equipped upgrade · '+previous+' → '+item:'Auto-equipped · '+item
   }
  }else if(catalog[item]&&pinned.includes(slot)&&(!this.count(slot)||this.compareGear(item).verdict==='Upgrade')){
   const previous=this.count(slot)?this.gearName(slot):null
   this.fitted[slot]=item
   if(this.twoHands)this.shield=false
   else if(slot==='Shield')this.shield=true
   const equipped=slot==='Shield'?this.shield:this.weapon===slot
   if(!equipped)return 'Shortcut upgraded · '+item
   return previous?'Equipped upgrade · '+previous+' → '+item:'Auto-equipped · '+item
  }
 }
 trade(action,item,n=1){
  if(!safe(this.player)||!Number.isInteger(n)||n<1)return false
  const stored=this.vault.get(item)||0
  if(action==='buy'){
   if(!Object.hasOwn(buyPrices,item)||this.goods.Coins<buyPrices[item]*n)return false
   this.goods.Coins-=buyPrices[item]*n
   this.give(item,n)
  }else if(action==='withdraw'){
   if(n>stored)return false
   if(stored===n)this.vault.delete(item)
   else this.vault.set(item,stored-n)
   this.give(item,n)
  }else if(action==='sell'&&Object.hasOwn(prices,item)&&this.remove(item,n)){
   this.goods.Coins+=prices[item]*n
  }else if(action==='store'&&this.remove(item,n)){
   this.vault.set(item,stored+n)
  }else return false
  return true
 }
 drop(item,amount=1){
  if(!this.remove(item,amount))return
  const pile=this.place(this.player,item,amount)
  pile.dropped.set(item,(pile.dropped.get(item)||0)+amount)
  return pile
 }
 place({x,z},item,amount,reward=false){
  const id=key(x,z)
  const pile=this.ground.get(id)||{kind:'loot',x,z,items:new Map(),dropped:new Map(),reward:new Map()}
  if(reward)pile.reward.set(item,(pile.reward.get(item)||0)+amount)
  pile.items.set(item,(pile.items.get(item)||0)+amount)
  this.ground.set(id,pile)
  return pile
 }
 // Sort a copy so preview priority never changes pickup or auto-equip order.
 previewLoot(pile){
  return Array.from(pile.items,([name,count])=>{
   const gear=catalog[name]||pinned.includes(name)||Object.hasOwn(this.armor,name)
   const upgrade=!!gear&&this.compareGear(name)?.verdict==='Upgrade'
   const priority=upgrade?4:gear?3:name==='Coins'?2:Object.hasOwn(pocketFor,name)||name==='Pie'?1:0
   const value=(prices[name]??1)*count
   return {name,count,upgrade,priority,value}
  }).sort((a,b)=>b.priority-a.priority||b.value-a.value)
 }
 collectNearby(){
  const picked=new Map(),changed=[]
  for(const [id,pile] of this.ground){
   if(rangeDistance(this.player,pile)>2){
    pile.dropped.clear()
    continue
   }
   let updated=false
   for(const [item,total] of pile.items){
    const held=pile.dropped.get(item)||0
    const amount=total-held
    if(!amount)continue
    this.takeLoot(pile,item,amount)
    picked.set(item,(picked.get(item)||0)+amount)
    if(held)pile.items.set(item,held)
    else pile.items.delete(item)
    updated=true
   }
   if(!pile.items.size)this.ground.delete(id)
   if(updated)changed.push(pile)
  }
  return {items:picked,changed}
 }
 collect(pile){
  const id=key(pile.x,pile.z)
  if(this.ground.get(id)!==pile||distance(this.player,pile)>1)return false
  for(const [item,n] of pile.items)this.takeLoot(pile,item,n)
  this.ground.delete(id)
  return true
 }
 activateSlot(slot,occupied=new Set()){
  if(!weapons.includes(slot)||!this.count(slot))return false
  this.equip(slot)
  this.opener=null
  if(!this.locked&&!this.action){
   if(this.clock>=this.abilityReady[slot])this.opener=slot
   return false
  }
  const p=this.player,b=this.rival
  if(!p.pk||!b.hp||this.respawn||safe(b))return false
  const charge=slot==='Steel sword'
  const remaining=this.abilityReady[slot]-this.clock
  if(remaining>0){
   if(charge)this.notify('Charge ready in '+Math.ceil(remaining/5)+'s.')
   return false
  }
  if(!charge&&!this.eligible())return false
  if(this.mode==='Melee'){
   if(charge){
    if(rangeDistance(p,b)>chargeRange){
     this.notify('Charge out of range · '+chargeRange+' tiles maximum.')
     return false
    }
    // Use the normal chase route, including bridges and valid exits from town.
    const steps=this.locked?[]:this.approach(occupied)
    const end=steps.at(-1)||p
    if(!canFight({...p,...end},b)){
     this.notify('No clear route to charge.')
     return false
    }
    const duration=Math.round(280+85*Math.sqrt(steps.length))
    this.onCharge?.(steps,duration,b)
    Object.assign(p,end)
    // Keep the next regular swing from replacing the charge animation.
    this.delay=Math.max(this.delay,this.clock+Math.ceil(duration/200)+1)
   }
   if(!canFight(p,b))return false
   const power=this.maxHit,bonus=Math.ceil(power/2)
   this.alert=true
   this.strike(p,'Melee',bonus+1+Math.floor(this.random()*power),power+bonus,abilities[slot])
  }else{
   if(rangeDistance(p,b)>this.reach)return false
   if(this.mode==='Bow'){
    if(!this.launching&&this.stock.Arrows<2){
     this.notify('Double Tap needs two arrows.')
     return false
    }
    this.rangedTurn(true)
   }else{
    if(!this.spell||!this.cast(this.spell,true))return false
   }
  }
  this.abilityReady[slot]=this.clock+75
  return true
 }
 equip(item){
  if(catalog[item])return this.fit(item)
  if(!this.owned.has(item)&&!this.fitted[item])return
  const old=this.weapon
  if(weapons.includes(item)||item==='Shield'&&this.twoHands)this.opener=null
  if(Object.hasOwn(this.armor,item)){
   this.armor[item]=!this.armor[item]
   return this.notify(item+(this.armor[item]?' equipped.':' removed.'))
  }
  if(item==='Shield'){
   if(this.twoHands){
    this.weapon=null
    if(this.action)this.action=this.mode
   }
   const alreadyEquipped=this.shield
   this.shield=true
   if(this.clock<this.shieldReady){
    if(!alreadyEquipped)this.notify('Shield equipped · Barrier ready in '+Math.ceil((this.shieldReady-this.clock)/5)+'s.')
    return
   }
   this.barrier=shieldPower(catalog[this.fitted.Shield])
   this.barrierUntil=this.clock+25
   this.shieldReady=this.clock+75
   return this.notify('Shield raised · Barrier active for 5s.')
  }else if(weapons.includes(item)){
   if(this.weapon===item)return
   this.weapon=item
   if(this.twoHands)this.shield=false
  }else return
  if(old!==this.weapon&&this.weapon==='Staff'){
   const available=name=>this.cost(name).every(([r,n])=>this.stock[r]>=n)
   if(!this.spell||!available(this.spell))this.spell=Object.keys(recipes).find(available)||null
  }
  // Locked exchanges read the equipped weapon on each turn. Keep pursuit in sync too.
  if(old!==this.weapon&&this.action)this.action=this.mode
  if(this.weapon==='Staff'&&!this.spell)return this.notify('Staff equipped. Gather runes or choose staff melee.')
  this.notify(this.launching?this.weaponSpec.name+' equipped · Unlimited rockets':this.weapon==='Bow'?'Bow equipped. Arrows load automatically.':
   (this.weapon||'Unarmed')+(this.shield?' + Shield':''))
 }
 selectSpell(name){
  if(!Object.hasOwn(recipes,name))return
  this.spell=name
  this.setStaff(false)
  this.notify(name+' selected.')
 }
 setStaff(melee){
  this.staffMelee=melee
  if(this.weapon==='Staff'&&this.action)this.action=this.mode
 }
 get reach(){
  return this.mode==='Bow'?bowModes[this.bowMode].reach+this.bowBonus:this.mode==='Magic'?this.spellReach:1
 }
 get mode(){
  return this.weapon==='Bow'?'Bow':this.weapon==='Staff'&&!this.staffMelee?'Magic':'Melee'
 }
 spellRange(kind){
  const bounds={Bolt:[2,4],Frost:[1,2],Ember:[4,6],Drain:[2,3]}[kind]
  const passive=this.weaponSpec?.onHit||0
  if(kind==='Root'||kind==='Weaken')return [passive,passive]
  return bounds?bounds.map(value=>value+this.spellBonus+passive):[0,0]
 }
 get meleeStyle(){
  return {Controlled:[.8,5],Aggressive:[.7,7],Accurate:[.96,5],Defensive:[.76,4]}[this.style]
 }
 get maxHit(){
  if(this.mode==='Magic')return this.spellRange(this.spell)[1]
  const power=this.weaponSpec?.power||0
  if(this.mode==='Bow')return (this.armor.Cloak?5:4)+this.tier('Ranged')*2+Math.floor((this.level('Ranged')-1)/3)+power
  const bonus=this.weapon==='Steel sword'?1+this.tier('Attack'):this.weapon==='Staff'?-1:-2
  return this.meleeStyle[1]+bonus+Math.floor((this.level('Strength')-1)/3)+power
 }
 target(enemy){
  if(!enemy.hp||this.locked||!this.enemies.includes(enemy))return false
  this.scaleEnemy(enemy)
  if(this.rival!==enemy){
   this.rival=enemy
   Object.assign(this,{alert:false,action:null,escape:0,fled:false,root:0,weak:0,stun:0,respawn:0})
  }
  return true
 }
 get attackBlock(){
  if(!this.player.pk)return 'Enable PvP in Alderford first.'
  if(this.respawn)return 'Wait for '+this.name+' to return.'
  if(this.locked)return 'Already fighting '+this.name+'.'
  if(this.mode==='Magic'&&!this.spell)return 'Choose a spell in the Spells tab first.'
  if(this.mode==='Bow'&&!this.launching&&!this.stock.Arrows)return 'Out of arrows.'
  if(this.mode==='Magic'&&this.cost(this.spell).some(([n,q])=>this.stock[n]<q))return 'Not enough runes.'
  return ''
 }
 get attackPreview(){
  if(this.attackBlock)return this.name+' · '+this.attackBlock
  const gear=this.mode==='Magic'?this.spell:this.gearName(this.weapon)||'Unarmed'
  return 'Attack '+this.name+' · '+gear
 }
 attack(occupied){
  if(this.attackBlock)return this.notify(this.attackBlock)
  this.action=this.mode
  this.tryOpener(occupied)
  return true
 }
 tryOpener(occupied){
  if(!this.opener||!this.action||this.locked)return
  if(this.opener!==this.weapon){this.opener=null;return}
  // The first attack may need to walk into range before it can fire.
  const charge=this.weapon==='Steel sword'
  if(rangeDistance(this.player,this.rival)>(charge?chargeRange:this.reach))return
  if(!charge&&!this.eligible())return
  this.activateSlot(this.opener,occupied??new Set(this.enemies.filter(e=>e.hp).map(e=>key(e.x,e.z))))
 }
 rangedTurn(double=false){
  if(this.mode==='Magic'){
   if(this.spell&&this.clock>=this.cooldown)this.cast(this.spell)
   return
  }
  if(!double&&this.clock<this.nextShot)return
  if(!this.launching&&!this.stock.Arrows){
   this.action=null
   return this.notify('Out of arrows.')
  }
  this.alert=true
  const mode=bowModes[this.bowMode]
  this.nextShot=this.clock+mode.ticks-(this.weaponSpec?.speed||0)
  const maximum=this.maxHit
  for(let shot=0;shot<(double?2:1)&&this.rival.hp;shot++){
   if(!this.launching)this.stock.Arrows--
   const hit=mode.accuracy===1||this.random()<mode.accuracy+.01*(this.level('Ranged')-1)
   this.strike(this.player,'Bow',hit?1+Math.floor(this.random()*maximum):0,maximum,shot?'Double Tap':'')
  }
 }
 cost(kind){
  return Object.entries(recipes[kind]).filter(([name])=>name!=='Air'||this.weapon!=='Staff')
 }
 reset(){
  Object.assign(this,{opener:null,locked:false,rounds:0,action:null,alert:false,root:0,weak:0,
   nextShot:0,cooldown:0,delay:0,escape:0,stun:0,fled:false,respawn:0})
 }
 leave(){
  if(!this.locked)return true
  if(this.rounds<3){
   const left=3-this.rounds
   this.notify('You can’t run away yet · '+left+' melee round'+(left===1?'':'s')+' remaining.','warning')
   return false
  }
  this.locked=false
  this.stun=this.clock+10
  this.action=null
  this.notify('You broke away. '+this.name+' is stunned for 2 seconds.')
  return true
 }
 eat(item="Apple"){
  if(this.locked)return this.notify('Step away from melee before eating.')
  if(item==='Pie'){
   if(!this.goods.Pie||this.player.hp>=this.maxHP)return this.notify('Cannot eat pie now.')
   this.goods.Pie--
   this.player.hp=Math.min(this.maxHP,this.player.hp+16)
   return this.notify('You eat an apple pie.')
  }
  if(!this.food||this.player.hp>=this.maxHP)return this.notify(this.food?'Already at full health.':'Find an apple tree.')
  this.food--
  this.player.hp=Math.min(this.maxHP,this.player.hp+6)
  this.notify('You eat an apple.')
 }
 canTargetFrom(point){
  const enemy=this.rival
  // A long shot can leave the sanctuary across the river, never enter it.
  if(this.mode==='Bow'&&this.bowMode==='Long range'&&!safe(enemy)&&
     ((point.x<0&&enemy.x>=0)||(point.x>=0&&enemy.x<0)))return true
  return sharedFrontier(point,enemy)
 }
 approach(occupied=new Set()){
  const metric=this.reach===1?distance:rangeDistance
  return route(this.player,this.rival,this.reach,(point,target)=>
   this.canTargetFrom(point)?metric(point,target):Infinity,occupied)||[]
 }
 eligible(){
  return this.player.pk&&this.canTargetFrom(this.player)&&this.rival.hp>0&&!this.respawn
 }
 cast(kind,empowered=false){
  if(!this.eligible()||!sharedFrontier(this.player,this.rival)||rangeDistance(this.player,this.rival)>this.spellReach)return this.notify('Enable PvP and approach your opponent within '+this.spellReach+' tiles.')
  if(!empowered&&this.clock<this.cooldown)return this.notify('Spell recovering.')
  const cost=this.cost(kind)
  if(cost.some(([name,n])=>this.stock[name]<n)){
   if(!empowered)this.action=null
   this.notify('Not enough runes for '+kind+'.')
   return false
  }
  for(const [name,n] of cost)this.stock[name]-=n
  this.cooldown=this.clock+8-(catalog[this.fitted.Staff]?.speed||0)
  this.alert=true
  if(kind==='Root')this.root=this.clock+(empowered?21:11)
  if(kind==='Weaken')this.weak=this.clock+(empowered?61:31)
  if(kind==='Frost')this.root=this.clock+(empowered?11:6)
  const [minimum,maximum]=this.spellRange(kind)
  const damage=minimum===maximum?minimum:minimum+Math.floor(this.random()*(maximum-minimum+1))
  if(kind==='Drain')this.player.hp=Math.min(this.maxHP,this.player.hp+Math.min(empowered?4:2,this.rival.hp))
  const boost=n=>empowered&&maximum>minimum?Math.ceil(n*1.5):n
  this.strike(this.player,kind,boost(damage),maximum>minimum?boost(maximum):0,empowered?'Empower':'')
  return true
 }
 strike(from,kind,damage,maximum=0,special=''){
  let absorbed=0
  if(from!==this.player){
   const type=kind==='Melee'?'Melee':kind==='Bow'?'Range':'Magic'
   damage=Math.round(damage*(1-this.armorReduction/100))
   if(this.prayer===type)damage=Math.floor(damage/4)
   absorbed=Math.min(this.barrier,damage)
   this.barrier-=absorbed
   damage-=absorbed
  }
  const to=from===this.player?this.rival:this.player
  if(from===this.player)this.train(kind,Math.min(to.hp,damage))
  this.animate(from,to,kind,damage,from===this.player&&damage>0&&damage===maximum,absorbed,special)
  to.hp=Math.max(0,to.hp-damage)
  const bonusText=damage?' · '+damage+' magic damage':''
  if(absorbed)this.notify('Barrier absorbed '+absorbed+' · '+damage+' damage taken.')
  else if(kind==='Root'||kind==='Weaken'&&from===this.player){
   const duration=kind==='Root'?2:6
   this.notify(this.name+(kind==='Root'?' rooted':' weakened')+' for '+duration*(special?2:1)+' seconds'+bonusText)
  }else this.notify((special?special+' · ':'')+
   (from===this.player?'You hit for ':this.name+' hits for ')+damage+'.')
  if(to.hp)return
  this.reset()
  if(to===this.rival){
   this.wins++;this.respawn=this.clock+30
   to.returns=this.respawn
   const drops={...rewards[to.role||'duelist']}
   const gear=this.rollGear(to)
   if(gear)drops[gear]=1
   for(const [item,n] of Object.entries(drops))this.place(to,item,n,true)
   this.notify(this.name+' defeated. Click the loot to collect it.')
  }else{
   this.food=Math.floor(this.food/2)
   Object.assign(this.player,{x:-5,z:0,hp:this.maxHP})
   Object.assign(this.rival,this.rival.spawn||{x:5,z:0,hp:20})
   this.notify('Defeated. You lost half your apples, rounded up.')
  }
 }
 exchange(){
  if(this.clock<this.delay)return
  const playerTurn=this.playerTurn
  this.delay=this.clock+3-(playerTurn&&this.mode==='Melee'?this.weaponSpec?.speed||0:0)
  this.playerTurn=!playerTurn
  this.rounds=Math.floor(++this.swings/2)
  if(playerTurn&&this.mode!=='Melee')return this.rangedTurn()
  const [chance,max]=playerTurn?
   this.meleeStyle:
   [this.style==='Defensive'?.45:.8,this.weak>this.clock?2:this.rival.role==='dragon'?12:this.rival.role==='chicken'?1:(this.rival.role==='hog'?3:5)+(this.rival.spawn?danger(this.rival.spawn):0)]
  const accuracy=playerTurn?chance+.015*(this.level('Attack')-1):chance-Math.min(.2,.012*(this.level('Defence')-1))-(this.shield?.12:0)-(this.armor.Helm?.06:0)-(this.armor.Mail?.05:0)-(this.armor.Greaves?.03:0)-(this.armor.Boots?.02:0)
  const power=playerTurn?this.maxHit:max+(this.rival.bonus||0)
  const damage=this.random()<accuracy?1+Math.floor(this.random()*power):0
  this.strike(playerTurn?this.player:this.rival,'Melee',damage,power)
 }
 tick(){
  const p=this.player,b=this.rival,t=++this.clock
  if(t>=this.barrierUntil)this.barrier=0
  for(const enemy of this.enemies){
   if(!enemy.returns||enemy.returns>t)continue
   this.scaleEnemy(enemy)
   Object.assign(enemy,enemy.spawn||{x:5,z:0,hp:20})
   if(!distance(p,enemy))enemy.x++
   enemy.returns=0
   if(enemy===b)this.respawn=0
  }
  this.tryOpener()
  if(!this.eligible()){this.alert=false;return}
  if(this.locked){
   if((!b.role||b.role==='duelist')&&this.rounds>=3&&!this.fled&&b.hp<=8&&t>=this.root&&t>=this.delay){
    this.locked=false;this.fled=true;this.action=null;this.escape=t+15
    this.notify(this.name+' fled! Click to pursue.')
   }else{
    // Keep the lock on its own round clock while ranged attacks reload.
    if(this.mode==='Bow'&&this.nextShot&&t>=this.nextShot)this.rangedTurn()
    if(this.mode==='Magic'&&this.cooldown&&t>=this.cooldown)this.rangedTurn()
    if(this.locked)this.exchange()
    return
   }
  }
  if(t<this.escape){
   if(t>=this.root&&t%2===0){
    const home=island(b)
    const step=route(b,{x:home.x+(b.x>=p.x?8:-8),z:0})?.[0]
    if(step&&distance(step,p))Object.assign(b,step)
   }
  }else if(this.escape){
   this.escape=0;b.hp=Math.min(b.spawn?.hp||20,b.hp+5)
   this.notify(this.name+' ate an apple.')
  }
  if(this.action===this.mode&&this.mode!=='Melee'&&rangeDistance(p,b)<=this.reach&&t>=this.delay){
   this.rangedTurn()
   if(this.respawn)return
  }
  if(!this.alert&&this.action!=='Melee')return
  if(t<this.stun)return
  if(!safe(p)&&(b.role==='mage'||b.role==='wraith'||b.role==='dragon'||b.name==='Pike')&&this.alert&&rangeDistance(p,b)<=8&&distance(p,b)>1){
   if(t>=(b.nextCast||0)){
    b.nextCast=t+10
    this.strike(b,b.name==='Pike'?'Bow':b.role==='dragon'?'Ember':b.role==='mage'?'Frost':'Weaken',this.weak>t?1:(b.role==='dragon'?6:b.name==='Pike'?4:2)+(b.bonus||0))
   }
   return
  }
  if(!this.escape&&this.alert&&t>=this.root&&distance(p,b)>1){
   const others=new Set(this.enemies.filter(e=>e!==b&&e.hp).map(e=>key(e.x,e.z)))
   const step=route(b,p,1,distance,others)?.[0]
   if(step&&!safe(step))Object.assign(b,step)
  }
  if(canFight(p,b)&&(this.action==='Melee'||(!this.escape&&this.alert))){
   this.playerTurn=this.action==='Melee'
   this.locked=this.alert=true;this.action=null;this.escape=0;this.rounds=0;this.swings=0
   this.exchange()
  }
 }
}

export function orbit(view,keys,dt){
 const right=keys.has('ArrowRight')||keys.has('KeyD')
 const left=keys.has('ArrowLeft')||keys.has('KeyA')
 view.yaw+=(Number(right)-Number(left))*dt*.0018
 const tilt=Number(keys.has('ArrowUp')||keys.has('KeyW'))-Number(keys.has('ArrowDown')||keys.has('KeyS'))
 view.pitch=Math.max(.45,Math.min(1.38,view.pitch+tilt*dt*.0012))
}

export function blockHouse(x,z){
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
  if(Math.abs(i)===2||Math.abs(j)===2)blocked.add(key(x+i,z+j))
 }
}
