import assert from 'node:assert/strict'
import {blocked,route,canFight,open} from './world.js'
const p={x:-6,z:7,pk:true},r={x:6,z:7,hp:10}
blocked.add('-4,7')
const path=route(p,r,1)
assert(path.every(({x,z})=>open(x,z)))
assert(path.some(({x})=>x===0))
assert(!canFight(p,r))
assert(canFight({...p,...path.at(-1)},r))
assert(!canFight({x:5,z:7,pk:false},r))
assert(!canFight({x:-1,z:0,pk:true},{x:0,z:0,hp:1}))
assert.equal(route(p,{x:0,z:7}),null)

import {Duel,catalog,prices} from './world.js'
function setup(rng=()=>.99){
 const player={x:4,z:0,hp:15,pk:true},bot={x:5,z:0,hp:20}
 const d=new Duel(player,bot,()=>{},()=>{},rng)
 return d
}
for(const first of ['Melee',null]){
 const d=setup()
 d.action=first;d.alert=true
 for(let i=0;i<15;i++){
  d.tick()
  assert(d.locked)
  assert(!d.leave())
  d.eat()
  assert.equal(d.food,3)
 }
 d.tick()
 assert.equal(d.rounds,3)
 assert(d.leave())
 d.eat()
 assert.equal(d.player.hp,20)
 for(let i=0;i<9;i++)d.tick()
 assert(!d.locked)
 d.tick()
 assert(d.locked)
 assert.equal(d.rounds,0)
}
const bow=setup()
bow.equip('Bow')
bow.action='Bow';bow.rival.x=10
bow.tick()
assert(!bow.locked&&bow.rival.hp<20)
bow.cast('Root')
const x=bow.rival.x
for(let i=0;i<10;i++)bow.tick()
assert.equal(bow.rival.x,x)
for(let i=0;i<6;i++)bow.tick()
assert(bow.locked)
bow.cast('Bolt')
assert(bow.rival.hp<10)
const death=setup(()=>0)
death.action='Melee'
death.player.hp=1
for(let i=0;i<4;i++)death.tick()
assert.equal(death.player.x,-5)
assert.equal(death.food,1)
const flee=setup()
flee.action='Melee'
flee.rival.hp=8
for(let i=0;i<19;i++)flee.tick()
assert(flee.escape&&!flee.locked)

const inventory=setup()
assert(!inventory.owned.has('Iron sword'))
inventory.equip('Shield')
assert(inventory.shield)
inventory.equip('Steel sword')
assert(inventory.shield)
assert.equal(inventory.weapon,'Steel sword')
inventory.equip('Bow')
assert(!inventory.shield)
inventory.equip('Shield')
assert.equal(inventory.weapon,null)
assert(inventory.shield)
inventory.equip('Staff')
inventory.stock.Air=0
inventory.cast('Bolt')
assert.equal(inventory.stock.Fire,999)
inventory.cast('Bolt')
assert.equal(inventory.stock.Fire,999)
inventory.unfit('Staff')
inventory.clock=16
inventory.cast('Root')
assert.equal(inventory.stock.Earth,1000)
inventory.stock.Air=1
inventory.cast('Root')
assert.equal(inventory.stock.Earth,998)
assert.equal(inventory.stock.Air,0)
inventory.tick()
assert(inventory.locked)
inventory.equip('Bow')
assert.equal(inventory.weapon,'Bow')
const shots=setup()
shots.equip('Bow')
shots.rival.x=10
shots.action='Bow'
shots.stock.Arrows=1
shots.tick()
assert.equal(shots.stock.Arrows,0)
const hp=shots.rival.hp
shots.rival.x=10
shots.root=30
for(let i=0;i<7;i++)shots.tick()
assert.equal(shots.stock.Arrows,0)
assert.equal(shots.rival.hp,hp)

const archer=setup(()=>0)
archer.equip('Bow')
const attacks=[]
archer.animate=(from,to,kind)=>{if(from===archer.player)attacks.push(kind)}
archer.alert=true
for(let i=0;i<15;i++){archer.tick();assert(!archer.leave())}
archer.tick()
assert.deepEqual(attacks,['Bow','Bow','Bow'])
assert.equal(archer.stock.Arrows,997)
assert(archer.leave())
assert.equal(archer.weapon,'Bow')

const caster=setup(()=>0)
caster.equip('Staff')
caster.rival.x=10
assert.equal(caster.spell,'Bolt')
assert.equal(caster.stock.Fire,1000)
assert(caster.attack())
caster.tick()
assert.equal(caster.stock.Fire,999)
assert.equal(caster.rival.hp,18)
caster.selectSpell('Weaken')
for(let i=0;i<23;i++)caster.tick()
assert(caster.locked)
assert(caster.weak>caster.clock)
assert.equal(caster.stock.Water,996)
assert.equal(caster.stock.Air,1000)
assert.equal(caster.spell,'Weaken')

const swap=setup(()=>0)
const turns=[]
swap.animate=(from,to,kind)=>{if(from===swap.player)turns.push(kind)}
swap.equip('Bow')
swap.alert=true
for(let i=0;i<4;i++)swap.tick()
assert.equal(swap.rounds,1)
const due=swap.delay
swap.equip('Steel sword')
swap.equip('Shield')
assert.equal(swap.delay,due)
assert.equal(swap.rounds,1)
assert(!swap.leave())
for(let i=0;i<6;i++)swap.tick()
swap.selectSpell('Bolt')
swap.equip('Staff')
assert(!swap.leave())
for(let i=0;i<6;i++)swap.tick()
assert.deepEqual(turns,['Bow','Melee','Bolt'])
assert.equal(swap.stock.Arrows,999)
assert.equal(swap.stock.Fire,999)
assert(swap.leave())

for(const item of ['Bow','Staff']){
 const long=setup(()=>0)
 long.rival.x=long.player.x+(item==='Bow'?22:24)+1
 long.selectSpell('Bolt')
 long.equip(item)
 assert(long.attack())
 long.tick()
 assert.equal(long.rival.hp,20)
 long.player.x++
 long.tick()
 assert(long.rival.hp<20)
 long.equip('Steel sword')
 assert.equal(long.action,'Melee')
}

for(const [name,damage] of [['Frost',1],['Ember',4],['Drain',2]]){
 const mage=setup(()=>0)
 mage.equip('Staff')
 mage.selectSpell(name)
 mage.rival.x=13
 mage.rival.z=12
 assert(mage.attack())
 mage.tick()
 assert.equal(mage.rival.hp,20-damage)
 assert.equal(mage.player.hp,name==='Drain'?17:15)
 if(name==='Frost')assert(mage.root>mage.clock)
}
const scout=setup()
scout.equip('Cloak')
scout.equip('Helm')
scout.equip('Bow')
scout.attack()
scout.tick()
assert.equal(scout.rival.hp,15)
assert(scout.armor.Helm)
scout.equip('Helm')
assert(!scout.armor.Helm)

import {orbit} from './world.js'
const cameraView={yaw:0,pitch:.68}
orbit(cameraView,new Set(['ArrowRight','ArrowUp']),100)
const wasdView={yaw:0,pitch:.68}
orbit(wasdView,new Set(['KeyD','KeyW']),100)
assert.deepEqual(wasdView,cameraView)
orbit(wasdView,new Set(['KeyA','KeyS']),100)
orbit(wasdView,new Set(['KeyQ']),100)
assert.deepEqual(wasdView,{yaw:0,pitch:.68})
assert(cameraView.yaw>0&&cameraView.pitch>.68)
orbit(cameraView,new Set(['ArrowLeft','ArrowDown']),100)
assert.equal(cameraView.yaw,0)
assert.equal(cameraView.pitch,.68)
orbit(cameraView,new Set(['ArrowUp']),5000)
assert.equal(cameraView.pitch,1.38)
orbit(cameraView,new Set(['ArrowDown']),5000)
assert.equal(cameraView.pitch,.45)
const previewDuel=setup()
previewDuel.equip('Bow')
assert.equal(previewDuel.attackPreview,'Attack Rowan · Bow')
previewDuel.stock.Arrows=0
assert.match(previewDuel.attackPreview,/Out of arrows/)
assert(!previewDuel.attack())
previewDuel.equip('Staff')
previewDuel.selectSpell('Frost')
assert.equal(previewDuel.attackPreview,'Attack Rowan · Frost')
previewDuel.stock.Water=0
assert.match(previewDuel.attackPreview,/Not enough runes/)
assert(!previewDuel.attack())

