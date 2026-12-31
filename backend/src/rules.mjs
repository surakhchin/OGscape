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
 ['Cinderpeak',39,-33,0x834638,'Dragon · Scales',false],
 ['Westpine',-65,-58,0x477960,'Western trail',false],
 ['Highbank',-39,-58,0x709461,'River meadows',false],
 ['Northford',-13,-58,0x729888,'River crossing',false],
 ['Mistvale',13,-58,0x697d87,'Eastern pines',false],
 ['Ashpass',39,-58,0x976452,'Cinderpeak road',false],
 ['Pickstone',-65,-84,0x93846c,'Mining camp · Forge',false],
 ['Guildstead',-39,-84,0x849967,'Guild hall',false],
 ['Amberfield',-13,-84,0xc4a754,'Grain fields',false],
 ['Cloverlea',13,-84,0x72b354,'Green pasture',false],
 ['Silvercut',39,-84,0x837e86,'Iron · Silver',false],
 ...[
  ['Westwatch','Watchtower',0x899871],['Rosewood','Park · Orchard',0x699750],
  ['Crown Park','North promenade',0x61994f],['East Grove','Park · Pines',0x53885b],['Eastwatch','Watchtower',0x869371],
  ['West Bank','Shared vault',0xb5a883],['Lantern Row','Townhouses',0xaab07b],
  ['Highmere','Fountain square',0xbcb18e],['Bell Lane','Townhouses',0xa6ae79],['East End','East gate',0x949b71],
  ['West End','Cottages',0x9ba371],['Mill Lane','Cottages',0xaca66d],
  ['Southgate','Amberfield road',0xa6ad77],['Market Row','General store',0xbc9d6d],['South Bank','Shared vault',0xb3a585]
 ].map(([name,detail,color],i)=>[name,-65+i%5*26,-162+26*Math.floor(i/5),color,detail,false])
].map(([name,x,z,color,detail,sanctuary])=>({name,x,z,color,detail,sanctuary,depth:z?23:37}))
// Shared centerlines in tile coordinates. Rasterize water only once for pathfinding.
export const riverLine=[[-79,-75],[-73,-70],[-70,-68.5],[-66,-68],[-37,-68],[-24,-67],[-12,-67],
 [-8,-66.5],[-5,-65.4],[-3,-64],[-1.4,-62],[-.4,-60],[0,-59.5],[0,-46],[0,7],[.25,8.5],[1,10],[2.5,11.2],[4,11.8],
 [6,12],[20,12],[22,12.35],[23.5,13],[25,14.5],[26,16.5],[26.5,19],[26.5,21]]
export const crossings=[
 {x:-65,z:-68,vertical:true},{x:-39,z:-68,vertical:true},{x:-13,z:-67,vertical:true},
 {x:0,z:-58,vertical:false},{x:0,z:-33,vertical:false},{x:0,z:0,vertical:false},{x:13,z:12,vertical:true}]
const riverBlocks=new Set()
for(let i=1;i<riverLine.length;i++){
 const [a,b]=riverLine[i-1],[x,z]=riverLine[i],dx=x-a,dz=z-b
 for(let u=Math.floor(a)-1;u<=x+1.5;u++)for(let v=Math.floor(b)-1;v<=z+1.5;v++){
  const t=Math.max(0,Math.min(1,((u-a)*dx+(v-b)*dz)/(dx*dx+dz*dz)))
  if(Math.hypot(u-a-t*dx,v-b-t*dz)<=1.5)riverBlocks.add(key(u,v))
 }
}
for(const c of crossings)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)riverBlocks.delete(key(c.x+i,c.z+j))

export const northPines=[
 [-73,-62],[-71,-61],[-56,-49],[-54,-51],[-47,-62],[-45,-63],[-30,-50],[-22,-51],
 [-19,-62],[6,-65],[8,-64],[9,-62],[20,-50],[22,-52],[31,-63],[46,-49]
]
for(const [x,z] of northPines)blocked.add(key(x,z))

// Northern outposts share their footprints with the room pathfinder.
export const outposts=[[-71,-89],[-39,-90]]
export const northernSites=[
 ['Forge',-68,-87],['Copper',-62,-88],['Copper',-60,-89],['Iron',-58,-89],['Iron',-56,-88],
 ['Iron',31,-88],['Iron',33,-89],['Silver',35,-90],['Silver',37,-91],
 ['Silver',41,-91],['Silver',43,-90],['Iron',45,-89],['Iron',47,-88]
]
for(const x of [-20,-19,-18,-17,-9,-8,-7,-6])northernSites.push(['Grain',x,-88])
export const pastureRails=[[4,-90],[17,-90],[4,-79],[17,-79]]
// The client requests a crossing. Only the current position selects the exit.
export const townGates=[
 {x:-21,z:-3,name:'Alderford'},
 {x:-17,z:-139,name:'Highmere Square'}
]
export function townExit(player){
 const index=townGates.findIndex(g=>rangeDistance(player,g)<=4)
 if(index<0)return null
 const {x,z}=townGates[1-index]
 return {x,z:z+2}
}
// Highmere. Public counters face the road so visitors can use them from outside.
export const cityServices=[
 [-65,-141,'storage','Highmere West Bank'],[39,-115,'storage','Highmere South Bank'],
 [13,-115,'market','Highmere General Store']
]
export const cityHouses=[...cityServices,[-57,-115],[-70,-104],[-45,-115],[-33,-104],
 [-44,-142],[-34,-130],[7,-142],[19,-130],[34,-142],[44,-130]]