import {blockHouse,key} from './world.js'
for(const [x,z] of [[-9,-4],[-16,-4],[-18,5]]){
 blockHouse(x,z)
 const door={x,z:z+2},outside={x:-5,z:0},inside={x,z}
 assert(route(outside,door,1))
 assert.equal(route(outside,inside),null)
 blocked.delete(key(door.x,door.z))
 assert(route(outside,inside).some(p=>distanceToDoor(p)))
 function distanceToDoor(p){return p.x===door.x&&p.z===door.z}
 assert(route(inside,outside))
 blocked.add(key(door.x,door.z))
}
const autoSwap=setup(()=>0)
autoSwap.attack()
autoSwap.tick()
autoSwap.equip('Bow')
const before=autoSwap.rival.hp
for(let i=0;i<6;i++)autoSwap.tick()
assert(autoSwap.rival.hp<before)
assert.equal(autoSwap.stock.Arrows,999)
assert(autoSwap.locked)
const chase=setup(()=>0)
chase.rival.x=12
chase.attack()
chase.equip('Bow')
assert.equal(chase.action,'Bow')
chase.tick()
assert.equal(chase.stock.Arrows,999)
chase.equip('Staff')
chase.tick()
assert.equal(chase.stock.Fire,999)
chase.action=null
chase.equip('Steel sword')
assert.equal(chase.action,null)
for(const [name,ticks,reach] of [['Accurate',6,22],['Rapid fire',4,22],['Long range',9,40]]){
 const d=setup(()=>0)
 d.equip('Bow')
 d.bowMode=name
 d.rival.x=d.player.x+reach
 d.attack()
 d.tick()
 assert.equal(d.stock.Arrows,999)
 for(let i=1;i<ticks;i++)d.tick()
 assert.equal(d.stock.Arrows,999)
 d.tick()
 assert.equal(d.stock.Arrows,998)
}
const staff=setup(()=>0)
staff.equip('Staff')
staff.selectSpell('Bolt')
staff.setStaff(true)
assert.equal(staff.mode,'Melee')
staff.attack()
staff.tick()
assert.equal(staff.stock.Fire,1000)
staff.selectSpell('Frost')
assert.equal(staff.mode,'Magic')
for(let i=0;i<6;i++)staff.tick()
assert.equal(staff.stock.Water,998)
staff.selectSpell('Ember')
for(let i=0;i<8;i++)staff.tick()
assert.equal(staff.stock.Fire,997)

assert.deepEqual(setup().stock,{Arrows:1000,Air:1000,Fire:1000,Earth:1000,Water:1000})

import {clips,motion,swordGrip} from './motion.js'
import {recipes,bowModes} from './world.js'
const expectedClips=['Controlled','Aggressive','Accurate','Defensive'].map(name=>'Melee:'+name)
expectedClips.push('Fist:Jab','Fist:Hook','Fist:Uppercut',...Object.keys(bowModes).map(name=>'Bow:'+name),...Object.keys(recipes))
const signatures=new Set()
for(const clip of expectedClips){
 const [duration,release]=clips[clip]
 assert(release>0&&release<duration)
 const samples=[]
 for(let frame=0;frame<=60;frame++){
  const pose=Object.values(motion(clip,duration*frame/60))
  assert(pose.every(Number.isFinite),clip)
  if(frame===0||frame===60)assert(pose.every(n=>Math.abs(n)<1e-8),clip+' must return to idle')
  samples.push(pose.map(n=>n.toFixed(2)))
 }
 signatures.add(JSON.stringify(samples))
}
assert.equal(signatures.size,expectedClips.length)

const loot=setup()
loot.equip('Steel sword')
const pile=loot.drop('Steel sword')
assert.equal(loot.weapon,null)
loot.equip('Steel sword')
assert.equal(loot.weapon,null)
assert(!loot.drop('Steel sword'))
loot.equip('Helm')
assert.equal(loot.drop('Helm'),pile)
assert(!loot.armor.Helm)
assert.equal(loot.drop('Fire',1000),pile)
loot.equip('Staff')
assert.equal(loot.spell,'Root')
assert(!loot.drop('Fire'))
assert(!loot.drop('Water',-1))
loot.drop('Apple')
loot.drop('Apple')
loot.drop('Arrows',1000)
assert.equal(loot.food,1)
assert.equal(loot.stock.Arrows,0)
loot.player.x+=4
assert(!loot.collect(pile))
loot.player.x-=3
assert(loot.collect(pile))
assert(!loot.collect(pile))
assert.equal(loot.stock.Arrows,1000)
assert.equal(loot.stock.Fire,1000)
assert.equal(loot.food,3)
assert.equal(loot.ground.size,0)
loot.equip('Steel sword')
assert.equal(loot.weapon,'Steel sword')
loot.equip('Staff')
assert.equal(loot.spell,'Root')
const empty=setup()
for(const rune of ['Water','Earth','Fire'])empty.drop(rune,1000)
empty.equip('Staff')
assert.equal(empty.spell,null)
assert(!empty.attack())

import {pinned,pocketFor} from './world.js'
const bag=setup()
assert.deepEqual(bag.itemsIn('').slice(0,4),['Steel sword','Shield','Bow','Staff'])
for(const [n,pocket] of Object.entries(pocketFor)){
 const count=bag.count(n)
 assert(bag.itemsIn(pocket).includes(n))
 bag.moveStack(n)
 assert(!bag.itemsIn(pocket).includes(n))
 assert(bag.itemsIn('').includes(n))
 assert.equal(bag.count(n),count)
}
assert.equal(bag.itemsIn('').length,15)
for(const n of Object.keys(pocketFor))assert.equal(bag.moveStack(n),pocketFor[n])
bag.eat()
assert.equal(bag.food,2)
bag.equip('Steel sword')
bag.equip('Shield')
assert(bag.shield)
assert.deepEqual(bag.itemsIn('').slice(0,4),pinned)
bag.equip('Bow')
assert(!bag.shield)
bag.equip('Bow')
assert.equal(bag.weapon,'Bow')
for(const item of ['Steel sword','Staff']){
 bag.equip(item)
 assert.equal(bag.weapon,item)
 bag.equip(item)
 assert.equal(bag.weapon,item)
 bag.unfit(item)
 assert.equal(bag.weapon,null)
}
bag.drop('Shield')
assert.deepEqual(bag.itemsIn('').slice(0,4),pinned)
assert.equal(bag.count('Shield'),0)

import {region,safe,spawns,rewards} from './world.js'
const residents=spawns.map(([name,role,x,z,hp])=>({name,role,x,z,hp,spawn:{x,z,hp}}))
const town={x:-5,z:0,hp:20,pk:true}
const adventure=new Duel(town,residents[0],()=>{},()=>{},()=>0)
adventure.enemies=residents
assert.equal(new Set(residents.map(region)).size,10)
for(const enemy of residents){
 const steps=route(town,enemy,1)
 assert(steps&&steps.every(p=>open(p.x,p.z)))
 assert(!safe(enemy))
 assert(adventure.target(enemy))
 assert(!adventure.eligible())
 Object.assign(town,steps.at(-1))
 assert(adventure.eligible())
 adventure.strike(town,'Melee',enemy.hp)
 const loot=adventure.ground.get(key(enemy.x,enemy.z))
 assert.deepEqual(Object.fromEntries([...loot.items].filter(([n])=>!catalog[n])),rewards[enemy.role])
 const equipment=[...loot.items.keys()].filter(n=>catalog[n])
 if(enemy.role==='dragon')assert(catalog[equipment[0]].rank>=6)
 else assert.equal(equipment.length,['chicken','hog'].includes(enemy.role)?0:1)
 assert(adventure.collect(loot))
 assert(!adventure.trade('sell','Apple'))
 Object.assign(town,{x:-5,z:0})
}
for(let i=0;i<30;i++)adventure.tick()
assert(residents.every(e=>e.hp===e.spawn.hp))
assert.equal(adventure.goods.Coins,376)
assert.equal(adventure.food,48)
assert(adventure.trade('sell','Hide',5))
assert.equal(adventure.goods.Coins,426)
assert(!adventure.trade('sell','Hide'))
assert(adventure.trade('store','Coins',426))
assert.equal(adventure.goods.Coins,0)
assert(adventure.trade('withdraw','Coins',426))
assert(adventure.trade('store','Staff'))
assert(!adventure.owned.has('Staff'))
assert(adventure.trade('withdraw','Staff'))
assert(adventure.owned.has('Staff'))
assert(!adventure.trade('withdraw','Staff'))

import {lands,crossings} from './world.js'
assert.equal(lands.length,38)
assert.equal(crossings.length,7)
// Highmere's map center is the fountain. Walk to its south apron like the atlas.
const destinations=lands.map(land=>land.name==='Highmere'?{...land,z:-133}:land)
for(const land of lands){
 assert.equal(region(land),land.name)
 assert.equal(safe(land),land.sanctuary)
}
for(const land of destinations){
 assert.equal(region(land),land.name)
 assert(open(land.x,land.z),land.name+' arrival tile')
 for(const other of destinations){
  const trip=route(land,other)
  assert(trip&&trip.every(p=>open(p.x,p.z)),land.name+' to '+other.name)
 }
}
for(const {x,z,vertical} of crossings){
 for(let n=-1;n<=1;n++)assert(open(x+(vertical?0:n),z+(vertical?n:0)))
 assert(!open(x+(vertical?2:0),z+(vertical?0:2)))
}

import {threshold,skillLevel,sharedFrontier,buyPrices} from './world.js'
const fresh=setup(()=>0)
fresh.starterKit()
assert.equal(fresh.food,300)
assert.equal(fresh.weapon,'Steel sword')
assert(fresh.shield&&Object.values(fresh.armor).every(Boolean))
assert.equal(fresh.owned.size,9)
assert(!fresh.trade('buy','Apple'))
fresh.player.x=-5
assert.equal(fresh.goods.Coins,1000000)
fresh.goods.Coins=0
assert(!fresh.trade('buy','Apple'))
fresh.goods.Coins=40
assert(!fresh.trade('buy','Coins'))
assert(!fresh.trade('buy','Apple',-1))
assert(fresh.trade('buy','Apple',10))
assert.equal(fresh.food,310)
assert.equal(fresh.goods.Coins,0)
for(const [item,price] of Object.entries(buyPrices)){
 const initial=fresh.count(item)
 fresh.goods.Coins=price
 assert(fresh.trade('buy',item))
 assert.equal(fresh.count(item),initial+1)
 assert.equal(fresh.goods.Coins,0)
}
for(let level=1;level<=99;level++){
 assert.equal(skillLevel(threshold(level)),level)
 if(level>1)assert.equal(skillLevel(threshold(level)-1),level-1)
}
fresh.player.x=4
fresh.rival.hp=100
fresh.style='Controlled'
fresh.strike(fresh.player,'Melee',4)
for(const skill of ['Attack','Strength','Defence','Hitpoints'])assert.equal(fresh.xp[skill],threshold(10)+4)
for(const [style,skill] of [['Aggressive','Strength'],['Accurate','Attack'],['Defensive','Defence']]){
 fresh.style=style
 fresh.strike(fresh.player,'Melee',3)
 assert.equal(fresh.xp[skill],threshold(10)+13)
}
fresh.equip('Bow')
fresh.rangedTurn()
assert.equal(fresh.xp.Ranged,threshold(10)+3)
fresh.equip('Staff')
fresh.cast('Root')
assert.equal(fresh.xp.Magic,threshold(10)+6+3*fresh.weaponSpec.onHit)
fresh.train('Bolt',12)
assert.equal(fresh.level('Magic'),10)
fresh.reset()
assert.equal(fresh.level('Magic'),10)
assert(sharedFrontier({x:23,z:0},{x:31,z:0}))
assert(!sharedFrontier({x:-27,z:0},{x:-22,z:0}))
assert(open(-26,7)&&open(-8,20))

for(const [x,z,tx,tz] of [[-5,0,5,0],[-2,8,5,0],[-20,-30,20,-30],[13,-29,-16,-27]]){
 const d=setup(()=>0)
 Object.assign(d.player,{x,z})
 Object.assign(d.rival,{x:tx,z:tz})
 d.equip('Bow')
 d.bowMode='Long range'
 assert(d.attack())
 assert.deepEqual(d.approach(),[])
 d.tick()
 assert.equal(d.stock.Arrows,999)
 assert.equal(d.rival.hp,19)
 assert.equal(d.player.x,x)
}
const farBank=setup(()=>0)
Object.assign(farBank.player,{x:-22,z:-30})
Object.assign(farBank.rival,{x:19,z:-30})
farBank.equip('Bow')
farBank.bowMode='Long range'
farBank.attack()
assert.equal(farBank.approach().length,1)
farBank.tick()
assert.equal(farBank.stock.Arrows,1000)
farBank.bowMode='Accurate'
assert(farBank.approach().at(-1).x>=0)
farBank.equip('Staff')
assert(farBank.approach().at(-1).x>=0)

// Starter progression and the production chains at each checkpoint.
const crafter=setup()
crafter.starterKit()
assert.equal(Object.keys(crafter.xp).length,10)
for(const skill in crafter.xp)assert.equal(crafter.level(skill),10)
assert(crafter.itemsIn('').includes('Apple'))
assert.equal(crafter.player.hp,38)
crafter.work('Oven')
assert.equal(crafter.food,300)
crafter.work('Grain')
crafter.work('Oven')
assert.equal(crafter.food,299)
assert.equal(crafter.count('Grain'),0)
assert.equal(crafter.count('Pie'),1)
assert.equal(crafter.xp.Cooking,threshold(10)+100)
crafter.player.hp=15
crafter.eat('Pie')
assert.equal(crafter.player.hp,31)
assert.equal(crafter.count('Pie'),0)
crafter.give('Hide',1)
crafter.work('Hide')
assert.equal(crafter.count('Leather'),1)
assert.equal(crafter.count('Hide'),0)
assert.equal(crafter.xp.Skinning,threshold(10)+110)
crafter.work('Iron')
assert.equal(crafter.count('Iron'),0)
for(let i=0;i<4;i++){crafter.work('Copper');crafter.work('Forge')}
assert.equal(crafter.count('Bronze'),4)
assert.equal(crafter.level('Mining'),11)
assert.equal(crafter.level('Smelting'),11)
crafter.work('Silver')
assert.equal(crafter.count('Silver'),0)
for(let i=0;i<8;i++){crafter.work('Iron');crafter.work('Forge')}
assert.equal(crafter.count('Steel'),8)
crafter.work('Silver');crafter.work('Forge')
assert.equal(crafter.count('Ingot'),1)
crafter.train('Bow',400)
assert.equal(crafter.maxHP,40)
assert.equal(crafter.player.hp,33)
assert.equal(crafter.gearName('Bow'),'Fine Bow')
for(const [level,tier] of [[10,0],[11,1],[13,2],[16,3]]){
 for(const skill of ['Attack','Ranged','Magic']){
  crafter.xp[skill]=threshold(level)
  assert.equal(crafter.tier(skill),tier)
 }
}
const dragons=residents.filter(e=>e.role==='dragon')
assert.equal(dragons.length,1)
assert(dragons[0].hp>100)
assert.equal(dragons[0].hp,dragons[0].spawn.hp)
assert.equal(adventure.goods.Scale,3)

{
const nearby=setup()
const {x,z}=nearby.player
const discarded=nearby.drop('Apple')
nearby.place({x,z},'Apple',5)
nearby.place({x:x+1,z:z-1},'Coins',12)
nearby.place({x:x-2,z},'Coins',8)
nearby.place({x:x+3,z},'Hide',1)
nearby.locked=true
assert.deepEqual(Object.fromEntries(nearby.collectNearby().items),{Apple:5,Coins:20})
assert.equal(discarded.items.get('Apple'),1)
assert.equal(nearby.goods.Coins,20)
assert.equal(nearby.food,7)
assert.equal(nearby.collectNearby().items.size,0)
nearby.player.x+=3
nearby.collectNearby()
assert.equal(nearby.goods.Hide,1)
nearby.player.x=x
nearby.collectNearby()
assert.equal(nearby.food,8)
assert.equal(nearby.ground.size,0)
}