export const parkTrees=[]
for(const x of [-57,-45,-34,-24,-18,-8,-2,8,19,31]){
 for(const z of [-168,-156])parkTrees.push([x,z,x<=-18&&x>=-45])
}
export const cityTowers=[[-65,-167],[39,-167]]
export const cityLights=[]
for(const dx of [-5,5])for(const dz of [-5,5])cityLights.push([-13+dx,-136+dz])
for(const x of [-16,-10])for(const z of [-103,-119,-150,-160,-170])cityLights.push([x,z])
export const parkBenches=[-39,-13,13].flatMap(x=>[[x+5,-166],[x-5,-158]])
export const cityBlocks=[...parkBenches.flatMap(([x,z])=>[[x-1,z],[x,z],[x+1,z]]),...parkTrees,...cityLights,...cityServices.map(([x,z])=>[x+1,z+3])]
for(const [x,z] of [[-13,-136],...cityTowers]){
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)cityBlocks.push([x+i,z+j])
}
for(const [x,z] of cityBlocks)blocked.add(key(x,z))
// Each run includes its endpoints. Three-tile gaps line up with the roads.
export const ramparts=[
 [-74,-173,-15,-173],[-11,-173,48,-173],[-74,-99,-15,-99],[-11,-99,48,-99],
 [-74,-173,-74,-138],[-74,-134,-74,-99],[48,-173,48,-138],[48,-134,48,-99],
 [-25,-7,-15,-7],[-11,-7,-2,-7],[-25,-7,-25,-2],[-25,2,-25,19],
 [-2,-7,-2,-2],[-2,2,-2,15],[-25,19,-15,19],[-11,19,0,19],
 [0,19,0,31],[0,35,0,44],[-2,15,11,15],[15,15,22,15],
 [22,15,22,17],[22,17,24,17],[24,17,24,44],[0,44,24,44]
]
export const wallTiles=new Map()
for(const [x,z,endX,endZ] of ramparts){
 for(let i=x;i<=endX;i++)for(let j=z;j<=endZ;j++)wallTiles.set(key(i,j),[i,j])
}
export function island({x,z}){
 if(z<=-97)return lands[23+(z<=-150?0:z<=-124?5:10)+(x<=-52?0:x<=-26?1:x<0?2:x<26?3:4)]
 if(z<=-45)return lands[(z<=-71?18:13)+(x<=-52?0:x<=-26?1:x<0?2:x<26?3:4)]
 if(x<=-52)return lands[z<=-20?11:9]
 if(x>=26)return lands[z<=-20?12:10]
 return lands[(z<=-20?0:z>=20?6:3)+(x<=-26?0:x>=0?2:1)]
}
export const region=p=>island(p).name
// Town services and NPC protection keep their own sanctuary rules.
export const safe=p=>island(p).sanctuary
export const pvpSafe=p=>region(p)==='Alderford'
export const openPvp=(a,b)=>!pvpSafe(a)&&!pvpSafe(b)
export function open(x,z){
 if(blocked.has(key(x,z)))return false
 if(wallTiles.has(key(x,z))||riverBlocks.has(key(x,z)))return false
 return (x>=-51&&x<=25&&Math.abs(z)<=44)||(x>=-76&&x<=50&&z>=-174&&z<=18)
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
export const shieldPower=spec=>3+(spec?.rank||0)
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
export function rollGear(enemy,level,random=Math.random){
  const dragon=enemy.role==='dragon'
  if(!dragon&&(!['duelist','mage','bandit','wraith'].includes(enemy.role)||random()>=.45))return
  const offset=Math.max(0,level-10)
  const rank=dragon?Math.min(7,6+Math.floor(random()*2+offset/10)):
   Math.min(6,1+Math.floor(danger(enemy.spawn||enemy)/2+offset/5+random()*2))
  // Reserve one in four dragon drops for swords, keeping the regular pool intact.
  if(dragon&&random()<.25){
   const swords=['shortsword','longsword','scimitar','two-handed sword']
   return metals[rank-1]+' '+swords[Math.floor(random()*swords.length)]
  }
  const armor=random()<.6
  const pool=Object.values(catalog).filter(s=>s.rank===rank&&(s.category==='Armor')===armor)
  return pool[Math.floor(random()*pool.length)].name
 }