// The market keeps one active loadout per shortcut. Loot sales spare supplies and purchases.
{
 const shop=setup()
 shop.starterKit()
 shop.player.x=-5
 assert.equal(shop.characterLevel,10)
 shop.xp.Mining=threshold(15)
 assert.equal(shop.characterLevel,11)
 for(const name of ['Rune two-handed sword','Steel shield','Adamant axe','Titanium longbow','Mithril swift staff','Iron mail']){
  assert(shop.trade('buy',name))
  shop.fit(name)
  assert.equal(shop.fitted[catalog[name].slot],name)
  if(name==='Rune two-handed sword')assert(shop.twoHands&&!shop.shield)
  if(name==='Steel shield')assert(shop.shield&&!shop.weapon)
  if(name==='Adamant axe')assert(shop.shield&&shop.weapon==='Steel sword')
  if(name==='Titanium longbow'){
   assert(!shop.shield)
   shop.bowMode='Long range'
   assert.equal(shop.reach,48)
  }
 }
 assert.equal(shop.armorReduction,1)
 assert.equal(shop.mode,'Magic')
 assert(!shop.trade('buy','Dragon axe'))
 for(const n of ['Apple','Fire','Arrows','Scale','Hide','Rune helm','Iron mail'])shop.place(shop.player,n,1,true)
 shop.collectNearby()
 shop.fit('Rune helm')
 shop.work('Hide')
 assert.equal(shop.sellLoot(),prices.Scale)
 assert.equal(shop.sellLoot(),0)
 for(const n of ['Rune two-handed sword','Rune helm','Leather'])assert.equal(shop.count(n),1)
 assert.equal(shop.count('Iron mail'),2)
 assert.equal(shop.food,301)
 assert.equal(shop.stock.Fire,1001)
 assert.equal(shop.stock.Arrows,1001)
 shop.unfit('Helm')
 assert.equal(shop.sellLoot(),prices['Rune helm'])
}
for(const [prayer,kind] of [['Range','Bow'],['Magic','Ember'],['Melee','Melee']]){
 const d=setup()
 d.prayer=prayer
 d.strike(d.rival,kind,8)
 assert.equal(d.player.hp,13)
 d.strike(d.rival,kind==='Bow'?'Melee':'Bow',8)
 assert.equal(d.player.hp,5)
 assert.equal(d.prayer,prayer)
}
for(const gear of ['Rune two-handed sword','Iron shortbow','Rune storm staff']){
 const d=setup(()=>.99999)
 d.starterKit()
 d.give(gear,1)
 d.fit(gear)
 if(d.mode==='Magic')d.selectSpell('Bolt')
 d.bowMode='Accurate'
 d.rival.hp=100
 let critical=false
 d.animate=(a,b,kind,damage,max)=>{critical=max}
 if(d.mode==='Melee'){d.playerTurn=true;d.style='Accurate';d.exchange()}
 else d.rangedTurn()
 assert(critical,gear)
}
{
 const d=setup(()=>0)
 d.starterKit()
 const e={role:'bandit',hp:20,spawn:{x:4,z:0,hp:20}}
 const rank=catalog[d.rollGear(e)].rank
 for(const skill in d.xp)d.xp[skill]=threshold(20)
 d.scaleEnemy(e)
 assert.equal(e.hp,35)
 assert(e.bonus>0)
 assert(catalog[d.rollGear(e)].rank>rank)
 d.scaleEnemy(e)
 assert.equal(e.hp,35)
}

{
 const d=setup()
 d.starterKit()
 assert.equal(d.prayer,'Melee')
 d.give('Steel swift staff',1)
 d.fit('Steel swift staff')
 assert.equal(d.weapon,'Staff')
 assert(!d.itemsIn('').includes('Steel swift staff'))
 d.unfit('Staff')
 assert.equal(d.weapon,null)
 assert.equal(d.count('Steel swift staff'),1)
 assert(d.itemsIn('').includes('Steel swift staff'))
 assert.equal(d.gearName('Staff'),'Staff')
}

{
 const d=setup()
 d.starterKit()
 d.style='Controlled'
 assert.equal(d.maxHit,9)
 d.style='Aggressive'
 assert.equal(d.maxHit,11)
 d.equip('Bow')
 assert.equal(d.maxHit,8)
 d.equip('Cloak')
 assert.equal(d.maxHit,7)
 d.give('Steel swift staff',1)
 d.fit('Steel swift staff')
 d.selectSpell('Ember')
 assert.equal(d.maxHit,12)
 d.selectSpell('Root')
 assert.equal(d.maxHit,1)
 d.setStaff(true)
 assert.equal(d.maxHit,11)
 d.style='Defensive'
 assert.equal(d.maxHit,8)
}

import {collapse} from './motion.js'
for(const role of new Set(spawns.map(s=>s[1]))){
 assert.equal(collapse(-100,role).fall,0)
 const mid=collapse(role==='chicken'?200:400,role)
 assert(mid.fall>0&&mid.fall<1&&mid.buckle>0)
 const final=collapse(1200,role)
 assert.equal(final.fall,1)
 assert.deepEqual(collapse(5900,role),final)
}

{
 const d=setup()
 d.starterKit()
 d.player.x=-5
 for(const item of ['Steel helm','Steel shortbow','Rune longsword']){
  d.give(item,1)
  d.fit(item)
 }
 assert.equal(d.compareGear('Steel helm').verdict,'Equipped')
 assert.equal(d.compareGear('Iron helm').verdict,'Downgrade')
 assert.equal(d.compareGear('Rune helm').verdict,'Upgrade')
 const bow=d.compareGear('Rune longbow')
 assert.equal(bow.verdict,'Upgrade')
 assert.equal(d.compareGear('Steel longbow').verdict,'Trade-off')
 assert.equal(bow.baseline,'Steel shortbow')
 assert(bow.rows.find(r=>r.label==='Attack interval').score<0)
 assert.equal(bow.rows.find(r=>r.label==='Range').delta,8)
 assert.equal(d.compareGear('Steel swift staff').verdict,'Upgrade')
 assert.equal(d.compareGear('Apple'),null)
 assert.equal(d.weaponSpec.name,'Rune longsword')
 for(const name of ['Steel shortbow','Steel helm','Apple','Arrows','Air','Rune longsword','Badge','Iron helm'])d.place(d.player,name,1,true)
 d.collectNearby()
 d.trade('store','Badge')
 assert.deepEqual(d.saleLoot,[['Iron helm',1]])
 assert.equal(d.sellLoot(),prices['Iron helm'])
 assert.equal(d.count('Apple'),301)
 assert.equal(d.count('Arrows'),1001)
 assert.equal(d.count('Air'),1001)
 assert.equal(d.vault.get('Badge'),1)
 for(const n of Object.values(d.fitted))assert.equal(d.count(n),2)
}

// Pickups can upgrade all four shortcuts without interrupting an attack.
{
 const d=setup()
 d.starterKit()
 d.equip('Bow')
 d.attack()
 const target=d.rival
 const upgrades=['Steel longsword','Rune shield','Steel shortbow','Mithril swift staff']
 for(const name of upgrades)d.place(d.player,name,1,true)
 d.collectNearby()
 assert.deepEqual(pinned.map(slot=>d.fitted[slot]),upgrades)
 assert.equal(d.weapon,'Bow')
 assert.equal(d.action,'Bow')
 assert.equal(d.rival,target)
 assert(!d.shield)
 d.equip('Bow')
 d.equip('Shield')
 assert(d.shield&&!d.weapon)
 assert.equal(d.action,'Melee')
 d.equip('Bow')
 assert(!d.shield)
 assert.equal(d.weapon,'Bow')
 assert.equal(d.action,'Bow')
 assert.deepEqual(d.saleLoot,[])
 for(const name of ['Iron shortbow','Rune longbow','Iron shield'])d.place(d.player,name,1,true)
 d.collectNearby()
 assert.equal(d.fitted.Bow,'Rune longbow')
 assert.equal(d.fitted.Shield,'Rune shield')
 assert(d.itemsIn('').includes('Steel shortbow'))
 d.place(d.player,'Dragon shortbow',1,true)
 d.collectNearby()
 assert.equal(d.fitted.Bow,'Dragon shortbow')
 assert(d.itemsIn('').includes('Rune longbow'))
 d.equip('Staff')
 d.equip('Staff')
 assert.equal(d.weapon,'Staff')
 assert.equal(d.action,'Magic')
 d.unfit('Staff')
 assert.equal(d.weapon,null)
 assert(d.itemsIn('').includes('Mithril swift staff'))
}

{
 const d=setup()
 d.starterKit()
 d.unfit('Boots')
 d.equip('Bow')
 d.attack()
 const armor={Helm:'Steel helm',Mail:'Rune mail',Greaves:'Iron greaves',Boots:'Mithril boots'}
 for(const name of Object.values(armor))d.place(d.player,name,1,true)
 d.collectNearby()
 for(const [slot,name] of Object.entries(armor)){
  assert(d.armor[slot])
  assert.equal(d.fitted[slot],name)
 }
 assert.equal(d.action,'Bow')
 assert.equal(d.weapon,'Bow')
 assert.deepEqual(d.saleLoot,[])
 d.place(d.player,'Iron mail',1,true)
 d.place(d.player,'Dragon helm',1,true)
 d.collectNearby()
 assert.equal(d.fitted.Mail,'Rune mail')
 assert.equal(d.fitted.Helm,'Dragon helm')
 assert(d.itemsIn('').includes('Steel helm'))
 assert(d.itemsIn('').includes('Iron mail'))
 assert(!d.itemsIn('').includes('Dragon helm'))
}

{
 const d=setup(),messages=[]
 d.starterKit()
 d.notify=(msg,tone)=>messages.push([msg,tone])
 d.unfit('Boots')
 for(const n of ['Rune boots','Iron boots','Steel longsword','Rune shortbow','Apple'])d.place(d.player,n,1,true)
 d.collectNearby()
 assert.deepEqual(messages,[
  ['Auto-equipped · Rune boots','upgrade'],
  ['Equipped upgrade · Steel sword → Steel longsword','upgrade'],
  ['Shortcut upgraded · Rune shortbow','upgrade']
 ])
 d.collect(d.place(d.player,'Dragon boots',1,true))
 assert.deepEqual(messages.at(-1),['Equipped upgrade · Rune boots → Dragon boots','upgrade'])
}

{
 const bag=setup()
 bag.starterKit()
 bag.give('Grain',3)
 bag.give('Pie',2)
 const initial=bag.backpackSlots()
 assert(bag.swapBackpack('Apple',initial.indexOf('Pie'),'Pie'))
 assert.equal(bag.backpackSlots()[initial.indexOf('Apple')],'Pie')
 assert(bag.swapBackpack('Apple',15,null))
 assert.equal(bag.backpackSlots()[15],'Apple')
 assert(!bag.swapBackpack('Apple',0,'Steel sword'))
 assert(!bag.swapBackpack('Shield',15,'Apple'))
 assert(!bag.swapBackpack('Pie',15,'Grain'))
 bag.give('Coins',10)
 bag.give('Copper',1)
 assert.equal(bag.backpackSlots()[15],'Apple')
 assert.equal(bag.food,300)
 assert.equal(bag.count('Pie'),2)
 assert.deepEqual(bag.backpackSlots().slice(0,4),pinned)
}

for(const [name,bonus] of [['Staff',0],['Steel swift staff',1],['Rune storm staff',2],['Iron spire staff',1]]){
 const d=setup(()=>0)
 if(name!=='Staff')d.give(name,1)
 d.equip('Staff')
 for(const spell of ['Root','Weaken']){
  d.selectSpell(spell)
  assert.equal(d.maxHit,bonus)
  const hp=d.rival.hp
  d.cast(spell)
  assert.equal(d.rival.hp,hp-bonus)
  assert((spell==='Root'?d.root:d.weak)>d.clock)
  d.cast(spell)
  assert.equal(d.rival.hp,hp-bonus)
  d.clock=d.cooldown
 }
 const hp=d.rival.hp
 d.cast('Bolt')
 assert.equal(hp-d.rival.hp,2+d.spellBonus+bonus)
 d.equip('Bow')
 assert.deepEqual(d.spellRange('Root'),[0,0])
}

{
 const d=setup()
 d.starterKit()
 assert.equal(d.barrier,0)
 d.equip('Shield')
 assert(d.shield)
 d.equip('Shield')
 assert(d.shield)
 assert.equal(d.barrier,3)
 d.strike(d.rival,'Melee',8)
 assert.equal(d.barrier,1)
 assert.equal(d.player.hp,d.maxHP)
 d.strike(d.rival,'Bow',4)
 assert.equal(d.player.hp,d.maxHP-3)
 assert.equal(d.barrier,0)
 d.give('Dragon shield',1)
 d.reset()
 d.equip('Shield')
 assert(d.shield)
 d.equip('Shield')
 assert(d.shield)
 assert.equal(d.barrier,0)
 d.player.x=-5
 for(let i=0;i<74;i++)d.tick()
 d.equip('Shield')
 assert(d.shield)
 d.equip('Shield')
 assert(d.shield)
 assert.equal(d.barrier,0)
 d.tick()
 d.equip('Shield')
 assert(d.shield)
 d.equip('Shield')
 assert(d.shield)
 assert.equal(d.barrier,10)
 d.equip('Bow')
 for(let i=0;i<24;i++)d.tick()
 assert.equal(d.barrier,10)
 d.tick()
 assert.equal(d.barrier,0)
}

{
 const d=setup(()=>.99999)
 d.give('Rune storm staff',1)
 d.equip('Staff')
 d.rival.hp=100
 const hits=[]
 d.animate=(a,b,kind,damage,max)=>hits.push([kind,damage,max])
 for(const kind of ['Root','Weaken','Bolt']){
  d.cast(kind)
  d.clock=d.cooldown
 }
 assert.deepEqual(hits,[['Root',2,false],['Weaken',2,false],['Bolt',4+d.spellBonus+2,true]])
}

for(const name of ['Rune two-handed sword','Titanium longbow']){
 const d=setup()
 d.starterKit()
 d.give(name,1)
 d.fit(name)
 const slot=catalog[name].slot
 d.equip('Shield')
 assert(d.shield&&!d.weapon)
 assert.equal(d.barrier,3)
 assert.equal(d.fitted[slot],name)
 d.equip(slot)
 assert(!d.shield&&d.twoHands)
 assert.equal(d.weaponSpec.name,name)
 d.strike(d.rival,'Bow',2)
 d.equip('Shield')
 assert(d.shield&&!d.weapon)
 assert.equal(d.barrier,1)
}

{
 const d=setup(()=>.99)
 d.starterKit()
 assert.equal(d.weapon,'Steel sword')
 assert(d.shield)
 assert.equal(d.count('Dragon bazooka'),0)
 const drop=d.rollGear({role:'dragon'})
 assert.equal(drop,'Dragon bazooka')
 d.collect(d.place(d.player,drop,1,true))
 assert.equal(d.weapon,'Steel sword')
 d.fit(drop)
 assert(d.launching&&!d.shield)
 d.bowMode='Accurate'
 assert.equal(d.maxHit,23)
 d.rival.hp=100
 d.stock.Arrows=0
 assert(d.attack())
 d.rangedTurn()
 assert.equal(d.stock.Arrows,0)
 assert.equal(d.rival.hp,77)
 d.give('Steel recurve bow',1)
 d.fit('Steel recurve bow')
 assert(!d.launching)
 assert.equal(d.attackBlock,'Out of arrows.')
 assert(d.itemsIn('').includes('Dragon bazooka'))
 d.fit('Dragon bazooka')
 assert(d.launching)
 d.equip('Shield')
 assert(!d.launching&&d.shield)
 d.equip('Bow')
 assert(d.launching&&!d.shield)
}

{
 const d=setup()
 d.starterKit()
 assert.equal(d.style,'Aggressive')
 assert.equal(d.spell,'Root')
 d.equip('Bow')
 assert.equal(d.bowMode,'Rapid fire')
 d.equip('Staff')
 assert.equal(d.spell,'Root')
 d.selectSpell('Ember')
 d.style='Defensive'
 d.bowMode='Long range'
 for(const weapon of ['Steel sword','Bow','Staff'])d.equip(weapon)
 assert.deepEqual([d.style,d.bowMode,d.spell],['Defensive','Long range','Ember'])
}

// One shortcut press switches weapons and uses the special on the current target.
{
 const d=setup(()=>0)
 d.starterKit()
 d.rival.hp=200
 d.rival.x=11
 d.equip('Bow')
 assert.equal(d.stock.Arrows,1000)
 d.attack()
 d.nextShot=3
 assert(d.activateSlot('Bow'))
 assert.equal(d.stock.Arrows,998)
 assert(!d.activateSlot('Bow'))
 assert.equal(d.rival.hp,198)
 d.cooldown=5
 d.equip('Staff')
 d.stock.Earth=0
 assert(!d.activateSlot('Staff'))
 assert.equal(d.abilityReady.Staff,0)
 d.stock.Earth=100
 assert(d.activateSlot('Staff'))
 assert.equal(d.root,21)
 const obstacle=new Set(['7,0'])
 let dash
 d.onCharge=path=>dash=path
 assert(d.activateSlot('Steel sword',obstacle))
 assert(dash.length<=9&&dash.every(p=>!obstacle.has(p.x+','+p.z)))
 assert.equal(d.rival.hp,191)
 assert.equal(d.action,'Melee')
 assert.equal(d.abilityReady['Steel sword'],75)
 d.tick()
 assert(d.locked)
 const rounds=d.rounds
 d.clock=74
 assert(!d.activateSlot('Bow'))
 assert.equal(d.weapon,'Bow')
 d.clock=75
 assert(d.activateSlot('Bow'))
 assert.equal(d.rounds,rounds)
 assert.equal(d.stock.Arrows,996)
 d.reset()
 assert(!d.activateSlot('Staff'))
 assert.equal(d.abilityReady.Staff,75)
}
{
 const d=setup(()=>0)
 d.starterKit()
 d.attack()
 d.rival.x=54
 assert(!d.activateSlot('Steel sword'))
 assert.equal(d.player.x,4)
 assert.equal(d.abilityReady['Steel sword'],0)
 d.rival.x=16
 d.stock.Arrows=1
 assert(!d.activateSlot('Bow'))
 assert.equal(d.abilityReady.Bow,0)
 d.stock.Arrows=10
 d.tick()
 assert.equal(d.stock.Arrows,9)
}
for(const spell of ['Bolt','Ember','Drain','Frost','Weaken']){
 const d=setup(()=>.999)
 d.starterKit()
 d.player.hp=10
 d.rival.hp=100
 d.equip('Staff')
 d.selectSpell(spell)
 const max=d.maxHit
 d.attack()
 assert(d.activateSlot('Staff'))
 assert.equal(100-d.rival.hp,Math.ceil(max*1.5))
 if(spell==='Drain')assert.equal(d.player.hp,14)
 if(spell==='Weaken')assert.equal(d.weak,61)
 if(spell==='Frost')assert.equal(d.root,11)
}

import {dashPoint} from './motion.js'
{
 const durations=[]
 for(const [x,z,tx,tz] of [[4,0,5,0],[4,0,16,0],[2,0,50,0],[-5,0,10,0],[-10,-30,15,-30]]){
  const d=setup(()=>0)
  d.starterKit()
  Object.assign(d.player,{x,z})
  Object.assign(d.rival,{x:tx,z:tz,hp:100})
  d.equip('Bow')
  d.bowMode='Long range'
  d.attack()
  let steps
  d.onCharge=(route,ms)=>{steps=route;durations.push(ms)}
  assert(d.activateSlot('Steel sword'))
  assert(canFight(d.player,d.rival))
  assert(steps.every(tile=>open(tile.x,tile.z)))
  if(x<0)assert(steps.some(tile=>tile.x===0))
  assert.equal(d.rival.hp,93)
  assert(!d.activateSlot('Steel sword'))
  d.tick()
  assert.equal(d.rival.hp,93)
 }
 assert(durations[0]<durations[1]&&durations[1]<durations[2])
 const points=[{x:0,z:0},{x:1,z:0},{x:1,z:1},{x:1,z:2}]
 assert.deepEqual(dashPoint(points,0),points[0])
 assert.deepEqual(dashPoint(points,1),points.at(-1))
 let last=points[0]
 for(let i=1;i<=100;i++){
  const next=dashPoint(points,i/100)
  assert(Math.hypot(next.x-last.x,next.z-last.z)<.06)
  last=next
 }
}

// A shortcut selected before combat opens on the enemy actually clicked.
for(const slot of ['Steel sword','Bow','Staff']){
 const d=setup(()=>0)
 d.starterKit()
 const target={x:11,z:0,hp:100}
 d.enemies.push(target)
 d.activateSlot(slot)
 assert.equal(d.abilityReady[slot],0)
 assert.equal(d.rival.hp,20)
 assert(d.target(target))
 assert(d.attack())
 assert.equal(d.abilityReady[slot],75)
 assert.equal(d.opener,null)
 if(slot==='Bow')assert.equal(d.stock.Arrows,998)
 if(slot==='Staff')assert.equal(d.root,21)
 if(slot==='Steel sword')assert(canFight(d.player,target))
 d.attack()
 assert.equal(d.stock.Arrows,slot==='Bow'?998:1000)
}
{
 const d=setup(()=>0)
 d.starterKit()
 d.rival.x=30
 d.activateSlot('Staff')
 d.activateSlot('Bow')
 d.attack()
 assert.equal(d.stock.Arrows,1000)
 d.player.x=9
 d.tick()
 assert.equal(d.stock.Arrows,998)
 assert.equal(d.abilityReady.Staff,0)
 assert.equal(d.abilityReady.Bow,76)
}

{
 const d=setup(()=>0)
 d.starterKit()
 d.xp.Ranged=threshold(13)
 assert.equal(d.gearName('Bow'),'Royal Bow')
 assert.equal(d.compareGear('Dragon longbow').verdict,'Upgrade')
 d.give('Dragon longbow',1)
 assert.equal(d.fitted.Bow,'Dragon longbow')
 assert.equal(d.compareGear('Rune shortbow').verdict,'Downgrade')
 d.give('Rune shortbow',1)
 assert.equal(d.fitted.Bow,'Dragon longbow')
}

for(const [i,metal] of ['Iron','Steel','Mithril','Adamant','Titanium','Rune','Dragon'].entries()){
 const name=metal+' bazooka'
 assert.equal(catalog[name].rank,i+1)
 assert.equal(catalog[name].power,i+9)
 assert.equal(Boolean(buyPrices[name]),metal!=='Dragon')
}
for(const [i,type] of ['shortsword','longsword','scimitar','two-handed sword'].entries()){
 for(const tier of [0,1]){
  const rolls=[tier*.75,.1,(i+.5)/4]
  const d=setup(()=>rolls.shift())
  d.starterKit()
  assert.equal(d.rollGear({role:'dragon'}),(tier?'Dragon ':'Rune ')+type)
 }
}

{
 const poses=new Set()
 for(const style of ['Aggressive','Controlled','Accurate','Defensive']){
  const clip='Melee:'+style
  const [length,release]=clips[clip]
  assert.deepEqual(swordGrip(clip,0),swordGrip(clip,length))
  poses.add(swordGrip(clip,release).join(','))
 }
 assert.equal(poses.size,4)
 const d=setup()
 const messages=[]
 d.notify=(message,tone)=>messages.push([message,tone])
 d.locked=true
 for(const round of [0,0,1,2]){
  d.rounds=round
  assert(!d.leave())
  assert.equal(messages.at(-1)[1],'warning')
  assert(messages.at(-1)[0].includes(String(3-round)))
 }
 d.rounds=3
 assert(d.leave())
 assert.equal(messages.filter(([,tone])=>tone==='warning').length,4)
}

// A reload keeps possessions and fractional XP, never the encounter or position.
{
 const d=setup()
 d.starterKit()
 d.give('Dragon longbow',1)
 d.equip('Bow')
 d.give('Rune helm',1)
 d.give('Copper',4)
 d.player.x=-5
 assert(d.trade('store','Copper',2))
 d.player.x=12
 d.player.hp=2
 d.stock.Arrows=0
 d.moveStack('Air')
 d.goods.Coins=0
 d.food=0
 d.xp.Defence+=.25
 d.xp.Hitpoints=threshold(14)
 d.xp.Mining=threshold(15)
 d.loot.Copper=2
 d.locked=true
 d.bagOrder=[null,'Copper','Air']
 const fresh=setup()
 fresh.starterKit()
 fresh.player.x=-5
 assert(fresh.restoreProgress(JSON.parse(d.progress())))
 assert.equal(fresh.progress(),d.progress())
 assert.equal(fresh.player.x,-5)
 assert.equal(fresh.player.hp,fresh.maxHP)
 assert(!fresh.locked&&!fresh.shield)
 assert.equal(fresh.vault.get('Copper'),2)
 assert.equal(fresh.gearName('Bow'),'Dragon longbow')
 assert.equal(fresh.xp.Defence,d.xp.Defence)
 assert.equal(fresh.level('Mining'),15)
 assert(!fresh.restoreProgress({goods:{Coins:2}}))
 assert.equal(fresh.goods.Coins,0)
 fresh.restoreSkills({Magic:threshold(17),Attack:-9})
 assert.equal(fresh.level('Magic'),17)
 assert.equal(fresh.level('Attack'),10)
}

{
 const d=setup()
 d.starterKit()
 d.give('Dragon helm',1)
 const pile={items:new Map([['Crystal',50],['Apple',3],['Coins',12],['Rune helm',1],['Steel boots',1],['Mithril mail',1]])}
 const preview=d.previewLoot(pile)
 assert.deepEqual(preview.map(item=>item.name),['Mithril mail','Steel boots','Rune helm','Coins','Apple','Crystal'])
 assert(preview[0].upgrade)
 assert.equal(pile.items.keys().next().value,'Crystal')
 d.give('Dragon boots',1)
 d.give('Dragon mail',1)
 assert.equal(d.previewLoot(pile)[0].name,'Rune helm')
}

import {multiplayer,setPeerMotion,advancePeer,previewRoute} from './multiplayer.js'
{
 const sockets=[],frames=[],states=[]
 const client=multiplayer({x:-5,z:0,gold:99,heading:1.5},p=>frames.push(p),s=>states.push(s),()=>{
  const socket={readyState:1,send(data){this.data=JSON.parse(data)},close(){this.readyState=3}}
  sockets.push(socket)
  return socket
 },()=>[{x:-4,z:0},{x:-4,z:1},{x:-5,z:1},{x:-5,z:0},{x:-6,z:0}])
 assert.equal(sockets.length,0)
 client.toggle()
 const [ws]=sockets
 ws.onopen()
 assert.deepEqual(ws.data,{action:'sync',seq:1,x:-5,z:0,push:true,heading:1.5,steps:'ESWN'})
 const response={data:JSON.stringify({action:'world',seq:1,players:[{id:'peer',x:3,z:2}]})}
 ws.onmessage(response)
 assert.equal(frames[0][0].id,'peer')
 client.hide()
 client.resume()
 assert.equal(sockets.length,1)
 ws.onerror()
 assert.equal(frames.at(-1)[0].id,'peer')
 ws.onmessage(response)
 assert.equal(frames.length,1)
 client.resume()
 assert.equal(sockets.length,2)
 sockets[1].onopen()
 sockets[1].onmessage(response)
 assert.equal(frames.length,2)
 assert.equal(frames[1][0].id,'peer')
 sockets[1].onmessage({data:JSON.stringify({action:'world',revision:2,players:[]})})
 assert.deepEqual(frames.at(-1),[])
 client.toggle()
 assert.equal(sockets[1].readyState,3)
 assert.equal(states.at(-1),'Join multiplayer')
}

// Advance the network clock without waiting for real heartbeat intervals.
{
 const original=[Date.now,globalThis.setTimeout,globalThis.clearTimeout]
 let now=0, timer
 Date.now=()=>now
 globalThis.setTimeout=(fn,ms)=>timer={fn,at:now+ms}
 globalThis.clearTimeout=id=>{if(id===timer)timer=null}
 function advance(ms){
  const end=now+ms
  while(timer&&timer.at<=end){
   const task=timer
   timer=null
   now=task.at
   task.fn()
  }
  now=end
 }
 try{
  const hero={x:0,z:0},frames=[],sent=[],measurements=[]
  const ws={readyState:1,close(){},send:data=>sent.push(JSON.parse(data))}
  const client=multiplayer(hero,p=>frames.push(p),()=>{},()=>ws,undefined,undefined,
   (ms,seq)=>measurements.push([ms,seq]))
  const receive=(revision,seq,x)=>ws.onmessage({data:JSON.stringify({
   action:'world',revision,seq,players:[{id:'peer',x,z:0}]
  })})
  client.toggle()
  ws.onopen()
  receive(2,undefined,2)
  assert.deepEqual(measurements,[])
  receive(1,1,1)
  assert.equal(measurements[0][1],1)
  assert.ok(measurements[0][0]>=0)
  assert.equal(frames.at(-1)[0].x,2)
  advance(14999)
  assert.equal(sent.length,1)
  advance(1)
  assert.equal(sent.length,2)
  receive(3,2,2)
  hero.x=1
  advance(300)
  hero.x=2
  advance(200)
  assert.equal(sent.length,3)
  assert.equal(sent.at(-1).x,2)
  advance(1000)
  assert.equal(sent.length,3)
  receive(4,3,2)
  advance(501)
  hero.x=3
  advance(40)
  assert.equal(sent.length,4)
  client.toggle()
  assert.equal(timer,null)
 }finally{
  [Date.now,globalThis.setTimeout,globalThis.clearTimeout]=original
 }
}

{
 const pos={x:0,z:0},a={model:{position:pos}}
 const update=(seq,x,z,steps='',heading=0)=>setPeerMotion(a,{seq,x,z,steps,heading})
 update(1,0,0,'EESS')
 for(let i=0;i<5;i++)advancePeer(a,100)
 assert.deepEqual(pos,{x:2,z:.5})
 update(2,2,0,'SS')
 advancePeer(a,50)
 assert.equal(pos.z,.75)
 update(1,0,0,'EESS')
 advancePeer(a,50)
 assert.equal(pos.z,1)
 update(3,2,1,'',-1.5)
 advancePeer(a,100)
 assert.equal(a.heading,-1.5)
 assert.equal(advancePeer(a,1000),0)
 update(4,6,1)
 advancePeer(a,100)
 assert.ok(pos.x>2&&pos.x<6)
 advancePeer(a,500)
 assert.equal(pos.x,6)
 update(5,-40,1)
 assert.equal(pos.x,-40)
 update(6,-40,1,'EEEE')
 advancePeer(a,2000)
 assert.equal(pos.x,-36)
 assert.equal(advancePeer(a,1000),0)
}

{
 const hero={x:0,z:0}
 const look={kit:'Rune helm|Cloak',hp:20,max:20,level:2}
 const sent=[]
 const ws={readyState:1,close(){},send:data=>sent.push(JSON.parse(data))}
 const client=multiplayer(hero,()=>{},()=>{},()=>ws,()=>[],()=>({...look}))
 const original=Date.now
 let clock=0
 Date.now=()=>clock
 try{
  client.toggle()
  ws.onopen()
  assert.equal(sent[0].kit,look.kit)
  function reply(seq){
   clock+=4100
   ws.onmessage({data:JSON.stringify({action:'world',seq,revision:seq,players:[]})})
  }
  hero.x=1
  hero.attackEvent={clip:'Bolt',at:performance.now()}
  reply(1)
  assert.equal(sent[1].kit,undefined)
  assert.equal(sent[1].clip,'Bolt')
  look.kit=''
  reply(2)
  assert.equal(sent[2].kit,'')
  assert.equal(sent[2].clip,undefined)
  look.hp=12
  reply(3)
  assert.equal(sent[3].hp,12)
  look.name='Oak'
  reply(4)
  assert.equal(sent[4].name,'Oak')
  assert.equal(client.speak('Hello'),'queued')
  assert.equal(client.speak('Again'),'busy')
  reply(5)
  assert.equal(sent[5].chat,'Hello')
  assert.equal(sent[5].name,undefined)
  hero.x=2
  reply(6)
  assert.equal(sent[6].chat,undefined)
 }finally{
  client.toggle()
  Date.now=original
 }
}

{
 // Catch up to confirmed coordinates, then predict at walking speed.
 const pos={x:0,z:0},peer={model:{position:pos}}
 setPeerMotion(peer,{x:3,z:0,seq:1,steps:'SS'})
 for(let i=0;i<4;i++)advancePeer(peer,100)
 assert.equal(pos.x,3)
 assert.ok(Math.abs(pos.z-.25)<1e-6)
 advancePeer(peer,200)
 assert.ok(Math.abs(pos.z-1.25)<1e-6)
}

{
 const original=[globalThis.setTimeout,globalThis.clearTimeout]
 const timers=new Map(),frames=[]
 globalThis.setTimeout=(fn,ms)=>{timers.set(fn,ms);return fn}
 globalThis.clearTimeout=id=>timers.delete(id)
 try{
  const ws={readyState:1,send(){},close(){}}
  const client=multiplayer({x:0,z:0},p=>frames.push(p),()=>{},()=>ws)
  client.toggle()
  ws.onopen()
  ws.onmessage({data:JSON.stringify({action:'world',seq:1,players:[{id:'a'},{id:'b'}]})})
  ws.onclose()
  assert.equal(frames.at(-1).length,2)
  const expire=[...timers].find(([,ms])=>ms===4000)[0]
  expire()
  assert.deepEqual(frames.at(-1),[])
  client.toggle()
  assert.equal(timers.size,0)
 }finally{
  [globalThis.setTimeout,globalThis.clearTimeout]=original
 }
}

{
 const d=setup(),hits=[]
 d.shared={hit:(target,kind,damage)=>hits.push([target,kind,damage])}
 d.strike(d.player,'Melee',20)
 assert.deepEqual(hits,[[d.rival,'Melee',20]])
 assert.equal(d.rival.hp,20)
 assert.equal(d.ground.size,0)
 assert.equal(d.wins,0)
 assert.equal(d.xp.Attack,0)
 d.barrier=4
 d.strike(d.rival,'Melee',5)
 assert.equal(d.barrier,4)
 d.rival.aggro=true
 d.strike(d.rival,'Melee',5)
 assert.equal(d.player.hp,14)
 assert.equal(d.shared.swing,'Melee')
}

{
 // A newer observer push may precede the private pickup acknowledgement.
 const scenes=[],payouts=[]
 const ws={readyState:1,send(){},close(){}}
 const client=multiplayer({x:4,z:0},()=>{},()=>{},()=>ws,undefined,undefined,undefined,{
  dirty:()=>false,outgoing:()=>({claim:32}),apply:s=>scenes.push(s),settle:r=>payouts.push(r),leave(){}
 })
 client.toggle()
 ws.onopen()
 const receive=data=>ws.onmessage({data:JSON.stringify({action:'world',players:[],...data})})
 receive({revision:3,scene:{drops:[]}})
 const ack={revision:2,seq:1,scene:{drops:[]},receipt:{loot:{Coins:30}}}
 receive(ack)
 receive(ack)
 assert.equal(scenes.length,1)
 assert.deepEqual(payouts,[ack.receipt])
 client.toggle()
}

for(const item of ['Dragon mail','Dragon boots','Dragon shield','Dragon longbow']){
 const d=setup()
 d.player.x=-5
 d.give(item,1)
 d.fit(item)
 const slot=catalog[item].slot
 assert.equal(d.bagCount(item),0)
 assert(!d.backpackSlots().includes(item))
 d.give(item,2)
 assert.equal(d.count(item),3)
 assert.equal(d.bagCount(item),2)
 assert(d.backpackSlots().includes(item))
 assert(!d.trade('store',item,3))
 assert(d.trade('store',item,1))
 assert(d.drop(item,d.bagCount(item)))
 assert.equal(d.fitted[slot],item)
 assert.equal(d.count(item),1)
 assert(!d.backpackSlots().includes(item))
 assert(!d.trade('sell',item,1))
 d.unfit(slot)
 assert.equal(d.bagCount(item),1)
}

// Server revisions can advance while the sender's input sequence is unchanged.
{
 const a={model:{position:{x:0,z:0}}}
 const sample=(revision,serverTime,x,z)=>setPeerMotion(a,{seq:3,revision,serverTime,x,z})
 sample(1,1000,0,0)
 advancePeer(a,300)
 sample(2,1800,1,0)
 advancePeer(a,160)
 assert.equal(a.model.position.x,.5)
 sample(3,2000,1,1)
 sample(2,1800,-5,0)
 assert.equal(a.x,1)
 advancePeer(a,100)
 assert.deepEqual(a.model.position,{x:1,z:0})
 advancePeer(a,100)
 assert.deepEqual(a.model.position,{x:1,z:.5})
 advancePeer(a,1000)
 assert.deepEqual(a.model.position,{x:1,z:1})
 assert.equal(advancePeer(a,500),0)
 sample(4,2600,-20,1)
 assert.equal(a.model.position.x,-20)
}

// Reproduce uneven Lambda/transport delivery at 60 FPS. The camera follows
// this same render position. A correct final tile alone misses visible stalls.
{
 const actor={model:{position:{x:0,z:0}}}
 let next=0,prev=0
 for(let frame=0;frame<480;frame++){
  const now=frame*1000/60
  while(next<=30&&next*220+[0,80,10,110,15][next%5]<=now){
   setPeerMotion(actor,{revision:next+1,seq:2,x:next,z:0,serverTime:1000+next*220,
    preview:next?'E'.repeat(Math.min(3,30-next)):''})
   next++
  }
  advancePeer(actor,1000/60)
  const {x}=actor.model.position
  if(prev>0&&prev<29.99)assert.ok(x>prev,'stalled or reversed at '+prev)
  assert.ok(x-prev<.12,'jumped at '+prev)
  prev=x
 }
 assert.equal(prev,30)
}
{
 const a={model:{position:{x:0,z:0}}}
 const sample=(revision,x,z,preview)=>setPeerMotion(a,{revision,seq:1,x,z,preview})
 sample(1,1,0,'ES')
 advancePeer(a,300)
 assert.equal(a.x,1)
 assert.equal(a.model.position.x,1.5)
 sample(2,2,0,'S')
 sample(1,1,0,'EEE')
 advancePeer(a,2000)
 assert.deepEqual(a.model.position,{x:2,z:1})
 assert.equal(a.z,0)
 assert.equal(advancePeer(a,2000),0)
 sample(3,2,0,'')
 advancePeer(a,500)
 assert.deepEqual(a.model.position,{x:2,z:0})
}

// Each browser instance resumes its own session. Never share a token through
// the save or send it after an explicit leave and fresh join.
{
 const sockets=[]
 const network=multiplayer({x:-5,z:0},()=>{},()=>{},()=>{
  const ws={readyState:1,send(data){this.data=JSON.parse(data)},close(){this.readyState=3}}
  sockets.push(ws)
  return ws
 })
 network.toggle()
 sockets[0].onopen()
 sockets[0].onmessage({data:JSON.stringify({action:'world',seq:1,players:[],resume:'private'})})
 network.hide()
 network.resume()
 assert.equal(sockets.length,1)
 sockets[0].onclose()
 network.resume()
 sockets[1].onopen()
 assert.equal(sockets[1].data.resume,'private')
 network.toggle()
 network.toggle()
 sockets[2].onopen()
 assert.equal(sockets[2].data.resume,undefined)
 network.toggle()
}

// Five tiles between confirmations, with turns and reordered duplicates.
// Keeping the final tile correct is insufficient if the renderer pauses.
{
 const actor={model:{position:{x:0,z:0}}}
 const route='EEEEEEESSSSSSSSEEEEEEEENNNNNNN'
 const tiles=[{x:0,z:0}]
 for(const dir of route){
  const {x,z}=tiles.at(-1)
  tiles.push({x:x+Number(dir==='E'),z:z+Number(dir==='S')-Number(dir==='N')})
 }
 const confirm=i=>setPeerMotion(actor,{...tiles[i],revision:i+1,seq:2,preview:route.slice(i)})
 confirm(1)
 for(let frame=0;frame<360;frame++){
  if(frame&&frame%60===0){
   const i=frame/12+1
   confirm(i)
   confirm(i-1)
  }
  const moved=advancePeer(actor,1000/60)
  assert.ok(Math.abs(moved-1/12)<1e-6,'uneven movement on frame '+frame)
 }
 confirm(30)
 assert.ok(advancePeer(actor,100)<1e-6)
 assert.deepEqual(actor.model.position,tiles.at(-1))
}

// A second click extends a route while the logical tile is behind the model.
{
 const actor={x:0,z:0,model:{position:{x:1.6,z:0}},walkRate:1}
 const path=[{x:1,z:0},{x:2,z:0},{x:2,z:1},{x:2,z:2}]
 actor.waypoints=previewRoute(actor,path)
 assert.deepEqual(actor.waypoints,path.slice(1))
 advancePeer(actor,40)
 assert.ok(actor.model.position.x>1.6)
 actor.model.position={x:2,z:.5}
 assert.deepEqual(previewRoute(actor,path),path.slice(2))
 setPeerMotion(actor,{x:18,z:0,preview:'',revision:5,fx:{special:'Charge'}})
 assert.equal(actor.model.position.x,2)
}
