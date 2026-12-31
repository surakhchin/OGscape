import {multiplayer,setPeerMotion,advancePeer,previewRoute} from './multiplayer.js'
import {clips,swordGrip,motion,collapse,dashPoint} from './motion.js'
import {blocked,key,open,route,canFight,pvpSafe,Duel,distance,weapons,recipes,rangedReach,rangeDistance,orbit,bowModes,blockHouse,pocketFor,pinned,region,spawns,prices,lands,townGates,townExit,cityServices,cityHouses,cityLights,parkTrees,parkBenches,cityTowers,northPines,outposts,northernSites,pastureRails,crossings,riverLine,ramparts,wallTiles,island,buyPrices,threshold,catalog,metals,chargeRange,openPvp,abilities} from './world.js'
const ui=id=>document.getElementById(id)
// A steering finger stays down while a separate finger taps the HUD.
// Track only that tap, ignoring motion and release of the steering finger.
let tapStart=null,lastTap=null
function clearTaps(){tapStart=lastTap=null}
document.addEventListener('touchstart',e=>{
 if(e.target.closest('#stick'))return
 const touches=Array.from(e.touches).filter(t=>!t.target.closest('#stick'))
 if(touches.length!==1||e.target.closest('input,textarea,select,[contenteditable]'))return clearTaps()
 const t=touches[0]
 tapStart={id:t.identifier,x:t.clientX,y:t.clientY,time:e.timeStamp,withStick:e.touches.length>1}
},{capture:true,passive:true})
function tapTouch(e){
 return tapStart&&Array.from(e.changedTouches).find(t=>t.identifier===tapStart.id)
}
document.addEventListener('touchmove',e=>{
 const t=tapTouch(e)
 if(t&&Math.hypot(t.clientX-tapStart.x,t.clientY-tapStart.y)>8)clearTaps()
},{capture:true,passive:true})
document.addEventListener('touchcancel',e=>{if(tapTouch(e))clearTaps()},true)
document.addEventListener('touchend',e=>{
 const t=tapTouch(e)
 if(!t)return
 const {clientX,clientY}=t
 const start=tapStart
 tapStart=null
 if(e.timeStamp-start.time>350||Math.hypot(clientX-start.x,clientY-start.y)>8)return clearTaps()
 const repeat=lastTap&&e.timeStamp-lastTap.time<400&&Math.hypot(clientX-lastTap.x,clientY-lastTap.y)<48
 lastTap={x:clientX,y:clientY,time:e.timeStamp}
 // Secondary touches may never generate a browser click. Supply exactly one.
 if((!repeat&&!start.withStick)||!e.cancelable||e.defaultPrevented)return
 e.preventDefault()
 // The world and stick already act on pointer events.
 if(!e.target.isConnected||e.target.closest('canvas,#stick,button:disabled'))return
 e.target.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,clientX,clientY,view:window}))
},{capture:true,passive:false})
function say(message,tone){
 const log=ui('log')
 const line=document.createElement('div')
 line.textContent=message
 if(tone==='upgrade')line.className='upgrade'
 else if(tone==='warning')line.className='warning'
 else if(tone==='speech'||message.startsWith('You · '))line.className='speech'
 if(!log.children.length)log.textContent=''
 log.append(line)
 if(log.children.length>5)log.children[0].remove()
 log.scrollTop=log.scrollHeight
}
const T=await import('./node_modules/three/build/three.module.js').catch(()=>import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js')).catch(e=>{
 say('Three.js unavailable. Run npm install with internet access and reload.')
 throw e
})
const scene=new T.Scene(), camera=new T.PerspectiveCamera(42,1,.1,150)
const renderer=new T.WebGLRenderer({antialias:true})
document.body.append(renderer.domElement)
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
scene.background=new T.Color(0x91b8b6)
scene.add(new T.HemisphereLight(0xfff6dc,0x858dad,1.8))
const sun=new T.DirectionalLight(0xffedbf,2)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
sun.castShadow=true
sun.position.set(-24,40,18)
scene.add(sun.target)
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-32,right:32,top:32,bottom:-32,far:100})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.normalBias=.025
sun.shadow.bias=-.0002
scene.fog=new T.Fog(0x91b8b6,49,97)
scene.add(sun)
const zoomKey='ogscape.zoom.v1'
let zoom=17
try{
 const saved=Number(localStorage.getItem(zoomKey))
 if(saved>=7&&saved<=58)zoom=saved
}catch{} // Camera controls still work when browser storage is disabled.
function setZoom(value){
 const next=T.MathUtils.clamp(value,7,58)
 if(next===zoom)return
 zoom=next
 try{localStorage.setItem(zoomKey,String(zoom))}catch{}
}
const view={yaw:.36,pitch:.68}
const keys=new Set()
onkeydown=e=>{
 if(e.defaultPrevented||e.target.matches('input,textarea,select,[contenteditable]')||e.metaKey||e.altKey||e.ctrlKey)return
 if(!ui('reconnecting').hidden||ui('crossing').open||ui('resetDialog').open)return
 if(e.key==='Escape'){showSettings(false);if(!arena.active)selectPlayer(null)}
 if(e.key==='Enter'&&e.target.matches('button'))return
 if(e.code==='KeyM'&&!e.repeat){e.preventDefault();return toggleMap()}
 if(ui('atlas').open||ui('chest').open)return
 if(e.key==='Enter'&&!e.repeat){
  e.preventDefault();openChat();return
 }
 const slot=pinned[['Digit1','Digit2','Digit3','Digit4'].indexOf(e.code)]
 const direct={KeyQ:0,KeyE:1,KeyR:2,F1:0,F2:1,F3:2}[e.code]
 if(e.code==='Digit5'){
  e.preventDefault()
  if(!e.repeat)useAction(duel.backpackSlots()[4])
  return
 }
 if(slot||direct!==undefined){
  e.preventDefault()
  if(e.repeat)return
  if(slot)return usePinned(slot)
  return selectTab(tabs[direct].textContent)
 }
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD'].includes(e.code))return
 e.preventDefault()
 keys.add(e.code)
}
onkeyup=e=>keys.delete(e.code)
onblur=()=>{cancelBagTouch();clearTaps();resetTouch();keys.clear();pointer=null;pressedControl=null}
function resize(){
 renderer.setSize(innerWidth,innerHeight)
 camera.aspect=innerWidth/innerHeight
 camera.updateProjectionMatrix()
}
onresize=resize
resize()
renderer.domElement.onwheel=e=>setZoom(zoom+e.deltaY*.018)
const cube=new T.BoxGeometry(),cone=new T.ConeGeometry(.5,1,8),stone=new T.IcosahedronGeometry(.5),materials=new Map()
// Shared, faceted silhouettes with a unit bounding box.
function profile(points){
 return new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),12)
}
const limb=profile([[0,-.5],[.34,-.5],[.45,-.36],[.5,.28],[.41,.45],[0,.5]])
const dome=profile([[0,-.5],[.5,-.5],[.48,-.1],[.39,.2],[.21,.43],[0,.5]])
const oval=new T.SphereGeometry(.5,12,8),band=new T.CylinderGeometry(.5,.5,1,12)
const metal=new Set([0x7792a8,0xdca652,0x889cb4,0x687e94,0x82919e,0xe4faff,0xe9ad43,0xdde9ee,0x587796])
function shape(x,y,z,w,h,d,c,parent=scene,g=cube){
 if(metal.has(c)&&!materials.has(c))materials.set(c,new T.MeshPhongMaterial({color:c,flatShading:true,specular:0x666666,shininess:22}))
 if(!materials.has(c))materials.set(c,new T.MeshLambertMaterial({color:c,flatShading:true}))
 const m=new T.Mesh(g,materials.get(c))
 m.castShadow=parent!==scene||h>.25&&w<10
 m.receiveShadow=true
 m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m)
 return m
}
let seed=34
const rand=()=> (seed=seed*16807%2147483647)/2147483647
// Blend adjacent fields on a shared mesh. Only the river cuts the mainland.
shape(-13,-.23,-65,210,.2,310,0x347f92)
function meadow(x1,x2,z1,z2){
 const width=x2-x1,depth=z2-z1
 const surface=new T.PlaneGeometry(width,depth,width,depth)
 const colors=[],palette=lands.map(l=>new T.Color(l.color))
 for(let row=0;row<=depth;row++)for(let col=0;col<=width;col++){
  const x=x1+col,z=z1+row
  const tint=new T.Color(0)
  let total=0
  for(let i=0;i<lands.length;i++){
   const l=lands[i]
   const dx=(x-l.x+1.4*Math.sin(z*.41))/14,dz=(z-l.z+1.6*Math.sin(x*.3))/17
   if(dx*dx+dz*dz>10)continue
   const weight=Math.exp(-1.65*(dx*dx+dz*dz))
   tint.r+=palette[i].r*weight;tint.g+=palette[i].g*weight;tint.b+=palette[i].b*weight
   total+=weight
  }
  tint.multiplyScalar((.98+.039*Math.sin(x*51.47+z*37.8))/total)
  colors.push(tint.r,tint.g,tint.b)
 }
 surface.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const field=new T.Mesh(surface,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
 field.rotation.x=-Math.PI/2
 field.position.set((x1+x2)/2,0,(z1+z2)/2)
 field.receiveShadow=true;scene.add(field)
}
meadow(-76.5,50.5,-174.5,18.5)
meadow(-51.5,25.5,18.5,44.5)
const cityRoads=[[-76,-136,50,-136],[-13,-174,-13,-96.5],[-65,-110,39,-110],[-65,-162,39,-162]]
for(const x of [-65,-39,13,39])cityRoads.push([x,-162,x,-110])
for(const [x,z,u,v] of cityRoads){
 const width=x===-13||z===-136?3:2.2
 shape((x+u)/2,x===u?.009:.005,(z+v)/2,u-x||width,.017,v-z||width,0xd8b678)
}
// Cross the north bank at the three wooden bridges. Keep the central road
// clear into Highmere through the southern gate.
shape(-13,.005,-84,106,.017,2.4,0xd8b678)
for(const x of [-65,-39,-13,13,39]){
 const start=x===-13?-96.5:-84
 const bridge=crossings.find(c=>c.vertical&&c.x===x&&c.z<-58)
 const road=(a,b)=>shape(x,.009,(a+b)/2,2.4,.017,b-a,0xd8b678)
 if(bridge){road(start,bridge.z-1.5);road(bridge.z+1.5,-58)}
 else road(start,-58)
}
for(const z of [-58,-33,0,33]){
 const west=z<0?-65:z?-39:-70,east=z<0?39:z?13:44
 if(z===33){shape((west+east)/2,.005,z,east-west,.017,2.4,0xd8b678);continue}
 shape((west-1.5)/2,.005,z,-1.5-west,.017,2.4,0xd8b678)
 shape((east+1.5)/2,.005,z,east-1.5,.017,2.4,0xd8b678)
}
for(const x of [-65,-39,-13,13,39])shape(x,.009,-45.75,2.4,.017,26.5,0xd8b678)
for(const x of [-65,39])shape(x,.009,-16.5,2.4,.017,34,0xd8b678)
for(const x of [-39,-13,13])shape(x,.009,0,2.4,.017,68,0xd8b678)
// Offset the centerline along the bisector at each bend so the banks meet.
function riverRibbon(radius,height,color){
 const vertices=[],faces=[]
 const normal=i=>{
  const [x,z]=riverLine[i],[u,v]=riverLine[i+1]
  return new T.Vector2(v-z,x-u).normalize()
 }
 riverLine.forEach(([x,z],i)=>{
  const a=normal(Math.max(0,i-1)),b=normal(Math.min(i,riverLine.length-2))
  const offset=a.clone().add(b).multiplyScalar(radius/(1+a.dot(b)))
  const y=i===riverLine.length-1?-.16:height
  for(const sign of [-1,1])vertices.push(x+sign*offset.x,y,z+sign*offset.y)
  const n=i*2
  if(i)faces.push(n-2,n,n-1,n-1,n,n+1)
 })
 const mesh=new T.BufferGeometry()
 mesh.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 mesh.setIndex(faces)
 mesh.computeVertexNormals()
 const strip=new T.Mesh(mesh,new T.MeshLambertMaterial({color,side:T.DoubleSide}))
 strip.receiveShadow=true
 scene.add(strip)
}
riverRibbon(1.68,.021,0xbfa974)
riverRibbon(1.51,.024,0x549e97)
riverRibbon(1.29,.027,0x347f92)

// Batch the masonry into one instanced draw, including the gatehouse details.
function buildRamparts(){
 const stones=[]
 function block(x,y,z,w,h,d,color){
  stones.push({x,y,z,w,h,d,color})
 }
 const towers=new Set()
 for(const [x,z,u,v] of ramparts){
  towers.add(key(x,z))
  towers.add(key(u,v))
 }
 for(const [x,z] of wallTiles.values()){
  const tower=towers.has(key(x,z))
  const size=tower?1.25:.86,rows=tower?7:4
  block(x,.16,z,size+.12,.32,size+.12,0x555762)
  for(let i=0;i<rows;i++){
   const tone=[0x929094,0xa49f98,0x858590,0x969498][Math.abs(7*x+3*z+5*i)%4]
   block(x,.5+i*.4,z,size,.4,size,tone)
  }
  const top=.3+rows*.4
  block(x,top,z,size+.13,.18,size+.13,0xc1b9aa)
  if(tower){
   for(const dx of [-.47,.47])for(const dz of [-.47,.47])
    block(x+dx,top+.31,z+dz,.43,.45,.43,0xaaa89f)
   for(const side of [-1,1]){
    block(x+side*.63,2.14,z,.035,.65,.16,0x353847)
    block(x,2.14,z+side*.63,.16,.65,.035,0x353847)
   }
  }else block(x,top+.26,z,.6,.37,.6,0xaaa89f)
 }
 for(const [x,z,alongZ] of [[-74,-136,true],[48,-136,true],[-13,-99,false],[-13,-173,false],[-25,0,true],[-2,0,true],[-13,-7,false],[-13,19,false],[0,33,true],[13,15,false]]){
  // A high lintel leaves the road and the player's sightline open.
  const beam=(offset,y,length,h,depth,color)=>block(x+(alongZ?0:offset),y,z+(alongZ?offset:0),
   alongZ?depth:length,h,alongZ?length:depth,color)
  beam(0,2.92,3,.37,.8,0x696974)
  beam(0,3.15,3,.14,.9,0xbeb5a4)
  for(const side of [-1,1]){
   beam(side*1.28,2.62,.42,.3,.79,0x918d86)
   beam(side*1.39,2.39,.23,.18,.78,0xaba69a)
  }
  beam(0,2.95,.54,.59,.96,0xbc8b43)
  beam(0,2.95,.3,.37,1,0x993f37)
 }
 const masonry=new T.InstancedMesh(cube,new T.MeshLambertMaterial(),stones.length)
 const matrix=new T.Matrix4(),tint=new T.Color()
 stones.forEach(({x,y,z,w,h,d,color},i)=>{
  masonry.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z))
  masonry.setColorAt(i,tint.setHex(color))
 })
 masonry.castShadow=masonry.receiveShadow=true
 scene.add(masonry)
}
buildRamparts()
for(const {x,z,vertical} of crossings){
 const deck=new T.Group()
 scene.add(deck);deck.position.set(x,0,z)
 if(vertical)deck.rotation.y=Math.PI/2
 for(let i=-4;i<=4;i++)shape(i*.45,.025,0,.43,.12,3,0x9b6037,deck)
 for(const side of [-1.55,1.55]){
  shape(0,.6,side,4,.13,.13,0x673d2b,deck)
  for(const i of [-1.9,0,1.9])shape(i,.42,side,.21,.95,.21,0x75432b,deck)
 }
}
const picks=[],houses=[]
function interactive(obj,mesh){
 mesh.userData=obj
 mesh.material=mesh.material.clone()
 obj.parts.push(mesh)
 picks.push(mesh)
 return mesh
}
function house(x,z,roofColor=0xa4432c){
 const door={x,z:z+2,kind:'door',parts:[],open:false}
 const roof=new T.Group(),walls=new T.Group()
 scene.add(roof,walls)
 houses.push({x,z,door,roof,walls})
 blockHouse(x,z)
 shape(x,.02,z,4.6,.06,4.6,0xb58451)
 shape(x,.06,z,2,.02,1.45,0x984232)
 for(const side of [-1,1]){
  shape(x+2*side,1,z,.3,2,4.3,0xefd29c,walls)
  shape(x+1.35*side,1,z+2,1.64,2,.25,0xefd29c,walls)
  shape(x+1.35*side,1.13,z+2.14,.69,.8,.1,0x354349,walls)
  shape(x+side*2,2.6,z-1.85,.18,1.4,.18,0x613b2a,roof)
  const slab=shape(x,2.75,z+side*1.2,5.1,.23,2.82,roofColor,roof)
  slab.rotation.x=side*.53
 }
 shape(x,1,z-2,4.3,2,.26,0xefd29c,walls)
 for(const i of [-2,2,-.59,.59])shape(x+i,1,z+2.17,.14,2,.13,0x613b2a,walls)
 shape(x+1.4,3,z-.5,.58,1.75,.58,0x776963,roof)
 const hinge=door.hinge=new T.Group()
 hinge.position.set(x-.51,0,z+2.15);scene.add(hinge)
 interactive(door,shape(.51,.97,0,1.02,1.94,.13,0x80472d,hinge))
 for(const h of [.3,1.65])interactive(door,shape(.51,h,.075,1,.11,.04,0x442820,hinge))
 interactive(door,shape(.83,.94,.12,.15,.15,.15,0xffc25e,hinge,stone))
}
house(-9,-4);house(-16,-4);house(-18,5)
const chests=[]
function chest(x,z,kind){
 const obj={x,z,kind,parts:[]}
 chests.push(obj)
 blocked.add(key(x,z))
 const wood=kind==='market'?0xc07c25:0x75422b
 const piece=(dx,y,dz,w,h,d,color)=>interactive(obj,shape(x+dx,y,z+dz,w,h,d,color))
 piece(0,.35,0,1.12,.6,.78,wood)
 piece(0,.73,0,1.19,.19,.84,wood)
 for(const side of [-.43,.43])piece(side,.45,0,.095,.82,.86,0x44352b)
 piece(0,.57,.445,.2,.24,.06,0xffd267)
 if(kind==='market'){
  for(let i=-1;i<=1;i++)shape(x+i*.22,.92,z,.21,.14,.21,0xffc942,scene,band)
 }
}
chest(-11,2,'market')
for(const h of houses)chest(h.x+1,h.z-1,'storage')
function tree(x,z,fruit){
 if(x===21&&z===14)return // clear the bank beside the east rampart
 blocked.add(key(x,z))
 const obj={x,z,kind:fruit?'apple':'pine',parts:[],ready:0}
 interactive(obj,shape(x,.7,z,.33,1.4,.33,0x72472c,scene,limb))
 if(fruit){
  obj.apples=[]
  interactive(obj,shape(x,1.9,z,2.5,2.5,2.5,0x508331,scene,stone))
  for(const side of [-1,1])interactive(obj,shape(x+side*.6,2.24,z-.18,1.54,1.44,1.61,side>0?0x649638:0x588d31,scene,stone))
  for(const i of [-.7,0,.7]){
   obj.apples.push(interactive(obj,shape(x+i,1.8+rand()*.6,z+.99,.36,.36,.36,0xf33019,scene,oval)))
  }
 }else for(let i=0;i<3;i++)interactive(obj,shape(x,1.3+i*.66,z,2-i*.38,1.8,2-i*.38,i%2?0x276445:0x367653,scene,cone))
}
for(const [x,z] of northPines)tree(x,z,false)
tree(-8,3,true);tree(10,-4,true)
for(let i=0;i<95;i++){
 const x=Math.round(rand()*46-23),z=Math.round(rand()*34-17)
 if(!(z===11&&x<0)&&Math.abs(x-13)>1&&Math.abs(x+13)>1&&!houses.some(h=>Math.abs(x-h.x)<=2&&z>=h.z-2&&z<=h.z+3)&&Math.abs(x)>3&&Math.abs(z)>3&&!blocked.has(key(x,z))&&(x>0||Math.abs(z)>7))tree(x,z,false)
}
for(const [cx,cz] of [[-39,0],[-13,-33],[-13,33]]){
 for(let i=0;i<29;i++){
  const x=cx+Math.round(rand()*20-10),z=cz+Math.round(rand()*20-10)
  if(!open(x,z)||Math.abs(x-cx)<7||Math.abs(z-cz)<3||blocked.has(key(x,z)))continue
  tree(x,z,false)
 }
 for(const side of [-1,1]){
  if(cz<0){
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)blocked.add(key(cx+side*5+i,cz+j))
   shape(cx+side*5,.98,cz,4,2.6,4,0x943c27,scene,new T.ConeGeometry(.5,1,4)).rotation.y=Math.PI/4
  }else if(cz>0){
   for(const dz of [-4,4]){
    blocked.add(key(cx+side*5,cz+dz))
    shape(cx+side*5,1.3,cz+dz,.8,2.7,.8,0x686688,scene,band)
    shape(cx+side*5,3,cz+dz,.9,1.4,.9,0x73edff,scene,stone)
   }
  }else{
   for(const i of [-1,1]){
    for(let n=2;n<=5;n++){
     blocked.add(key(cx+i*n,side*8))
     shape(cx+i*n,.6,side*8,.2,1.2,.2,0x684426)
    }
    shape(cx+i*3.5,.83,side*8,3.4,.15,.15,0x815433)
   }
  }
 }
}
// Keep each island's central crossroads clear for long journeys.
function footprint(x,z,r=0){
 for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++)blocked.add(key(x+i,z+j))
}
function turret(x,z,color,roofColor){
 footprint(x,z,1)
 shape(x,1.95,z,3,3.9,3,color,scene,band)
 for(const y of [.25,3.86])shape(x,y,z,3.35,.37,3.35,0x515467,scene,band)
 for(const side of [-1,1]){
  shape(x,2.5,z+1.49*side,.32,1,.08,0x26333b)
  shape(x+1.49*side,2.5,z,.08,1,.32,0x26333b)
 }
 shape(x,5.34,z,3.95,2.78,3.95,roofColor,scene,cone)
 shape(x,6.87,z,.2,.39,.2,0xe8c26a,scene,stone)
}
function flag(x,z){
 shape(x,2,z,.095,4,.095,0x684931)
 shape(x+.56,3.54,z,1.12,.7,.08,0x9f2734)
 shape(x+.56,3.54,z+.05,.35,.35,.04,0xffd37a).rotation.z=.78
}
function lantern(x,z){
 footprint(x,z)
 shape(x,.72,z,.17,1.45,.17,0x50362c)
 shape(x,1.57,z,.38,.48,.38,0xffc466,scene,band)
 shape(x,1.94,z,.62,.32,.62,0x3b3842,scene,cone)
}
// Dawnwatch: twin towers, crenellated curtain walls and an open gate.
for(const x of [-45,-33]){
 turret(x,-39,0x9497a6,0x364f82)
 for(const i of [2,3,4]){
  const xx=x+(x===-45?i:-i)
  footprint(xx,-39)
  shape(xx,1.45,-39,1,2.9,.76,0x9397a0)
  shape(xx,3.14,-39,.58,.52,.76,0xb9b8b8)
 }
 for(let j=-37;j<=-29;j++){
  if(Math.abs(j+33)<2)continue
  footprint(x,j)
  shape(x,1,j,.76,2,1,0x9397a0)
  shape(x,2.19,j,.78,.4,.57,0xb9b8b8)
 }
 flag(x,-28)
}
shape(-39,2.95,-39,3.1,.52,.8,0x868a96)
shape(-39,.035,-36,2,.04,7,0x963341)
chest(-39,-41,'storage')
for(const x of [-42,-36])lantern(x,-37)
for(const x of [-48,-30])for(const z of [-42,-37,-28,-25])tree(x,z,false)
// Hushwick: broken walls, memorial stones and a cold blue well.
for(const [x,z] of [[6,-40],[17,-41],[19,-29],[6,-27]]){
 for(let i=0;i<5;i++){
  const xx=x+Math.min(i,2),zz=z+Math.max(0,i-2)
  const h=.45+rand()*2.1
  footprint(xx,zz)
  shape(xx,h/2,zz,.94,h,.94,0x787783)
  shape(xx,h+.18,zz,.94,.39,.95,0x96949b,scene,stone)
 }
}
for(const x of [4,6,8,18,20,22])for(const z of [-36,-31]){
 footprint(x,z)
 shape(x,.48,z,.57,.98,.28,0x92909e).rotation.z=(rand()-.5)*.3
 shape(x,.96,z,.56,.33,.29,0x989aaa,scene,oval)
}
footprint(10,-38,1)
shape(10,.47,-38,2.5,.95,2.5,0x515061,scene,band)
shape(10,.96,-38,1.96,.05,1.96,0x6af4e1,scene,band)
for(const i of [-1,1])shape(10+i*.52,1.55,-38,.23,.66,.23,0x81ffdf,scene,stone)
// Reedmire: shallow pools, reed beds and apple trees.
for(const [x,z] of [[-46,26],[-43,29],[-34,38],[-46,40],[-31,27]]){
 footprint(x,z,1)
 shape(x,.03,z,3.5,.08,3.42,0x32695e,scene,band)
 for(let i=0;i<7;i++){
  const angle=i*.91
  shape(x+Math.cos(angle)*1.39,.39,z+Math.sin(angle)*1.39,.16,.82+rand()*.6,.16,0xbbac52,scene,cone).rotation.z=Math.sin(angle)*.22
 }
 for(const dx of [-.5,.4])shape(x+dx,.082,z+dx,.52,.025,.49,0x8eb05b,scene,band)
}
for(const x of [-48,-31])for(const z of [24,30,37,42])tree(x,z,z===30)
// Copper Kettle: a working inn, guest cottage and outdoor tables.
house(8,27);house(20,39)
function innTable(x,z){
 const obj={kind:'rest',x,z,parts:[]}
 footprint(x,z)
 interactive(obj,shape(x,.39,z,.41,.76,.41,0x573525,scene,band))
 interactive(obj,shape(x,.8,z,1.59,.17,1.59,0xa8612e,scene,band))
 interactive(obj,shape(x,1.03,z,.7,.29,.47,0xffc568,scene,oval))
 for(const side of [-1,1])interactive(obj,shape(x+side*.47,1.1,z,.22,.43,.22,0xcc7142,scene,band))
 return obj
}
const innDestination=innTable(8,31);innTable(17,36);innTable(9,27)
chest(21,38,'storage')
for(const [x,z] of [[6,30],[10,30],[17,41],[22,41]])lantern(x,z)
for(const x of [5,19,22])tree(x,24,true)
for(const x of [5,8,11])tree(x,42,false)
// Spellfen's observatory and the market roofs.
turret(-19,40,0x6b6493,0x433278)
turret(-7,40,0x6b6493,0x433278)
for(const x of [-19,-7])shape(x,7.63,40,.83,1.55,.83,0x7edcfb,scene,stone)
for(const x of [-20,-6]){
 for(let i=-2;i<=2;i++){
  footprint(x+i,11)
  shape(x+i,2.28,11,.99,.17,2.6,i%2?0xf3d79e:0x9e382b).rotation.x=.13
  shape(x+i,.54,11,.97,1.08,.97,0x8b572b)
 }
 for(const i of [-2,2])shape(x+i,1.16,11,.14,2.32,.14,0x543822)
}

// Briarwood orchard and Sunfall's sandstone training ground.
for(const side of [-1,1]){
 for(const x of [-73,-69,-65,-61,-57]){
  tree(x,side*10,true)
  tree(x+1,side*15,false)
 }
 for(const x of [31,35,39,43,47]){
  const z=side*9
  footprint(x,z)
  shape(x,1.45,z,.83,2.9,.83,0xc5814d,scene,band)
  for(const y of [.2,2.9])shape(x,y,z,1.22,.38,1.22,0xffd490,scene,band)
 }
 flag(30,side*3);flag(48,side*3)
}
for(const x of [-74,-56])for(const z of [-5,5]){
 footprint(x,z)
 shape(x,.55,z,.9,1.1,.9,0x894b29,scene,band)
 for(const y of [.16,.9])shape(x,y,z,.95,.1,.95,0x493832,scene,band)
 shape(x,1.13,z,.76,.28,.76,0xc63929,scene,stone)
}
for(let i=0;i<18;i++){
 const angle=i*Math.PI/9
 shape(39+Math.cos(angle)*6,.026,Math.sin(angle)*6,1.4,.05,.6,0xeaca93).rotation.y=-angle+Math.PI/2
}
for(let i=0;i<460;i++){
 const x=rand()*48-24,z=rand()*36-18
 if(Math.abs(x)>2&&Math.abs(z)>1.6&&open(Math.round(x),Math.round(z)))shape(x,.06,z,.12,.16,.12,rand()<.25?0xffda73:0x608843,scene,cone)
}
const sites=[]
function site(job,x,z,title){
 const obj={kind:'work',job,x,z,title,parts:[]}
 sites.push(obj)
 footprint(x,z)
 const part=(dx,y,dz,w,h,d,color,g)=>interactive(obj,shape(x+dx,y,z+dz,w,h,d,color,scene,g))
 if(job==='Grain'){
  part(0,.04,0,1,.08,1,0x794b2c)
  for(const dx of [-.31,0,.31])for(const dz of [-.31,0,.31]){
   part(dx,.4,dz,.05,.8,.05,0xd59b39)
   part(dx,.85+dx*.28,dz,.16,.48,.17,0xffda6c,oval).rotation.z=-dx
  }
 }else if(job==='Forge'||job==='Oven'){
  part(0,.58,0,1.45,1.16,1.45,0x604b42,band)
  part(0,1.15,0,1.48,.92,1.48,job==='Forge'?0x43404b:0xad5331,dome)
  part(0,1.8,-.21,.54,1,.54,0x433b3b,band)
  for(const side of [-1,1]){
   part(0,.58,.69*side,.86,.83,.16,0x291e23,dome)
   part(0,.45,.78*side,.61,.5,.12,0xff8029,dome)
   part(0,.38,.84*side,.26,.34,.1,0xffde6a,cone)
  }
 }else{
  part(0,.42,0,1.56,1.22,1.38,0x504e56,stone)
  for(const dx of [-.38,0,.38])part(dx,.92-Math.abs(dx)*.44,.18,.48,.94,.48,
   {Copper:0xe37c4c,Iron:0x91afbe,Silver:0xe4faff}[job],stone).rotation.z=-dx
 }
 return obj
}
const copper=site('Copper',-8,5,'Mine copper · Mining 10')
const forge=site('Forge',-6,5,'Smelt your best ore')
for(const [x,z] of [[-10,6],[-9,7],[-6,8],[-4,7]])site('Copper',x,z,'Mine copper · Mining 10')
const iron=site('Iron',-63,-35,'Mine iron · Mining 11')
site('Silver',-67,-35,'Mine silver · Mining 13')
site('Forge',-65,-36,'Smelt your best ore')
// Highmere's public counters share the existing vault and market interfaces.
for(const [x,z,kind] of cityHouses)house(x,z,kind==='storage'?0x29486c:kind?0x267067:0x97472f)
const counters=cityServices.map(([x,z,kind,title])=>{
 chest(x+1,z+3,kind)
 const counter=chests.at(-1)
 counter.title=title
 for(let i=-2;i<=2;i++){
  const color=i%2?0xfbe5b3:kind==='market'?0x258477:0x355883
  shape(x+i*.87,2.25,z+2.74,.88,.14,1.45,color).rotation.x=.22
  shape(x+i*.87,1.98,z+3.43,.88,.27,.08,color)
 }
 return counter
})
const marked=[...counters,chests[0],copper,forge,iron,sites.find(p=>p.job==='Silver')]
for(const obj of marked){
 const label=obj.tag=document.createElement('button')
 label.className='siteLabel'
 label.textContent=obj.title||'Alderford Market'
 label.onclick=()=>walkTo(obj,obj)
 document.body.append(label)
}
const oven=site('Oven',-41,-11,'Bake apple pie · Grain + apple')
for(let x=-36;x<=-33;x++)for(let z=-13;z<=-12;z++)site('Grain',x,z,'Harvest grain')
for(const cx of [-65,39]){
 for(let i=0;i<32;i++){
  const a=i*Math.PI/16,x=Math.round(cx+10*Math.cos(a)),z=Math.round(-33+8*Math.sin(a))
  if(Math.abs(x-cx)<2||Math.abs(z+33)<2)continue
  footprint(x,z)
  const h=1.4+rand()*4
  shape(x,h*.31,z,2.6,h,2.4,cx>0?0x49313c:0x565963,scene,stone)
  shape(x,h*.69,z,.68,h*.48,.64,cx>0?0xff642a:0xb2cad1,scene,cone)
 }
}
for(let i=0;i<12;i++){
 const a=i*Math.PI/6
 shape(42+3*Math.cos(a),.04,-35+3*Math.sin(a),1.4,.08,.25,0xe88938).rotation.y=-a-Math.PI/2
}
for(const [x,z] of outposts)house(x,z,x===-39?0x31526d:0x885434)
for(const x of [-41,-37])flag(x,-87)
shape(-39,.013,-86,2,.02,3,0xb69970)
shape(-39,2.18,-87.8,.66,.66,.12,0xf5c566).rotation.z=Math.PI/4
const workTitles={Copper:'Mine copper · Mining 10',Iron:'Mine iron · Mining 11',Silver:'Mine silver · Mining 13',Forge:'Smelt your best ore',Grain:'Harvest grain'}
for(const [job,x,z] of northernSites)site(job,x,z,workTitles[job])
for(const [x,z] of pastureRails){
 for(const dx of [0,2.5,5])shape(x+dx,.54,z,.19,1.08,.19,0x725139)
 for(const y of [.38,.85])shape(x+2.5,y,z,5.16,.13,.12,0xb58c56)
}
// The processional road opens into a plaza with room around the basin.
for(const [x,z] of cityTowers)turret(x,z,0x91929e,0x304972)
for(const [x,z] of cityLights)lantern(x,z)
for(const [x,z,fruit] of parkTrees)tree(x,z,fruit)
// Two parallel garden walks join the north-south avenues.
for(const z of [-165,-159])shape(-13,.019,z,52,.015,1.25,0xceb37a)
for(const [x,z] of parkBenches){
 const side=z<-162?-1:1
 for(const dx of [-.95,.95])shape(x+dx,.26,z,.16,.52,.55,0x434653)
 shape(x,.54,z,2.65,.14,.68,0xac6739)
 shape(x,.88,z+.32*side,2.65,.48,.12,0x895032)
}
const fountain=new T.Group()
fountain.position.set(-13,0,-136)
scene.add(fountain)
function tier(y,w,h,color){
 return shape(0,y,0,w,h,w,color,fountain,band)
}
tier(.017,12,.015,0xa89277)
tier(.03,11.3,.02,0xdec9a4)
tier(.047,8,.012,0xc7b599)
tier(.14,3.8,.2,0x777986)
tier(.42,3.44,.47,0xddd1b4)
tier(.67,3.1,.06,0x46bdc8)
tier(1.12,.69,.94,0x878b9b)
tier(1.59,1.85,.21,0xefe0b6)
tier(1.71,1.62,.05,0x5ad4de)
tier(1.96,.36,.5,0x8a91a1)
shape(0,2.31,0,.54,.54,.54,0xf6bf55,fountain,stone)
const streamMaterial=new T.MeshBasicMaterial({color:0x9feff4})
const arc=new T.TubeGeometry(new T.QuadraticBezierCurve3(
 new T.Vector3(.16,2.1,0),new T.Vector3(1.45,2.62,0),new T.Vector3(1.39,.68,0)),12,.046,5,false)
for(let i=0;i<8;i++){
 const jet=new T.Mesh(arc,streamMaterial)
 jet.rotation.y=i*Math.PI/4
 fountain.add(jet)
}
// Tailored clothing and a narrower jaw keep the silhouette readable at game scale.
const tunic=profile([[0,-.5],[.44,-.49],[.38,-.3],[.39,-.12],[.49,.19],[.5,.32],[.38,.45],[.19,.5],[0,.5]])
const skirt=profile([[0,-.5],[.5,-.48],[.45,.06],[.39,.5],[0,.5]])
const jaw=profile([[0,-.5],[.29,-.45],[.44,-.22],[.5,.1],[.44,.36],[0,.5]])
const boot=profile([[0,-.5],[.45,-.48],[.5,-.2],[.44,.19],[.28,.48],[0,.5]])
function actor(x,color,pickable=true){
 const model=new T.Group(),body=new T.Group(),waist=new T.Group(),head=new T.Group()
 scene.add(model);model.add(waist);waist.add(body);body.add(head)
 model.position.set(x,.1,0)
 waist.position.y=.9;body.position.y=-.9;head.position.y=1.62
 const a={x,z:0,hp:20,model,body,head,waist,arms:[],elbows:[],legs:[],knees:[],stride:0,moving:0,heading:0,start:-1000,hurt:-1000}
 function part(parent,x,y,z,w,h,d,c,g=limb){
  const m=shape(x,y,z,w,h,d,c,parent,g)
  if(pickable){m.userData=a;picks.push(m)}return m
 }
 const dark=x<0?0x203955:0x562932,leather=0x523728,trim=0xc29454
 part(body,0,1.143,0,.555,.575,.37,color,tunic)
 part(body,0,.815,0,.535,.26,.405,color,skirt)
 part(body,0,.704,0,.54,.034,.41,dark,band)
 part(body,0,.924,0,.482,.096,.365,leather,band)
 part(body,0,.924,.185,.105,.072,.026,trim,cube)
 part(body,-.226,.89,.085,.128,.146,.15,0x795134,limb)
 part(body,0,1.178,.171,.067,.51,.038,leather,cube).rotation.z=-.62
 part(body,.106,1.33,.187,.085,.085,.029,trim,band).rotation.x=Math.PI/2
 // Cowl, inset face, brow and folded scarf.
 part(body,0,1.416,-.02,.485,.134,.416,dark,skirt)
 part(head,0,.016,-.047,.418,.473,.421,dark,oval)
 part(head,0,.115,-.015,.417,.265,.437,dark,dome)
 part(head,0,-.025,.066,.32,.36,.301,0xd49a70,jaw)
 part(head,0,-.136,.04,.377,.146,.387,dark,skirt)
 part(head,0,.048,.045,.39,.04,.392,dark,band)
 for(const i of [-1,1]){
  part(head,i*.064,-.002,.203,.042,.022,.013,0x282125,cube)
  part(head,i*.071,.023,.199,.082,.017,.018,0x3c2820,cube).rotation.z=i*.12
  part(head,i*.161,-.019,.079,.057,.249,.197,dark,limb)
  const arm=new T.Group(),elbow=new T.Group(),leg=new T.Group(),knee=new T.Group()
  body.add(arm);arm.add(elbow);model.add(leg);leg.add(knee)
  a.arms.push(arm);a.elbows.push(elbow);a.legs.push(leg);a.knees.push(knee)
  arm.position.set(i*.279,1.339,0);elbow.position.y=-.292
  part(arm,0,-.127,0,.169,.355,.19,color)
  part(arm,0,-.02,0,.209,.168,.246,leather,dome)
  part(arm,0,-.102,0,.213,.029,.25,trim,band)
  part(elbow,0,-.105,0,.144,.295,.158,leather)
  part(elbow,0,-.221,0,.136,.048,.151,trim,band)
  part(elbow,0,-.3,0,.14,.163,.167,0x372a22)
  leg.position.set(i*.117,.82,0);knee.position.y=-.39
  part(leg,0,-.18,0,.209,.45,.245,0x333b48)
  part(knee,0,-.152,0,.176,.39,.205,0x463124)
  part(knee,0,-.088,0,.196,.063,.219,leather,band)
  part(knee,0,-.348,.052,.187,.165,.311,0x362720,boot)
 }
 a.blade=new T.Group();a.elbows[0].add(a.blade)
 shape(0,-.30,.49,.1,.07,.83,0xdde9ee,a.blade)
 shape(0,-.30,.13,.34,.09,.09,0xe9ad43,a.blade)
 a.splat=document.createElement('div');a.splat.className='splat';document.body.append(a.splat)
 return a
}
const hero=actor(-5,0x285ad0)
function makeEnemy([name,role,x,z,hp]){
 const a=actor(x,({Fern:0x31794f,Pike:0x784359,Sol:0xd17d23,Rhea:0x41548c})[name]??(role==='wraith'?0x517886:role==='mage'?0x7143bb:role==='bandit'?0x704027:0xaf2824))
 Object.assign(a,{name,role,x,z,hp,spawn:{x,z,hp}})
 a.model.position.set(x,.1,z)
 a.label=document.createElement('div')
 a.label.className='enemyTag';a.label.hidden=true;document.body.append(a.label)
 if(name==='Pike'){
  const curve=new T.CatmullRomCurve3([-1,0,1].map(t=>new T.Vector3(0,t*.69,.21-.3*t*t)))
  shape(0,-.26,0,1,1,1,0xca9049,a.elbows[0],new T.TubeGeometry(curve,14,.045,6,false))
  shape(0,-.26,-.09,.02,1.38,.02,0xffedc9,a.elbows[0])
 }
 if(role==='wraith'){
  for(const leg of a.legs)leg.visible=false
  shape(0,.66,0,.88,1.19,.76,0x34485c,a.body,skirt)
  shape(0,1.64,.22,.38,.26,.17,0x102332,a.body,oval)
  for(const side of [-1,1])shape(side*.071,1.65,.31,.065,.045,.04,0x70ffee,a.body,oval)
 }else if(role==='mage'){
  shape(0,.29,0,.72,.71,.72,0x6444b4,a.head,cone)
  shape(0,.04,0,.86,.08,.86,0x493277,a.head,band)
  shape(0,-.05,0,.065,1.75,.065,0x654129,a.elbows[0],band)
  shape(0,.86,0,.27,.37,.27,0x59eaff,a.elbows[0],stone)
  shape(0,.6,0,.77,.75,.59,0x593693,a.body,skirt)
 }else if(role==='bandit'){
  shape(0,.063,0,.46,.12,.49,0xa32222,a.head,band)
 }else if(role==='dragon'||role==='chicken'){
  for(let i=picks.length-1;i>=0;i--)if(picks[i].userData===a)picks.splice(i,1)
  a.model.clear()
  const b=a.body=new T.Group(),large=role==='dragon',skin=large?0x982e28:0xfff4d2
  a.model.add(b)
  a.legs=[];a.wings=[]
  if(!large)b.scale.setScalar(.43)
  shape(0,1.1,0,1.76,1.55,large?2.7:1.9,skin,b,oval)
  shape(0,1.73,.92,.92,1.76,.93,skin,b,oval).rotation.x=.48
  shape(0,2.35,1.32,1.04,.92,1.1,skin,b,oval)
  shape(0,2.19,1.93,large?.85:.42,.45,.83,large?0x6c2327:0xffa327,b,stone)
  if(!large)shape(0,2.87,1.34,.29,.52,.71,0xe22c21,b,oval)
  else for(let i=0;i<7;i++){
   const r=1-i*.12
   shape(0,1-i*.063,-1-i*.36,r,r,.89,skin,b,oval)
   shape(0,1+r*.6-i*.063,-1-i*.36,.27,r*.65,.32,0xf4b448,b,cone)
  }
  for(const side of [-1,1]){
   shape(side*.38,2.47,1.62,.17,.19,.18,large?0xffdc36:0x242022,b,oval)
   const wing=new T.Group();b.add(wing);a.wings.push(wing)
   wing.position.set(side*.59,1.59,0)
   if(large){
    shape(side*.39,2.89,1,.32,1,.34,0xffd794,b,cone).rotation.x=-.56
    for(let j=0;j<3;j++){
     shape(side*(1.3-j*.21),0,-j*.62,2.95-j*.39,.16,1.22,0xb3432c,wing,stone)
     shape(side*(1.3-j*.21),.09,-j*.62+.31,2.95-j*.39,.13,.14,0x522837,wing,cube)
    }
   }else shape(side*.3,-.45,0,.43,.98,1.25,0xe8cda2,wing,oval)
   for(const end of large?[-1,1]:[0]){
    const leg=new T.Group();b.add(leg);a.legs.push(leg)
    leg.position.set(side*.51,.87,end*.68)
    shape(0,-.38,0,large?.49:.16,.94,.49,large?0x602230:0xffa830,leg,limb)
    shape(0,-.78,.16,.46,.24,.69,0xe8a549,leg,stone)
   }
  }
 }else if(role==='hog'){
  // Replace the humanoid rig with a four-legged boar.
  for(let i=picks.length-1;i>=0;i--)if(picks[i].userData===a)picks.splice(i,1)
  a.model.clear()
  const body=a.body=new T.Group()
  a.model.add(body)
  shape(0,.57,0,.96,.89,1.38,0x784733,body,oval)
  shape(0,.56,.63,.74,.74,.78,0x633929,body,oval)
  shape(0,.45,1,.43,.27,.22,0xc78675,body,oval)
  a.legs=[]
  for(const side of [-1,1]){
   shape(side*.105,.47,1.1,.065,.075,.04,0x32211e,body,oval)
   shape(side*.22,.67,.909,.082,.088,.07,0x19130d,body,oval)
   shape(side*.24,.94,.55,.24,.29,.22,0x583425,body,cone).rotation.z=-side*.45
   shape(side*.27,.42,.94,.105,.27,.1,0xffedbb,body,cone).rotation.z=-side*.35
   for(const end of [-1,1]){
    const leg=new T.Group();body.add(leg);a.legs.push(leg)
    leg.position.set(side*.27,.43,end*.4)
    shape(0,-.21,0,.21,.44,.22,0x43271e,leg,limb)
   }
  }
 }
 return a
}
const enemies=spawns.map(makeEnemy)
let bot=enemies[0]
const marker=new T.Group()
scene.add(marker);marker.visible=false
const gold=new T.MeshBasicMaterial({color:0xffe054,depthTest:false})
const outline=new T.MeshBasicMaterial({color:0x663917,depthTest:false})
for(const angle of [-Math.PI/4,Math.PI/4]){
 for(const mat of [outline,gold]){
  const bar=new T.Mesh(cube,mat)
  bar.scale.set(mat===gold?.84:.94,.025,mat===gold?.115:.21)
  bar.rotation.y=angle;bar.renderOrder=mat===gold?12:11;marker.add(bar)
 }
}
let clicked=0
// Share immutable geometry. Each player owns its pose and tinted materials.
const kitGeometry={}
function createKit(owner){
 const gear={},strings=[]
 for(const name of [...weapons,'Shield']){
  const group=gear[name]=new T.Group()
  owner.elbows[name==='Shield'?1:0].add(group)
  group.position.y=-.30
  if(name==='Shield'){
   shape(.14,.05,0,.81,.09,.81,0xdca652,group,band).rotation.z=Math.PI/2
   shape(.19,.05,0,.14,.72,.72,0x587796,group,oval)
   shape(.26,.05,0,.13,.22,.22,0xdca652,group,oval)
  }else if(name==='Staff'){
   shape(0,.38,.12,.09,1.75,.09,0xa56939,group,band)
   shape(0,1.32,.12,.34,.34,.34,0x54dffb,group,stone)
  }else if(name==='Bow'){
   const curve=new T.CatmullRomCurve3([-1,-.65,0,.65,1].map(t=>new T.Vector3(0,t*.64,.17-.29*t*t)))
   shape(0,0,0,1,1,1,0xd29348,group,kitGeometry.bow??=new T.TubeGeometry(curve,14,.042,6,false))
   for(const i of [-1,1])strings.push(shape(0,i*.32,-.12,.025,.64,.025,0xf0e9d8,group))
  }else{
   shape(0,0,.54,.12,.075,.91,0xe4faff,group)
   shape(0,0,.12,.37,.1,.1,0xe9ad43,group)
  }
 }
 const helm=new T.Group(),cloak=new T.Group()
 owner.head.add(helm);owner.body.add(cloak)
 shape(0,.156,-.018,.47,.232,.51,0x7792a8,helm,dome)
 shape(0,.067,-.018,.475,.04,.522,0xdca652,helm,band)
 shape(0,.265,-.04,.047,.094,.374,0x96392a,helm,oval)
 cloak.position.set(0,1.38,-.2)
 shape(0,-.51,0,.64,1.02,.094,0x7f2942,cloak,skirt)
 shape(0,-1,0,.646,.035,.098,0xe7b963,cloak,band)
 const worn={
  Mail:[shape(0,1.158,0,.59,.533,.421,0x889cb4,owner.body,tunic)],
  Greaves:owner.legs.map(leg=>shape(0,-.235,0,.229,.38,.262,0x687e94,leg,limb)),
  Boots:owner.knees.map(knee=>shape(0,-.34,.05,.218,.203,.343,0x321d16,knee,boot))
 }
 // Isolate fitted metal colors from shared terrain and NPC materials.
 const blade=gear['Steel sword'].children[0]
 // A flared, swept blade with a bright cutting edge on both faces.
 const scimitar=new T.Group()
 gear['Steel sword'].add(scimitar)
 function sweptBlade(points,depth,color){
  const contour=new T.Shape(points.map(([x,z])=>new T.Vector2(x,z)))
  const geometry=kitGeometry[depth]??=new T.ExtrudeGeometry(contour,{depth,bevelEnabled:false})
  const mesh=shape(0,depth/2,0,1,1,1,color,scimitar,geometry)
  mesh.rotation.x=Math.PI/2
  return mesh
 }
 const spine=[[-.055,.14],[-.052,.38],[-.025,.58],[.03,.77],[.125,.93],[.26,1.06],[.41,1.14]]
 const scimitarMetal=sweptBlade([...spine,[.29,.95],[.248,.8],[.235,.68],[.153,.53],[.085,.34],[.055,.14]],.064,0xe4faff)
 sweptBlade([...spine,[.136,.897],[.064,.75],[.008,.568],[-.026,.37],[-.04,.14]],.069,0xffefd3)
 shape(0,0,-.035,.074,.072,.29,0x532c24,scimitar)
 shape(0,0,-.185,.12,.112,.112,0xe9ad43,scimitar,stone)
 shape(0,0,.127,.16,.125,.15,0xe9ad43,scimitar,stone)
 const axeHead=shape(0,0,.84,.56,.14,.44,0xcedae5,gear['Steel sword'],stone)
 // Both hands follow a common grip in torso space.
 const twoHander=new T.Group()
 owner.body.add(twoHander)
 twoHander.visible=false
 const swordSteel=[
  shape(0,.665,0,.272,.86,.106,0xe4faff,twoHander,kitGeometry.steel??=new T.CylinderGeometry(.32,.5,1,4)),
  shape(0,1.195,0,.174,.20,.068,0xe4faff,twoHander,kitGeometry.tip??=new T.ConeGeometry(.5,1,4))
 ]
 shape(0,0,0,.072,.44,.072,0x492a24,twoHander,band)
 for(let i=-3;i<=3;i++)shape(0,i*.056,0,.078,.012,.078,0x975739,twoHander,band)
 shape(0,-.235,0,.125,.15,.125,0xe9ad43,twoHander,stone)
 shape(0,.222,0,.29,.085,.095,0xe9ad43,twoHander)
 for(const side of [-1,1]){
  shape(side*.214,.19,0,.19,.057,.074,0xdca652,twoHander).rotation.z=-side*.34
  shape(side*.302,.159,0,.077,.086,.084,0xe9ad43,twoHander,stone)
  shape(0,.602,side*.045,.026,.68,.012,0x587796,twoHander)
 }
 shape(0,.24,0,.14,.17,.134,0x587796,twoHander,stone)
 function poseTwoHander(clip,elapsed,walk){
  const [pitch,angle,height,z]=swordGrip(clip,elapsed)
  const lean=angle+.045*walk
  const y=height+.016*Math.abs(walk)
  twoHander.rotation.set(pitch,0,lean)
  twoHander.position.set(0,y,z)
  // Solve each arm from the shoulder to its own point on the handle.
  for(let i=0;i<2;i++){
   const arm=owner.arms[i],offset=i?-.09:.09
   const dx=-offset*Math.sin(lean)-arm.position.x
   const dy=y+offset*Math.cos(lean)*Math.cos(pitch)-arm.position.y
   const dz=z+offset*Math.cos(lean)*Math.sin(pitch)
   reachHand(owner,i,dx,dy,dz)
  }
 }
 const tinted={
  ...worn,Helm:[helm.children[0]],Shield:[gear.Shield.children[1]],
  'Steel sword':[blade,axeHead,scimitarMetal,...swordSteel],Staff:[gear.Staff.children[1]],Bow:[gear.Bow.children[0]]
 }
 for(const meshes of Object.values(tinted))for(const mesh of meshes){
  mesh.material=mesh.material.clone()
  mesh.baseTint=mesh.material.color.getHex()
 }
 function updateKit(duel){
  for(const [slot,meshes] of Object.entries(tinted)){
   const spec=catalog[duel.fitted[slot]]
   for(const mesh of meshes)mesh.material.color.set(spec?.color??mesh.baseTint)
  }
  const type=catalog[duel.fitted['Steel sword']]?.type
  scimitar.visible=type==='scimitar'
  blade.visible=!scimitar.visible
  axeHead.visible=type==='axe'
  blade.scale.x=axeHead.visible?.07:.12
  blade.scale.z=({shortsword:.67,longsword:1.12})[type]||.91
  blade.position.z=.09+blade.scale.z/2
  gear.Bow.scale.y=({shortbow:.8,longbow:1.32})[catalog[duel.fitted.Bow]?.type]||1
 }
 // Starfire is a magical ranged item with a separate shoulder pose.
 const launcher=new T.Group()
 owner.body.add(launcher)
 for(const [z,width,length,color] of [[0,.49,1.56,0x304154],[-.71,.59,.24,0x85472e],[.72,.63,.32,0xd28a35],[.9,.51,.08,0x1e2330],[.95,.33,.05,0xffbe43]]){
  shape(0,0,z,width,length,width,color,launcher,band).rotation.x=Math.PI/2
 }
 for(const z of [-.48,.27,.53])shape(0,0,z,.54,.085,.54,0x5eeaff,launcher,band).rotation.x=Math.PI/2
 shape(-.24,0,.02,.14,.26,.28,0xff9a28,launcher,stone)
 function dispose(){
  for(const meshes of Object.values(tinted))for(const mesh of meshes)mesh.material.dispose()
 }
 return {gear,strings,worn,helm,cloak,twoHander,launcher,poseTwoHander,updateKit,dispose}
}
hero.kit=createKit(hero)
const bursts=[]
function starBurst(at,now){
 const burst=new T.Group()
 burst.position.copy(at)
 for(let i=0;i<14;i++){
  const a=i*2.4,y=(i-6.5)/7,r=Math.sqrt(1-y*y)
  shape(Math.cos(a)*r,y,Math.sin(a)*r,.4,.4,.4,i%2?0xff7927:0xffea75,burst,stone)
 }
 scene.add(burst)
 bursts.push({burst,now})
}
const effects=[],v=new T.Vector3()
function face(a,b){a.heading=Math.atan2(b.x-a.x,b.z-a.z)}
function aimAt(end,target){
 end.copy(target.model.position)
 end.y+=target.selectionVolume?.position.y??1
}
function animate(a,b,kind,damage,maximum,absorbed,special,remote){
 const now=performance.now()
 face(a,b);a.start=now;a.kind=kind
 const melee=kind==='Melee'
 const bow=kind==='Bow'
 const rocket=bow&&(remote?remote.rocket:a===hero&&duel.launching)
 const style=a!==hero?(bow?remote?.style||'Accurate':'Controlled'):bow?duel.bowMode:duel.style
 a.clip=melee||bow?kind+':'+style:kind
 if(a===hero&&melee&&!duel.weapon){
  a.clip=['Fist:Jab','Fist:Hook','Fist:Uppercut'][a.punchIndex||0]
  a.punchIndex=((a.punchIndex||0)+1)%3
 }
 if(a===hero&&!remote)hero.attackEvent={clip:a.clip,at:now}
 const release=clips[a.clip][1]
 const charging=special==='Charge'&&a.dash
 if(charging)a.start=a.dash.start+a.dash.duration-release
 const obj=melee?null:new T.Group()
 if(obj){
  scene.add(obj);obj.visible=false
  if(rocket){
   shape(0,0,0,.39,.39,.83,0xff632d,obj,oval)
   shape(0,0,.4,.34,.46,.34,0xffdf68,obj,cone).rotation.x=Math.PI/2
   shape(0,0,-.61,.29,.89,.29,0x62edff,obj,cone).rotation.x=-Math.PI/2
  }else if(bow){
   for(const angle of [0,Math.PI/2]){
    const spark=shape(0,0,0,.17,.59,.17,0x5aff66,obj,stone)
    spark.rotation.z=angle
   }
   shape(0,0,0,.21,.21,.21,0xeeff94,obj,stone)
  }else{
   shape(0,0,0,.4,.4,.4,{Bolt:0xff2920,Root:0x269aff,Weaken:0x655aff,Frost:0x70eeff,Ember:0xff6900,Drain:0xcb42ce}[kind],obj,stone)
   shape(-.06,.11,.09,.13,.13,.13,0xddeeff,obj,stone)
   const tint={Bolt:0xffbf76,Root:0x92e6ff,Weaken:0xc99cff,Frost:0xe6ffff,Ember:0xffd745,Drain:0xff8cc8}[kind]
   for(let i=0;i<5;i++){
    const theta=i*Math.PI*2/5
    const radius=kind==='Bolt'?.18:.29
    const shard=shape(Math.cos(theta)*radius,Math.sin(theta)*radius,0,.085,kind==='Frost'?.43:.15,.1,tint,obj,stone)
    shard.rotation.z=theta-Math.PI/2
   }
  }
 }
 const origin=a.model.position.clone()
 const end=b.model.position.clone()
 origin.y+=rocket?1.52:a.role==='dragon'?2.25:1.1
 aimAt(end,b)
 const height=rocket?.33:bow?({'Rapid fire':.1,Accurate:.22,'Long range':1.85})[style]:({Root:-.78,Ember:1.15,Drain:.62,Bolt:.1})[kind]??.45
 const empowered=special==='Empower'
 if(empowered&&obj)obj.scale.setScalar(1.8)
 const start=now+(melee?0:release)+(special==='Double Tap'?190:0)
 const duration=charging?a.dash.duration:melee?release:rocket?560:bow?(style==='Long range'?510:280):420
 if(b!==hero&&!duel.shared&&damage>=b.hp)b.fallAt=start+duration
 effects.push({obj,rocket,life:b.life,start,origin,end,b,damage,maximum,absorbed,special,kind,height,duration})

}
const duel=new Duel(hero,bot,say,animate)
duel.enemies=enemies
duel.starterKit()
const saveKey='ogscape.character.v1'
let lastSave=null,saving=true,xpTimer,guestActive=false
function pauseSaving(message){
 saving=false
 say(message,'warning')
}
try{
 lastSave=localStorage.getItem(saveKey)
 if(lastSave===null){
  duel.restoreSkills(JSON.parse(localStorage.getItem('ogscape.skills.v1')||'{}'))
 }else if(!duel.restoreProgress(JSON.parse(lastSave))){
  pauseSaving('Could not read your character. Original save preserved. Saving paused.')
 }
}catch{pauseSaving('Browser save unavailable. Progress will only last this session.')}
function saveProgress(){
 if(!saving||(guestActive&&!sharedWorld.linked))return
 const next=duel.progress()
 if(next===lastSave)return
 try{
  if(localStorage.getItem(saveKey)!==lastSave){
   return pauseSaving('Another tab saved your character. Reload to continue saving.')
  }
  localStorage.setItem(saveKey,next)
  lastSave=next
  if(guestActive)localStorage.setItem(linkKey,next)
 }catch{pauseSaving('Browser storage unavailable. New progress cannot be saved.')}
}
globalThis.addEventListener?.('pagehide',saveProgress)
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveProgress()})
for(const enemy of enemies)duel.scaleEnemy(enemy)
duel.onXP=(skills,amount,levels)=>{
 const toast=ui('xpGain')
 toast.textContent=levels.length?'Level up · '+levels.join(' · '):'+'+amount+' XP · '+skills.join(' / ')
 toast.hidden=false
 clearTimeout(xpTimer)
 xpTimer=setTimeout(()=>toast.hidden=true,levels.length?2400:1100)
}
let path=[],interactionTarget=null,afterDoor=null
function stop(){afterDoor=null;marker.visible=false;path=[];interactionTarget=null;duel.action=null;duel.opener=null}
hero.pk=true
function showSettings(open){
 ui('settingsMenu').hidden=!open
 ui('settingsToggle').setAttribute('aria-expanded',String(open))
 if(open)ui('travel').open=false
}
ui('settingsToggle').onclick=()=>showSettings(ui('settingsMenu').hidden)
document.addEventListener('pointerdown',e=>{
 if(!ui('settingsMenu').hidden&&!ui('settings').contains(e.target))showSettings(false)
})
ui('resetCharacter').onclick=()=>{
 if(sharedWorld.guest)return say('Leave multiplayer to reset your solo character.')
 showSettings(false)
 keys.clear()
 resetTouch()
 ui('resetError').hidden=true
 ui('resetDialog').showModal()
}
ui('confirmReset').onclick=()=>{
 const fresh=new Duel({},{})
 fresh.starterKit()
 try{
  if(localStorage.getItem(saveKey)!==lastSave){
   throw new Error('Save changed')
  }
  localStorage.removeItem('ogscape.skills.v1')
  localStorage.removeItem(linkKey)
  localStorage.setItem(saveKey,fresh.progress())
 }catch{
  ui('resetError').textContent='Could not reset. Reload to check for a newer save and make sure browser storage is enabled.'
  ui('resetError').hidden=false
  return
 }
 // Prevent pagehide from writing the previous character over the starter kit.
 saving=false
 location.reload()
}
const descriptions={
 Grain:'Bake with an apple at the Boar Hollow oven.',Pie:'Apple pie · Eat for 16 HP outside melee.',Copper:'Smelt at a forge.',Iron:'Smelt at level 11.',Silver:'Smelt at level 13.',
 Scale:'Dragon scale · Sell at market.',Feather:'Sell at market.',Leather:'Sell at market.',Bronze:'Bronze bar · Sell at market.',Steel:'Steel bar · Sell at market.',Ingot:'Silver ingot · Sell at market.',
 Badge:'Bandit badge · sells for 18 coins.',Hide:'Click to skin for leather or sell for 10 coins.',Crystal:'Mage crystal · sells for 25 coins.',
 Mail:'Reduces enemy hit chance by 5 points.',
 Greaves:'Reduces enemy hit chance by 3 points.',
 Boots:'Reduces enemy hit chance by 2 points.',
 Helm:'Reduces enemy hit chance by 6 points.',
 Cloak:'Adds 1 to maximum bow damage.',
 'Steel sword':'Adds 1 to maximum melee damage.',
 Bow:'Two hands · 22–40 tiles · One arrow per shot.',
 Staff:'Supplies all Air runes while equipped.',
 Shield:'Reduces enemy hit chance by 12 points.',
 Apple:'Eat to restore 6 HP outside melee.',
 Arrows:'Automatically used by the bow.'
}
const styles={Controlled:'Balanced melee',Aggressive:'Higher damage, lower accuracy',Accurate:'Best chance to hit',Defensive:'Take fewer hits, deal less damage'}
const colors={Air:'#c2eafa',Earth:'#bfe76d',Fire:'#ff9262',Water:'#60bfff',Bolt:'#ff9262',Root:'#60bfff',Weaken:'#938aff',Frost:'#70eeff',Ember:'#ff8930',Drain:'#ef79ed'}
function icon(name){
 return '<svg aria-hidden="true" viewBox="0 0 40 40">'+iconArt(name)+'</svg>'
}
function iconArt(name){
 if(catalog[name]?.type==='rocket')return '<g transform="rotate(40 20 20)"><rect x="13" y="6" width="14" height="29" rx="3" fill="#53667d"/><path fill="'+catalog[name].color+'" d="M9 3H31V12H9ZM10 30H30V37H10Z"/><path stroke="#64f5ff" stroke-width="3" d="M12 16H28M12 23H28"/></g>'
 const spec=catalog[name]
 if(spec){
  if(spec.type==='two-handed sword')return '<g transform="rotate(39 20 20)"><path fill="'+spec.color+'" stroke="#eceff2" d="M20 0L23 6V27H17V6Z"/><path stroke="#465366" d="M20 6V26"/><path stroke="#a26440" stroke-width="3" d="M20 27V38"/><path stroke="#ffcc62" stroke-width="3" fill="none" d="M11 29L16 26H24L29 29M17 38H23"/></g>'
  if(spec.type==='scimitar')return '<g transform="rotate(30 20 20)"><path fill="'+spec.color+'" stroke="#fff3d8" stroke-width="1.3" d="M15 28Q9 10 29 1Q22 8 24 16L19 28Z"/><path stroke="#fff3d8" fill="none" d="M16 25Q13 12 25 5"/><path stroke="#864627" stroke-width="4" d="M17 28V37"/><path stroke="#ffcf65" stroke-width="3" d="M10 26L24 28M14 37H20"/></g>'
  const art=spec.type==='axe'?'<path stroke="#a16739" stroke-width="5" d="M7 37L28 5"/><path fill="#effbff" d="M8 3L32 12L28 26Q9 22 8 3Z"/>':iconArt(spec.slot)
  return '<circle cx="20" cy="20" r="18" fill="'+spec.color+'" opacity=".21"/>'+art+'<rect x="6" y="36" width="28" height="3" fill="'+spec.color+'"/>'
 }
 if(name.startsWith('Protect from '))return iconArt(({Melee:'Shield',Magic:'Staff',Range:'Bow'})[name.slice(13)])
 const art={
 Coins:'<circle cx="20" cy="20" r="15" fill="#ecaf28" stroke="#ffe48d" stroke-width="4"/>',
 Badge:'<path fill="#c45837" stroke="#ffcf67" d="M20 2L26 14L39 16L29 25L32 38L20 31L8 38L11 25L1 16L14 14Z"/>',
 Hide:'<path fill="#a96841" stroke="#eebb79" d="M3 7L11 2Q20 12 29 2L37 7Q26 20 37 33L29 38Q20 28 11 38L3 33Q14 20 3 7"/>',
 Crystal:'<path fill="#62dffb" stroke="#daa9ff" d="M20 1L34 16L20 39L6 16Z"/>',
 Mail:'<path fill="#9dadc8" stroke="#ebc172" d="M4 7L14 3Q20 13 26 3L36 7V18H30V35H10V18H4Z"/>',
 Greaves:'<path fill="#879db5" stroke="#ebc172" d="M8 4H32V35H23L20 16L17 35H8Z"/>',
 Boots:'<path fill="#945433" stroke="#ebc172" d="M4 6H16V24L21 28V34H4ZM22 6H34V24L39 28V34H22Z"/>',
 Helm:'<path fill="#92a9bd" d="M4 29V18A16 16 0 0 1 36 18V33H29V22H22V32H18V22H11V33Z"/><path stroke="#f6c36a" stroke-width="4" d="M3 17H37"/>',
 Cloak:'<path fill="#b6435e" stroke="#e7b963" stroke-width="2" d="M13 5H27L36 34H4Z"/>',
 Shield:'<path fill="#607e94" stroke="#ebc172" stroke-width="3" d="M6 7L20 3L34 7V20Q33 30 20 37Q7 30 6 20Z"/><path fill="#f6d083" d="M18 7H22V32H18Z"/>',
 Bow:'<path stroke="#f6ecd2" fill="none" d="M5 5L35 35"/><path d="M5 5Q37 3 35 35" fill="none" stroke="#d99b54" stroke-width="4"/>',
 Arrows:'<path stroke="#dea65e" stroke-width="3" d="M5 32L29 8M12 37L36 13"/><path fill="#d4e7ea" d="M22 8L33 3L30 15ZM29 14L39 9L36 21Z"/>',
 Staff:'<path stroke="#cc8d51" stroke-width="5" d="M7 37L29 10"/><circle cx="29" cy="10" r="7" fill="#77eaff" stroke="#ffe49c" stroke-width="2"/>',
 Apple:'<path fill="#ce4334" d="M20 12C-2 3 5 40 20 35C35 40 42 3 20 12"/><path fill="#bde277" d="M20 12Q17 1 31 3Q29 11 20 12"/>'
 }
 const ore={Copper:'#ed955b',Iron:'#97a9bb',Silver:'#e3f8ff'}[name]
 if(ore)art[name]='<path fill="'+ore+'" stroke="#413738" d="M3 28L9 11L23 5L35 14L38 28L27 35H12Z"/><path fill="#fff7" d="M9 11L23 5L18 19L3 28Z"/><path fill="#0004" d="M18 19L35 14L38 28L27 35Z"/>'
 const bar={Bronze:'#cc7847',Steel:'#94a8bb',Ingot:'#ebffff'}[name]
 if(bar)art[name]='<path fill="'+bar+'" d="M2 26L7 16L28 7L36 12L39 24L15 34Z"/><path fill="#fff7" d="M7 16L28 7L36 12L16 21Z"/><path fill="#0004" d="M16 21L36 12L39 24L15 34Z"/>'
 art.Pie='<path fill="#994625" d="M2 21H38L32 33H8Z"/><ellipse cx="20" cy="20" rx="18" ry="10" fill="#eda947"/><path stroke="#9c421d" stroke-width="2" d="M11 22L15 17M18 22L22 17M25 22L29 17"/>'
 art.Grain='<path stroke="#ffcd59" stroke-width="3" d="M11 37L26 4M18 23L12 13M21 16L18 6M18 23L31 19M21 16L33 11"/>'
 art.Feather='<path fill="#fff1df" d="M4 38L10 28Q5 9 36 3L31 16L22 19L29 20L14 30Z"/>'
 art.Scale='<path fill="#cf4b32" stroke="#ffbc51" stroke-width="3" d="M6 10Q20 1 34 10Q34 26 20 37Q6 26 6 10Z"/>'
 art.Leather=art.Hide.replace('#a96841','#e5a154')
 const sword='<path fill="#effbff" d="M10 24L30 4L37 3L36 10L16 30Z"/><path stroke="#edb659" stroke-width="4" d="M6 35L14 27M6 20L21 35"/>'
 const rune='<path fill="#adb7ab" d="M5 27L9 9L23 3L34 11L36 29L21 37Z"/><circle cx="20" cy="20" r="11" fill="#293335"/><text x="20" y="26" font-size="18" text-anchor="middle" fill="'+colors[name]+'">'+name[0]+'</text>'
 return art[name]||(name.endsWith('sword')?sword:rune)
}
const wards=['Melee','Magic','Range']
const wardButtons=wards.map(type=>{
 const button=document.createElement('button')
 button.title='Protect from '+type+' · 75% less damage'
 button.setAttribute('aria-label','Protect from '+type)
 button.innerHTML=icon('Protect from '+type)
 button.onclick=()=>{
  duel.prayer=type
  showPrayer()
 }
 ui('prayers').append(button)
 return button
})
function showPrayer(){
 wardButtons.forEach((button,i)=>button.setAttribute('aria-pressed',String(duel.prayer===wards[i])))
 const title='Protect from '+duel.prayer
 ui('ward').textContent=title
 ui('sigil').innerHTML=icon(title)
 ui('sigil').title=title
}
showPrayer()
let tab='Items',previous='',viewItem=''
const pockets={skills:'Stats',outfit:'Equipment',runes:'Rune pouch',quiver:'Quiver',food:'Food pocket'}
for(const id of Object.keys(pockets))ui(id).onclick=()=>{
 viewItem=viewItem===id?'':id
 refresh()
 ui('panel').scrollTop=0
}
const tabs=[...document.querySelectorAll('nav button')]
function selectTab(name){
 if(tab===name&&!viewItem)return
 viewItem=''
 tab=name
 refresh()
 ui('panel').scrollTop=0
}
ui('hideBag').onclick=()=>{
 ui('bagTip').hidden=true
 ui('itemMenu').hidden=true
 selectTab('')
}
for(const btn of tabs)btn.onclick=()=>selectTab(btn.textContent)
let statusOpen=false,stylesOpen=false
ui('statusToggle').onclick=()=>{
 statusOpen=!statusOpen
 ui('statusToggle').setAttribute('aria-expanded',String(statusOpen))
}
function combatHeading(d,compact=false){
 const fixed=d.mode==='Magic'&&d.spellRange(d.spell)[0]===d.maxHit
 const maximum=d.maxHit
 const hit=maximum?(fixed?'On-hit ':'Max hit ')+maximum:'No damage'
 const content='<span class="weaponName">'+(d.gearName(d.weapon)||'Unarmed')+'</span><strong>'+hit+'</strong>'
 if(!compact)return '<h3 class="combatHeading">'+content+'</h3>'
 const style=d.weapon==='Bow'?d.bowMode:d.weapon==='Staff'?(d.staffMelee?'Staff melee':'Autocast · '+(d.spell||'No spell')):d.style
 return '<button class="combatToggle" data-collapse="styles" aria-controls="styleChoices" aria-expanded="'+stylesOpen+'"><span style="flex:1"><span class="combatHeading">'+content+'</span><small>'+style+'</small></span></button>'
}
// Replacing a pressed button before pointerup can cancel the browser's click.
let pressedControl=null
document.addEventListener('pointerdown',e=>{
 if(e.button!==0)return
 const panel=e.target.closest('#panel,#quickCombat')
 if(panel&&e.target.closest('button[data-action]')){
  pressedControl={panel,id:e.pointerId}
 }
},true)
function releaseControl(e){
 if(pressedControl?.id===e.pointerId)pressedControl=null
}
document.addEventListener('pointerup',releaseControl,true)
document.addEventListener('pointercancel',releaseControl,true)
const touchHUD=globalThis.matchMedia?.('(any-pointer: coarse)')
let combatActive=false,quickState='',panelMarkup=''
function refreshCombat(){
 const d=duel,box=ui('quickCombat')
 if(pressedControl?.panel===box)return
 box.hidden=false
 const active=Boolean(d.locked||d.action||d.alert)
 // Only transitions change the desktop panel, so manual toggles survive ticks.
 if(active!==combatActive){
  combatActive=active
  if(!touchHUD?.matches){
   stylesOpen=active
   quickState=''
  }
 }
 const state=JSON.stringify([d.gearName(d.weapon),d.maxHit,d.style,d.bowMode,d.staffMelee,d.spell])
 if(state===quickState)return
 quickState=state
 const choices=[]
 function option(action,label,selected,tip){
  choices.push('<button data-action="'+action+'" aria-pressed="'+selected+'" title="'+tip+'">'+label+'</button>')
 }
 if(d.weapon==='Bow'){
  for(const [name,m] of Object.entries(bowModes)){
   option(name,name,name===d.bowMode,(m.reach+d.bowBonus)+' tiles · '+(m.ticks-(d.weaponSpec?.speed||0))/5+'s · '+Math.round(m.accuracy*100)+'% hit chance')
  }
 }else if(d.weapon==='Staff'){
  option('staff-magic','Autocast · '+(d.spell||'No spell'),!d.staffMelee,'Choose a spell in the Spells tab')
  option('staff-melee','Staff melee',d.staffMelee,'Close range · no runes')
 }else{
  for(const [name,tip] of Object.entries(styles))option(name,name,name===d.style,tip)
 }
 box.innerHTML=combatHeading(d,true)+'<div id="styleChoices">'+choices.join('')+'</div>'
}
const bagPanel=ui('panel')
let dragging=null,dropSlot=null
function markSlot(slot){
 if(slot===dropSlot)return
 dropSlot?.classList.toggle('dropTarget',false)
 dropSlot=slot
 dropSlot?.classList.toggle('dropTarget',true)
}
function endDrag(){
 if(!dragging)return
 dragging.classList.toggle('dragSource',false)
 dragging=null
 markSlot(null)
 refresh()
}
function beginBagDrag(source){
 pressedControl=null
 dragging=source
 ui('bagTip').hidden=true
 source.classList.toggle('dragSource',true)
}
function dropItem(n,amount){
 const pile=duel.drop(n,amount)
 if(!pile)return
 showLoot(pile)
 say('Dropped '+itemName(n)+' × '+amount+'. Click the ground label to pick up.')
 refresh()
}
function dropOnGround(){
 const n=dragging.dataset.action
 if(duel.bagCount(n)&&duel.backpackSlots()[Number(dragging.dataset.slot)]===n)dropItem(n,1)
 endDrag()
}
function finishSlotDrag(target){
 if(target&&target!==dragging){
  duel.swapBackpack(dragging.dataset.action,Number(target.dataset.slot),target.dataset.action||null)
 }
 endDrag()
}
const worldCanvas=renderer.domElement
worldCanvas.ondragover=e=>{
 if(!dragging)return
 e.preventDefault()
 markSlot(null)
 e.dataTransfer.dropEffect='move'
}
worldCanvas.ondrop=e=>{
 if(!dragging)return
 e.preventDefault()
 dropOnGround()
}
// Wait for a hold before taking over from normal scrolling and item taps.
let bagTouch=null
function cancelBagTouch(){
 if(!bagTouch)return
 clearTimeout(bagTouch.timer)
 bagTouch.ghost?.remove()
 bagTouch=null
 endDrag()
}
bagPanel.ontouchstart=e=>{
 const source=e.target.closest('[draggable="true"][data-slot]')
 if(bagTouch)return cancelBagTouch()
 if(!source||dragging)return
 const {identifier,clientX:x,clientY:y}=e.changedTouches[0]
 bagTouch={identifier,x,y,timer:setTimeout(()=>{
  if(!source.isConnected)return cancelBagTouch()
  clearTaps()
  beginBagDrag(source)
  const ghost=bagTouch.ghost=document.createElement('div')
  ghost.id='dragItem'
  ghost.innerHTML=icon(source.dataset.action)+'<span>Move</span>'
  document.body.append(ghost)
  moveBagTouch(x,y)
 },280)}
}
function moveBagTouch(x,y){
 const ghost=bagTouch.ghost,hit=document.elementFromPoint(x,y)
 const slot=hit?.closest('#panel [data-slot]')
 markSlot(slot===dragging?null:slot)
 ghost.style.transform='translate('+x+'px,'+y+'px)'
 ghost.lastElementChild.textContent=hit===worldCanvas?'Drop 1':slot?'Move':'Cancel'
}
bagPanel.ontouchmove=e=>{
 if(!bagTouch)return
 const t=Array.from(e.changedTouches).find(t=>t.identifier===bagTouch.identifier)
 if(!t)return
 if(!bagTouch.ghost){
  if(Math.hypot(t.clientX-bagTouch.x,t.clientY-bagTouch.y)>8)cancelBagTouch()
  return
 }
 if(e.cancelable)e.preventDefault()
 moveBagTouch(t.clientX,t.clientY)
}
bagPanel.ontouchend=e=>{
 if(!bagTouch)return
 const t=Array.from(e.changedTouches).find(t=>t.identifier===bagTouch.identifier)
 if(!t)return
 if(bagTouch.ghost&&dragging){
  e.preventDefault()
  const hit=document.elementFromPoint(t.clientX,t.clientY)
  if(hit===worldCanvas)dropOnGround()
  else finishSlotDrag(hit?.closest('#panel [data-slot]'))
 }
 cancelBagTouch()
}
bagPanel.ontouchcancel=cancelBagTouch
bagPanel.ondragstart=e=>{
 if(bagTouch)return e.preventDefault()
 const source=e.target.closest('[draggable="true"][data-slot]')
 if(!source)return
 beginBagDrag(source)
 e.dataTransfer.effectAllowed='move'
 e.dataTransfer.setData('text/plain',source.dataset.action)
}
bagPanel.ondragover=e=>{
 if(!dragging)return
 const target=e.target.closest('[data-slot]')
 markSlot(target===dragging?null:target)
 if(!dropSlot)return
 e.preventDefault()
 e.dataTransfer.dropEffect='move'
}
bagPanel.ondragleave=e=>{
 if(!bagPanel.contains(e.relatedTarget))markSlot(null)
}
bagPanel.ondrop=e=>{
 if(!dragging)return
 e.preventDefault()
 finishSlotDrag(e.target.closest('[data-slot]'))
}
bagPanel.ondragend=endDrag
function showBarrier(){
 for(const [i,slot] of pinned.entries()){
  const badge=ui('ability'+i)
  if(!badge)continue
  const left=(slot==='Shield'?duel.shieldReady:duel.abilityReady[slot])-duel.clock
  const text=left>0?Math.ceil(left/5)+'s':''
  if(badge.textContent!==text)badge.textContent=text
 }
 const life=ui('life')
 const unit=94/duel.maxHP
 life.style.setProperty('--hp',hero.hp*unit+'px')
 life.style.setProperty('--barrier',duel.barrier*unit+'px')
}
function refresh(){
 saveProgress()
 showBarrier()
 refreshCombat()
 const d=duel,w=d.weapon,off=d.shield?'Shield':null,panel=ui('panel')
 if(dragging||pressedControl?.panel===panel)return
 const backpack=tab==='Items'&&!viewItem?d.backpackSlots():null
 const state=JSON.stringify([tab,viewItem,d.bagOrder,d.locations,d.xp,d.fitted,d.prayer,[...d.owned],w,off,d.armor,d.goods,d.food,d.stock,d.style,d.locked,d.spell,d.bowMode,d.staffMelee])
 if(state===previous)return
 previous=state
 for(const pile of lootLabels.keys())showLoot(pile)
 hero.kit.updateKit(duel)
 for(const b of tabs)b.classList.toggle('active',tab===b.textContent)
 ui('itemTools').hidden=!tab
 ui('itemTools').classList.toggle('hideOnly',tab!=='Items')
 for(const [id,title] of Object.entries(pockets)){
  ui(id).setAttribute('aria-pressed',String(viewItem===id))
  ui(id).title=viewItem===id?'Show backpack':title
 }
 panel.hidden=!tab
 if(!tab)return
 const row=(name,desc,action,active=false,disabled=false)=>'<button class="row '+(active?'active':'')+'" data-action="'+action+'" '+(disabled?'disabled':'')+'>'+(styles[name]||name in bowModes||action.startsWith('staff-')?'':icon(name))+'<span>'+name+'<small>'+desc+'</small></span></button>'
 let body='',hint=''
 if(tab==='Items'&&viewItem==='outfit'){
  const slots=[
   ['Head',d.armor.Helm&&'Helm',1,2],
   ['Shoulders',d.armor.Cloak&&'Cloak',1,1],
   ['Chest',d.armor.Mail&&'Mail',2,2],
   ['Main hand',w,2,1],['Off hand',off,2,3],
   ['Legs',d.armor.Greaves&&'Greaves',3,2],
   ['Feet',d.armor.Boots&&'Boots',4,2]
  ]
  body='<h3>Equipment <small>'+d.armorReduction+'% damage reduction</small></h3><div id="kit" role="group" aria-label="Equipped items">'+
   '<svg class="figure" viewBox="0 0 270 250" aria-hidden="true"><circle cx="135" cy="31" r="24"/><path d="M119 51L83 63L29 132L45 144L94 98L106 136L87 236H114L135 161L156 236H183L164 136L176 98L225 144L241 132L187 63L151 51Z"/></svg>'+
   slots.map(([label,item,r,c])=>{
    const pos=' style="grid-area:'+r+'/'+c+'"'
    if(!item)return '<button disabled'+pos+'>'+(label==='Off hand'&&d.twoHands?'Two hands':label)+'</button>'
    return '<button'+pos+' aria-label="Remove '+d.gearName(item)+'" data-action="'+item+'">'+icon(d.fitted[item]||item)+(d.fitted[item]||label)+'</button>'
   }).join('')+'</div>'
 }else if(tab==='Items'&&viewItem==='skills'){
  const info={Hitpoints:'+2 max HP per level from damage dealt',Mining:'Mine ore',Smelting:'Use a forge',Cooking:'Bake pies',Skinning:'Click a hide to process it',Attack:'Melee accuracy',Strength:'Melee damage',Defence:'Dodge melee hits',Ranged:'Bow accuracy and damage',Magic:'Spell damage'}
  body='<h3>Skills <small>'+Object.values(d.xp).reduce((a,b)=>a+b,0)+' total XP</small></h3>'
  for(const [skill,xp] of Object.entries(d.xp)){
   const level=d.level(skill),start=threshold(level),next=threshold(level+1)
   body+='<div class="skill" title="'+info[skill]+'"><span>'+skill+' · '+level+'</span><small>'+(level===99?'Max level':xp+' / '+next+' XP')+'</small><progress max="'+(next-start)+'" value="'+(level===99?next-start:xp-start)+'"></progress></div>'
  }
  hint='Hitpoints gain 1 XP per damage dealt and 2 max HP per level. Attack, Ranged and Magic upgrade your sword, bow and staff at 11, 13 and 16. Accurate trains Attack, Aggressive trains Strength, Defensive trains Defence. Controlled splits XP. Bows and spells train their own skills. '+(guestActive?'Guest autosaves on the game server.':saving?'Character autosaves in this browser.':'Saving paused for this session.')
 }else if(tab==='Items'){
  const slots=backpack||d.itemsIn(viewItem)
  const status=(d.gearName(w)||'Unarmed')+(off?' + Shield':'')
  body='<h3>'+(pockets[viewItem]||'Backpack')+'<small>'+(viewItem?'':status)+'</small></h3>'
  body+='<div class="grid">'+slots.map((n,i)=>{
   if(!n)return '<div class="slot" data-slot="'+i+'"></div>'
   const drag=!viewItem&&i>=pinned.length?'draggable="true" data-slot="'+i+'" ':''
   const active=n===w||n===off
   const toggle=pinned.includes(n)?' aria-pressed="'+active+'"':''
   const label=itemName(n)+(pinned.includes(n)?'<small class="ability" id="ability'+i+'"></small>':'')
   if(!d.count(n))return '<button class="slot reserved" disabled>'+icon(n)+label+'</button>'
   const info=catalog[duel.fitted[n]||n]?.detail||descriptions[n]||'Used in the Spells tab.'
   return '<button class="slot" '+drag+(catalog[n]||pinned.includes(n)||n in d.armor?'':'title="'+info+'"')+' data-action="'+n+'"'+toggle+'>'+icon(d.fitted[n]||n)+(n in pocketFor||n in d.goods?'<strong>'+d.bagCount(n)+'</strong>':'')+label+'</button>'
  }).join('')+'<div class="slot"></div>'.repeat(Math.max(0,(viewItem?4:16)-slots.length))+'</div>'
  if(viewItem){
   const available=d.itemsIn('').filter(n=>pocketFor[n]===viewItem)
   if(available.length)body+='<button class="stash" data-action="stash">Store from backpack</button>'
   hint='Right-click a stack to return it to your backpack. Click the highlighted pocket to go back.'
  }
 }else if(tab==='Combat'){
  body=combatHeading(d)
  if(w==='Bow'){
   for(const [name,m] of Object.entries(bowModes))body+=row(name,(m.reach+d.bowBonus)+' tiles · '+(m.ticks-(d.weaponSpec?.speed||0))/5+'s · '+Math.round(100*m.accuracy)+'% hit chance',name,name===d.bowMode)
  }else{
   if(w==='Staff'){
    body+='<div class="staffModes">'+row('Autocast',d.spell||'Choose spell','staff-magic',!d.staffMelee)
    body+=row('Staff melee','No runes','staff-melee',d.staffMelee)+'</div>'
   }
   if(d.mode==='Melee'){
    const options=Object.entries(styles).map(([name,desc])=>row(name,desc,name,name===d.style)).join('')
    body+=w==='Staff'?'<div class="staffStyles">'+options+'</div>':options
   }
  }
  hint=d.launching?'Unlimited rockets · Single target · Trains Ranged':w==='Bow'?d.stock.Arrows+' arrows · Long range fires across the river, even from Alderford’s bank. Scroll out to see farther.':'Switch weapons, spells or styles without losing your target.'
 }else{
  body='<h3>Spellbook · '+d.spellReach+' tile range</h3>'
  for(const name of Object.keys(recipes)){
   const cost=d.cost(name)
   const [low,high]=d.spellRange(name)
   const hit=(low===high?low:low+'–'+high)+' damage'
   const extra=high?' + '+hit:''
   const effect={Bolt:hit,Root:'Hold for 2s'+extra,Weaken:'Reduce damage for 6s'+extra,Frost:hit+' + hold for 1s',Ember:hit,Drain:hit+' + heal up to 2 HP'}[name]
   body+=row(name,effect+'<br>'+cost.map(([n,q])=>q+' '+n+' ('+d.stock[n]+')').join(' + '),name,name===d.spell)
  }
  hint='Select a spell, equip a staff and click an opponent. Autocasts every '+(8-(catalog[d.fitted.Staff]?.speed||0))/5+'s when in range. '+(w==='Staff'?'Staff supplies Air.':'Equip Staff for free Air.')
 }
 const markup=body+(hint?'<small id="hint">'+hint+'</small>':'')
 // XP, ammo and cooldowns often change without changing this view.
 if(markup===panelMarkup)return
 panelMarkup=markup
 ui('bagTip').hidden=true
 panel.innerHTML=markup
 showBarrier()
}
function usePinned(action){
 if(guestActive&&hero.fallAt!=null)return
 if(action==='Shield')duel.equip(action)
 else if(arena.active){
  duel.equip(action)
  arena.ability=duel.weapon===action&&duel.clock>=duel.abilityReady[action]?action:undefined
  if(arena.stage==='locked'&&arena.ability&&!arena.command)arena.command='attack'
  else arena.fire()
  if(arena.command==='attack')path=[]
 }
 else{
  const alive=bot.hp
  if(duel.activateSlot(action,occupiedTiles())){
   path=[]
   if(alive&&!bot.hp)collectDrops(alive)
  }
 }
 refresh()
}
ui('quickCombat').onclick=ui('panel').onclick=e=>{
 const button=e.target.closest('button')
 if(button?.dataset.collapse==='styles'){
  stylesOpen=!stylesOpen
  button.setAttribute('aria-expanded',String(stylesOpen))
  return
 }
 const action=button?.dataset.action
 if(!action)return
 if(viewItem==='outfit'&&e.currentTarget===ui('panel')){
  duel.unfit(action)
  return refresh()
 }
 if(tab==='Items'&&!viewItem&&pinned.includes(action))return usePinned(action)
 return useAction(action)
}
function useAction(action){
 if(!action)return
 if(catalog[action]){duel.fit(action);return refresh()}
 if(action==='stash'){
  for(const n of duel.itemsIn(''))if(pocketFor[n]===viewItem)duel.moveStack(n)
  return refresh()
 }
 if(action==='Hide'){say(duel.work('Hide'));return refresh()}
 if((sharedWorld.serverNpcs||arena.stage==='locked')&&(action==='Apple'||action==='Pie'))return arena.request(action)
 if(action==='Pie'){duel.eat('Pie');return refresh()}
 if(action in duel.stock||action in duel.goods)return inspectItem(action)
 if(action==='Apple')duel.eat()
 else if(action.startsWith('staff-'))duel.setStaff(action==='staff-melee')
 else if(duel.weapon==='Bow'&&action in bowModes)duel.bowMode=action
 else if(action in styles)duel.style=action
 else if(action in recipes)duel.selectSpell(action)
 else{
  duel.equip(action)
 }
 refresh()
}
const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),0)
const menu=ui('choices'),itemMenu=ui('itemMenu')
// Keep the shop tooltip inside its modal so it stays in the browser's top layer.
for(const [id,tipId] of [['panel','bagTip'],['wares','shopTip']]){
 const host=ui(id),tip=ui(tipId)
 function hide(){tip.hidden=true}
 host.onmouseleave=host.onscroll=host.onpointerdown=host.onfocusout=hide
 function show(e){
  if(dragging)return hide()
  const target=e.target.closest('[data-gear],button[data-action]')
  if(!target||target.disabled)return hide()
  const item=target.dataset.gear||target.dataset.action
  const c=duel.compareGear(duel.fitted[item]||item)
  if(!c)return hide()
  const tone=score=>score>0?'better':score<0?'worse':''
  const verdict=tone(c.verdict==='Upgrade'?1:c.verdict==='Downgrade'?-1:0)
  const lines=c.rows.map(({label,before,after,unit,delta,score})=>{
   const toggle=label==='Shield allowed'
   const value=n=>toggle?(n?'Yes':'No'):n+unit
   const change=delta&&!toggle?' ('+(delta>0?'+':'')+delta+unit+')':''
   return '<div><span>'+label+'</span><strong class="'+tone(score)+'">'+value(before)+' → '+value(after)+change+'</strong></div>'
  }).join('')
  const effect={'Steel sword':'Rush up to '+chargeRange+' tiles and strike.',Bow:'Fire twice.',Staff:'Enhance your spell or staff strike.'}[target.dataset.action]
  const html='<div><b>'+c.name+'</b><strong class="'+verdict+'">'+c.verdict+'</strong></div><small>Compared with '+c.baseline+'</small>'+lines+(c.note?'<small>'+c.note+'</small>':'')+(effect?'<small>Click before or during combat · '+effect+' 15s cooldown.</small>':'')
  if(tip.innerHTML!==html)tip.innerHTML=html
  tip.hidden=false
  const rect=target.getBoundingClientRect()
  const x=e.clientX??rect.left,y=e.clientY??rect.top
  tip.style.left=Math.max(6,x+tip.offsetWidth+22<innerWidth?x+16:x-tip.offsetWidth-16)+'px'
  tip.style.top=Math.max(6,Math.min(y+10,innerHeight-tip.offsetHeight-6))+'px'
 }
 host.onpointermove=host.onfocusin=show
}
const lootLabels=new Map()
const itemName=n=>colors[n]?n+' rune':({Pie:'Apple pie',Bronze:'Bronze bar',Steel:'Steel bar',Ingot:'Silver ingot'})[n]||duel.gearName(n)
const lootText=({name,count})=>itemName(name)+(count>1?' × '+count:'')
const contents=pile=>duel.previewLoot(pile).map(lootText).join(', ')
function inspectItem(n){
 const info=catalog[duel.fitted[n]||n]?.detail||descriptions[n]||'Used for '+Object.keys(recipes).filter(spell=>n in recipes[spell]).join(', ')+'.'
 say(itemName(n)+' · '+duel.count(n)+' held · '+info)
}
function showLoot(pile){
 let el=lootLabels.get(pile)
 if(!el){
  el=document.createElement('button')
  el.className='loot'
  document.body.append(el)
  lootLabels.set(pile,el)
  el.onclick=()=>walkTo(pile,pile)
  el.oncontextmenu=e=>{e.preventDefault();say('On the ground · '+contents(pile))}
 }
 const items=duel.previewLoot(pile),top=items[0]
 if(!top)return
 const more=items.length>1?' +'+(items.length-1)+' more':''
 const label=(top.upgrade?'↑ ':'')+lootText(top)+more
 const markup=icon(top.name)+'<span>'+label+'</span>'
 if(el.lootMarkup!==markup){el.innerHTML=markup;el.lootMarkup=markup}
 el.classList.toggle('upgrade',top.upgrade)
 el.title='Pick up '+items.map(lootText).join(', ')
}
ui('panel').oncontextmenu=e=>{
 if(bagTouch)return e.preventDefault()
 const button=e.target.closest('button[data-action]')
 if(!button||tab!=='Items')return
 e.preventDefault()
 const slot=button.dataset.action
 if(slot==='stash')return
 const n=duel.fitted[slot]||slot
 const removable=!!duel.fitted[slot]||duel.weapon===slot||slot==='Shield'&&duel.shield||!!duel.armor[slot]
 menu.hidden=true
 const available=()=>removable?1:duel.bagCount(n)
 ui('itemTitle').textContent=itemName(n)+' × '+available()
 const transfer=ui('transfer')
 transfer.hidden=!removable&&!Object.hasOwn(pocketFor,n)
 transfer.textContent=removable||duel.locations[n]?'Add to backpack':'Store in '+pockets[pocketFor[n]]
 transfer.onclick=()=>{
  itemMenu.hidden=true
  if(removable){
   const label=itemName(n)
   duel.unfit(slot)
   say(label+' returned to your backpack.')
   viewItem=''
   refresh()
   return
  }
  const location=duel.moveStack(n)
  if(location!==undefined)say(itemName(n)+' moved to '+(pockets[location]||'backpack')+'.')
  refresh()
 }
 ui('dropAll').hidden=available()<2
 ui('inspect').onclick=()=>{itemMenu.hidden=true;inspectItem(n)}
 function drop(amount){
  itemMenu.hidden=true
  dropItem(n,amount)
 }
 ui('dropOne').onclick=()=>drop(1)
 ui('dropAll').onclick=()=>drop(available())
 itemMenu.hidden=false
 fitMenu(e.clientX,e.clientY,itemMenu)
}
document.addEventListener('pointerdown',e=>{if(!itemMenu.contains(e.target))itemMenu.hidden=true})
document.addEventListener('keydown',e=>{if(e.key==='Escape')itemMenu.hidden=true})
let destination,pointer=null,menuTarget=null
const highlighted=new Set()
const canvas=renderer.domElement,preview=ui('preview')
canvas.onpointermove=e=>{if(e.pointerType!=='touch')pointer={clientX:e.clientX,clientY:e.clientY}}
canvas.onpointerleave=()=>{pointer=null}
// Isolate emissive highlights from shared player and scenery materials.
function addSelectionVolume(actor){
 const local=new Map()
 actor.parts=[]
 actor.model.traverse(mesh=>{
  if(!mesh.isMesh)return
  const shared=mesh.material
  if(!local.has(shared))local.set(shared,shared.clone())
  mesh.material=local.get(shared)
  actor.parts.push(mesh)
 })
 const radius=actor.role==='dragon'?1.64:.68
 const target=new T.Mesh(new T.CylinderGeometry(radius,radius,actor.role==='dragon'?3.4:actor.role==='hog'?1.25:2.16,16),new T.MeshBasicMaterial({visible:false}))
 target.position.y=actor.role==='dragon'?1.7:actor.role==='hog'?.58:1.04
 actor.selectionVolume=target
 target.userData=actor
 actor.model.add(target)
 picks.push(target)
}
for(const enemy of enemies){
addSelectionVolume(enemy)
const ring=new T.Mesh(new T.RingGeometry(.56,.64,40),new T.MeshBasicMaterial({color:0xffda6b,side:T.DoubleSide}))
ring.rotation.x=-Math.PI/2
ring.position.y=.06
ring.visible=false
enemy.model.add(ring);enemy.ring=ring
}
// Project the selection cylinder so the extra margin stays constant at every zoom.
const projected=new T.Vector3()
function nearCharacter(e,actor){
 const volume=actor.selectionVolume
 const vertices=volume.geometry.attributes.position
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
 for(let i=0;i<vertices.count;i++){
  projected.fromBufferAttribute(vertices,i).applyMatrix4(volume.matrixWorld).project(camera)
  if(projected.z< -1||projected.z>1)continue
  const x=(1+projected.x)*innerWidth/2,y=(1-projected.y)*innerHeight/2
  left=Math.min(left,x);right=Math.max(right,x)
  top=Math.min(top,y);bottom=Math.max(bottom,y)
 }
 const pad=15
 return e.clientX>=left-pad&&e.clientX<=right+pad&&e.clientY>=top-pad&&e.clientY<=bottom+pad
}
function pick(e){
 for(const enemy of enemies){
  const label=enemy.label
  if(!enemy.hp||label.hidden)continue
  const rect=label.getBoundingClientRect()
  if(e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom)return {hit:enemy,goal:enemy}
 }
 ray.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera)
 const objects=peerVolumes.size?[...picks,...peerVolumes]:picks
 const hit=ray.intersectObjects(objects,false).find(({object})=>{
  const actor=object.userData
  return object.visible&&(!(actor.role||actor.peerId)||actor.hp)
 })?.object.userData
 if(!hit||hit===hero){
  for(const peer of visitors.values())if(peer.hp&&nearCharacter(e,peer))return {hit:peer,goal:peer}
  for(const enemy of enemies)if(enemy.hp&&nearCharacter(e,enemy))return {hit:enemy,goal:enemy}
 }
 const point=ray.ray.intersectPlane(ground,new T.Vector3())
 return {hit,goal:hit||{x:Math.round(point.x),z:Math.round(point.z)}}
}
function verb(obj){
 if(obj?.kind==='townPortal')return obj.title
 if(obj?.kind==='portal')return 'Use portal'
 if(obj?.peerId)return (pvpSafe(hero)||pvpSafe(obj)?'Protected · ':'Attack · ')+obj.name
 if(obj?.kind==='work')return obj.title
 if(obj?.role)return obj===bot?duel.attackPreview:'Attack '+obj.name+' · '+(duel.gearName(duel.weapon)||'Unarmed')
 if(obj?.kind==='rest')return 'Rest at the inn · Restore HP'
 if(obj?.title&&counters.includes(obj))return obj.title
 if(obj?.kind==='market')return 'Buy or sell · Market chest'
 if(obj?.kind==='storage')return 'Open storage chest'
 if(obj?.kind==='apple')return 'Pick apple'
 if(obj?.kind==='pine')return 'Walk here · Pine tree'
 if(obj?.kind==='door')return obj.open?'Close door':'Open door and enter'
 return ''
}
function hover(dt){
 const hit=menu.hidden?(pointer?pick(pointer).hit:null):menuTarget
 const selected=hit?.role&&hit.hp>0
 for(const enemy of enemies){
  const active=!!selected&&hit===enemy
  enemy.ring.visible=active
  const scale=enemy.model.scale.x
  enemy.model.scale.setScalar(scale+((active?1.05:1)-scale)*(1-Math.exp(-dt/55)))
  enemy.label.classList.toggle('selected',active)
 }
 const active=[hit,interactionTarget].filter(obj=>obj?.parts&&(!obj.role||selected))
 for(const obj of highlighted){
  if(active.includes(obj))continue
  for(const part of obj.parts)part.material.emissive.setHex(0)
  highlighted.delete(obj)
 }
 for(const obj of active){
  if(highlighted.has(obj))continue
  for(const part of obj.parts)part.material.emissive.setHex(obj.role?0xc6922c:0x936619)
  highlighted.add(obj)
 }
 canvas.style.cursor=selected||hit?.peerId||hit?.parts?'pointer':'crosshair'
 const text=verb(hit)||verb(interactionTarget)
 preview.hidden=!text
 if(preview.textContent!==text)preview.textContent=text
}
function openChest(obj){
 let category='Armor',metal='Steel'
 const dialog=ui('chest'),market=obj.kind==='market'
 function draw(){
  ui('chestName').textContent=obj.title||(market?'Alderford Market':'House storage')
  ui('currency').textContent=duel.goods.Coins.toLocaleString()+' gold · '+(market?'Select a category and material':'Shared by all houses this session')
  const list=ui('wares')
  ui('shopTip').hidden=true
  list.replaceChildren()
  function group(title,action,names){
   const h=document.createElement('h3')
   h.textContent=title
   list.append(h)
   if(!names.length)list.append('Nothing here yet.')
   for(const n of names){
    const buying=action==='buy'
    const amount=action==='withdraw'?duel.vault.get(n):duel.bagCount(n)
    const row=document.createElement('section')
    row.setAttribute('data-gear',n)
    row.innerHTML=icon(n)+'<span>'+itemName(n)+' × '+amount+'</span>'
    for(const qty of buying?[1,10]:amount>1?[1,amount]:[1]){
     const button=document.createElement('button')
     button.disabled=buying&&duel.goods.Coins<buyPrices[n]*qty
     button.textContent=buying?'Buy '+qty+' · '+buyPrices[n]*qty+'c':(qty>1?'All':({sell:'Sell',withdraw:'Take',store:'Store'})[action])+(market?' · '+prices[n]*qty+'c':'')
     button.onclick=()=>{
      if(distance(hero,obj)>1)return dialog.close()
      if(duel.trade(action,n,qty)){
       say(({buy:'Bought',sell:'Sold',store:'Stored',withdraw:'Retrieved'})[action]+' '+itemName(n)+' × '+qty+'.')
       refresh();draw()
      }
     }
     row.append(button)
    }
    list.append(row)
   }
  }
  if(market){
   const filters=document.createElement('div')
   filters.className='shopFilters'
   list.append(filters)
   function filter(parent,title,active,choose){
    const b=document.createElement('button')
    b.textContent=title
    b.classList.toggle('active',active)
    b.onclick=()=>{choose();draw();dialog.scrollTop=0}
    parent.append(b)
   }
   for(const cat of ['Armor','Melee','Bows','Staffs','Supplies','Sell']){
    filter(filters,cat,cat===category,()=>category=cat)
   }
   const value=duel.saleLoot.reduce((sum,[n,q])=>sum+prices[n]*q,0)
   const sell=document.createElement('button')
   sell.className='bulk'
   sell.textContent='Sell all loot · '+value.toLocaleString()+' gold'
   sell.disabled=!value
   sell.title=duel.saleLoot.map(([n,q])=>itemName(n)+' × '+q).join(', ')||'No loose enemy loot'
   sell.onclick=()=>{
    if(distance(hero,obj)>1)return dialog.close()
    const sold=duel.sellLoot()
    if(!sold)return draw()
    dialog.close()
    say('Sold loot for '+sold.toLocaleString()+' gold.')
    refresh()
   }
   list.append(sell)
   const note=document.createElement('small')
   note.textContent='Backpack drops only. Equipped gear, shortcuts, food, pockets and purchases stay safe.'
   list.append(note)
   if(category==='Supplies')group('Buy supplies','buy',Object.keys(buyPrices).filter(n=>!catalog[n]))
   else if(category==='Sell')group('Sell individual stacks','sell',duel.inventory.filter(n=>Object.hasOwn(prices,n)&&duel.bagCount(n)>0))
   else{
    const tiers=document.createElement('div')
    tiers.className='shopFilters'
    list.append(tiers)
    for(const tier of metals.slice(0,-1))filter(tiers,tier,tier===metal,()=>metal=tier)
    for(const spec of Object.values(catalog)){
     if(spec.metal!==metal||spec.category!==category)continue
     const n=spec.name,price=buyPrices[n],selected=duel.fitted[spec.slot]===n
     const row=document.createElement('section')
     row.setAttribute('data-gear',n)
     row.innerHTML=icon(n)+'<span style="color:'+spec.color+'">'+n+'<small>'+spec.detail+'</small><small>'+price.toLocaleString()+' gold'+(duel.count(n)?' · Owned × '+duel.count(n):'')+'</small></span>'
     const b=document.createElement('button')
     const equipped=selected&&(duel.weapon===spec.slot||duel.armor[spec.slot]||spec.slot==='Shield'&&duel.shield)
     b.disabled=equipped||(!duel.count(n)&&duel.goods.Coins<price)
     b.textContent=equipped?'Equipped':duel.count(n)?'Equip':'Buy & equip'
     b.onclick=()=>{
      if(distance(hero,obj)>1)return dialog.close()
      if(duel.count(n)||duel.trade('buy',n)){
       duel.fit(n)
       refresh();draw()
      }
     }
     row.append(b);list.append(row)
    }
   }
  }
  else{
   group('In storage','withdraw',[...duel.vault.keys()])
   group('Carried items','store',duel.inventory.filter(n=>!duel.fitted[n]&&duel.bagCount(n)>0))
  }
 }
 draw();dialog.showModal()
}
// North is fixed on the atlas, independent of the 3D camera.
const atlas=ui('atlas')
const mx=x=>650+(x+13)*10,mz=z=>360+z*7.8
const icons=[
 'M-22 18V-15H-15V-8H-9V-15H-3V-3H3V-15H9V-8H15V-15H22V18H6V8A6 6 0 0 0 -6 8V18Z',
 'M-26 17L-9-12L7 17ZM-2-4L6-18L27 17H12Z',
 'M-17 18V-6A17 17 0 0 1 17-6V18L8 12L0 18L-8 12ZM-10-4V2H-5V-4ZM5-4V2H10V-4Z',
 'M-19 5L-27-7L-15-4Q0-17 15-4L27-7L19 5L12 15H-12ZM-8 4V10H8V4Z',
 'M-25-3L-18-17H18L25-3H-25ZM-20 1H-14V11H-6V1H20V18H-20Z',
 'M-22-11L-22-18L-14-16L4 3L0 8ZM-21 13L12-19L21-19L21-11L-13 19ZM9 8L14 3L23 13L17 19Z',
 'M-24 13H24V17H-24ZM-12 9L-20-9L-9-4L-6 9ZM-3 9V-19H3V9ZM8 9L12-8L23-14L14 9Z',
 'M-20-4L0-22L20-4ZM-13 0H13L16 19H-16ZM-3 4V12H3V4Z',
 'M-20-12H12V-7H23V7L12 10L5 17H-13L-20 6ZM12-2V5L18 3V-2Z'
]
icons.push('M-21 9L-8-19L5 9H-4V17H-12V9ZM2 6L13-15L24 6H17V14H10V6Z',
 'M-23 11H23V16H-23ZM-18 7V-9L0-19L18-9V7H11V-6H4V7H-4V-6H-11V7Z')
icons.push('M-23 -16H23V-7L6 2V10H15V17H-15V10H-6V2L-23 -7Z','M0 -19L6 -7L26 -18L17 5L6 3L0 20L-6 3L-17 5L-26 -18L-6 -7Z')
icons.push(icons[9], 'M-22 2L-9-13L0-3L9-9L22 2ZM-22 7H22V11H-22ZM-22 15H22V18H-22Z',
 'M-22 14V-4H22V14H14V6Q0-7-14 6V14ZM-22-12H22V-8H-22Z', icons[9],icons[1])
icons.push(icons[11],icons[10],icons[6],'M-2 17V4Q-23 5-22-14Q-3-14 0 0Q3-18 22-18Q23 3 3 4V17Z',icons[1])
icons.push(icons[0],icons[9],icons[21],icons[9],icons[0],icons[10],icons[7],
 'M-20 14H20V18H-20ZM-4 12V3Q-17 2-18-4H18Q17 2 4 3V12ZM-2-7Q-10-24-21-9Q-14-28 0-15Q14-28 21-9Q10-24 2-7Z',
 icons[7],icons[0],icons[7],icons[7],icons[15],icons[4],icons[10])
const roads=cityRoads.map(([x,z,u,v])=>'M'+x+' '+z+'L'+u+' '+v).join('')+'M-65 -84H39M-65 -84V-58M-39 -84V-58M-13 -96V-58M13 -84V-58M39 -84V-58M-65 -58H39M-65 -33H39M-70 0H44M-39 33H13M-65 -58V0M39 -58V0M-39 -58V33M-13 -58V33M13 -58V33'
// Shared map overlay in world units. The atlas scales the same paths as the radar.
const townOverlay=townGates.map(g=>'<circle cx="'+g.x+'" cy="'+g.z+'" r="1.1" fill="#be77eb" stroke="#432549" stroke-width=".35"/>').join('')+'<circle cx="-13" cy="-136" r="2" fill="#60d4e3" stroke="#f3dbad" stroke-width=".5"/><path d="M'+riverLine.map(point=>point.join(' ')).join('L')+'" fill="none" stroke="#32657a" stroke-width="3" stroke-linejoin="round"/>'+
 '<path d="'+ramparts.map(([x,z,u,v])=>'M'+x+' '+z+'L'+u+' '+v).join('')+'" fill="none" stroke="#d0c7af" stroke-width="1" stroke-linecap="square"/>'
function drawAtlas(){
 let art='<rect y="-1014" width="1300" height="1734" rx="12" fill="#204954"/>'
 art+='<defs><linearGradient id="plain"><stop stop-color="#618451"/><stop offset=".4" stop-color="#94a65d"/><stop offset=".72" stop-color="#77964d"/><stop offset="1" stop-color="#bd9856"/></linearGradient><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#776387" stop-opacity=".55"/><stop offset=".42" stop-color="#918b52" stop-opacity="0"/><stop offset="1" stop-color="#337573" stop-opacity=".5"/></linearGradient></defs>'
 const edge='M15 -1001H1285V504H1035V707H265V504H15Z'
 art+='<path d="'+edge+'" fill="url(#plain)" stroke="#d8c592" stroke-width="4"/><path d="'+edge+'" fill="url(#wash)"/>'
 art+='<g transform="translate(780 360) scale(10 7.8)"><path d="'+roads+'" fill="none" stroke="#ead298" stroke-width="1.4" stroke-opacity=".78"/>'+townOverlay+'</g>'
 for(const {x,z,vertical} of crossings){
  art+='<g transform="translate('+mx(x)+' '+mz(z)+') rotate('+(vertical?90:0)+')"><rect x="-18" y="-10" width="36" height="20" fill="#b97b49" stroke="#573f27" stroke-width="3"/><path d="M-8-9V9M0-9V9M8-9V9" stroke="#704c33" stroke-width="2"/></g>'
 }
 for(const obj of new Set(picks.map(m=>m.userData))){
  if(obj.kind==='pine'||obj.kind==='apple')art+='<circle cx="'+mx(obj.x)+'" cy="'+mz(obj.z)+'" r="6" fill="'+(obj.kind==='apple'?'#be592d':'#294d39')+'" opacity=".82"/>'
 }
 for(const h of houses)art+='<rect x="'+(mx(h.x)-21)+'" y="'+(mz(h.z)-16)+'" width="42" height="32" rx="2" fill="#9d4531" stroke="#673524" stroke-width="3"/>'
 for(let i=0;i<lands.length;i++){
  const l=lands[i],x=mx(l.x),y=mz(l.z),h=l.depth*7.8
  art+='<g class="land" tabindex="0" role="button" data-land="'+i+'" aria-label="Walk to '+l.name+'" transform="translate('+x+' '+y+')"><title>Walk to '+l.name+' · '+l.detail+'</title>'
  art+='<rect class="coast" x="-115" y="'+(-h/2)+'" width="230" height="'+h+'" rx="10"/>'
  art+='<rect x="-104" y="-56" width="208" height="112" rx="9" fill="#122420" opacity=".88"/>'
  art+='<path d="'+icons[i]+'" transform="translate(0 -29) scale(.85)" fill="'+(pvpSafe(l)?'#a9ead0':'#f6c277')+'" fill-rule="evenodd"/>'
  art+='<text y="12">'+l.name+'</text><text class="legend" y="37">'+l.detail+'</text></g>'
 }
 art+='<polyline id="trail" fill="none" stroke="#fff1af" stroke-dasharray="5 5" stroke-width="4"/><g id="locator"><circle r="11" fill="#142637" stroke="#fff" stroke-width="3"/><circle r="6" fill="#59caff"/></g>'
 ui('chart').innerHTML=art
}
function locate(){
 if(!atlas.open)return
 ui('locator').setAttribute('transform','translate('+mx(hero.x)+' '+mz(hero.z)+')')
 ui('trail').setAttribute('points',[hero,...path].map(p=>mx(p.x)+','+mz(p.z)).join(' '))
 ui('location').textContent=region(hero)+' · '+(pvpSafe(hero)?'Sanctuary':'Open PvP')
}
function toggleMap(){
 if(atlas.open)return atlas.close()
 if(ui('chest').open)return
 keys.clear();menu.hidden=itemMenu.hidden=true;ui('travel').open=false
 drawAtlas();atlas.showModal();locate()
 const chart=ui('chart')
 atlas.scrollTop=chart.offsetTop+(mz(hero.z)+1014)*chart.clientHeight/1734-atlas.clientHeight/2
}
ui('mapButton').onclick=toggleMap
function chooseLand(e){
 const tile=e.target.closest('[data-land]')
 if(!tile)return
 const land=lands[Number(tile.dataset.land)]
 atlas.close()
 const counter=counters.find(c=>region(c)===land.name)
 if(counter)return walkTo(counter,counter)
 walkTo({x:land.x,z:land.name==='Highmere'?-133:land.z})
 if(path.length)say('Walking to '+land.name+' · '+land.detail)
}
ui('chart').onclick=chooseLand
ui('chart').onkeydown=e=>{
 if(e.key==='Enter'||e.key===' '){e.preventDefault();chooseLand(e)}
}

const journeys=[
 ['Town · Market',chests[0]],['Brim the Dragon',{x:39,z:-33}],
 ['Quarry · Mine copper',copper],['Farm · Harvest grain',sites.find(p=>p.job==='Grain')],['Farm · Bake apple pie',oven],
 ['Forge · Smelt ore',forge],['Deepforge · Iron & silver',iron],
 ['NW · Dawnwatch vault',chests[4]],['NE · Hushwick',{x:13,z:-33}],
 ['SW · Reedmire',{x:-39,z:33}],['SE · Rest at the inn',innDestination],
 ['House · Shared storage',chests[1]],
 ['Highmere · Fountain',{x:-13,z:-133}],...counters.map(c=>[c.title,c]),
 ['N · Bandit Ridge',{x:-13,z:-25}],['E · Rowan',{x:3,z:0}],
 ['S · Spellfen',{x:-13,z:25}],['W · Boar Hollow',{x:-30,z:0}],
 ['Far west · Briarwood',{x:-65,z:0}],['Far east · Sunfall',{x:39,z:0}]
]
for(const [title,dest] of journeys){
 const btn=document.createElement('button')
 btn.textContent=title
 btn.onclick=()=>{
  ui('travel').open=false
  if(dest===chests[1]&&!houses[0].door.open){
   const door=houses[0].door
   walkTo(door,door)
   if(interactionTarget===door)afterDoor=dest
  }else walkTo(dest,dest.kind?dest:null)
 }
 ui('routes').append(btn)
}
function interact(obj){
 if(obj.kind==='work'){
  face(hero,obj)
  say(duel.work(obj.job))
  return refresh()
 }
 if(obj.kind==='rest'){
  if(sharedWorld.serverNpcs){sharedWorld.rest=true;return}
  hero.hp=duel.maxHP
  return say('You rest at the Copper Kettle. Your health is restored.')
 }
 if(obj.kind==='storage'||obj.kind==='market')return openChest(obj)
 if(obj.kind==='loot'){
  if(obj.sharedId){
   if(lootLabels.has(obj))sharedWorld.claim=obj.sharedId
   return
  }
  if(duel.collect(obj)){
   lootLabels.get(obj).remove()
   lootLabels.delete(obj)
   say('Picked up '+contents(obj)+'.')
  }
  return
 }
 face(hero,obj)
 if(obj.kind==='door'){
  if(!distance(hero,obj))return say('Step clear of the doorway first.')
  obj.open=!obj.open
  const id=key(obj.x,obj.z)
  if(obj.open){
   blocked.delete(id)
   path=route(hero,{x:obj.x,z:obj.z-2})||[]
   say('You open the door.')
  }else{
   blocked.add(id)
   say('You close the door.')
  }
 }else if(obj.kind==='apple'){
  if(Date.now()<obj.ready)return say('The apples are still growing.')
  duel.food++;say('You pick an apple.');obj.ready=Date.now()+8000
  obj.apples.forEach(m=>m.visible=false)
  setTimeout(()=>obj.apples.forEach(m=>m.visible=true),8000)
 }
}
function updateHouses(dt){
 for(const h of houses){
  const inside=Math.abs(hero.x-h.x)<2&&Math.abs(hero.z-h.z)<2
  const entering=h.door.open&&Math.abs(hero.x-h.x)<2&&hero.z>=h.z+2&&hero.z<=h.z+3
  h.roof.visible=!(inside||entering)
  h.walls.scale.y=inside||entering?.2:1
  const hinge=h.door.hinge
  hinge.rotation.y+=((h.door.open?-Math.PI/2:0)-hinge.rotation.y)*(1-Math.exp(-dt/90))
  hinge.updateMatrixWorld()
 }
}
function occupiedTiles(){
 return new Set(enemies.filter(e=>e.hp).map(e=>key(e.x,e.z)))
}
// Start the visual step immediately. Collision, interaction and combat use
// only the committed tile. The next matching snapshot replaces this preview.
function previewWalk(){
 if(!sharedWorld.controlled||!path.length||hero.dash||arena.active)return
 const first=path[0]
 if(distance(hero,first)!==1)return
 delete hero.routePlan
 hero.waypoints=previewRoute(hero,path)
 hero.catchUp=0
 hero.walkRate=1
 hero.finalHeading=undefined
 sharedWorld.predicting=true
}
function walkTo(goal,tree=null){
 if(crossingTown)return
 if(tree?.kind==='townPortal')return travelTown(tree)
 if(tree?.kind==='portal')return portal.ask(true)
 if(guestActive&&hero.fallAt!=null)return
 if(!tree&&!interactionTarget&&!arena.active&&!duel.action&&!duel.locked&&path.length&&!distance(path.at(-1),goal))return
 arena.clearFocus()
 if(arena.active){
  if(arena.ready)arena.escapeTo={x:goal.x,z:goal.z}
  return arena.request('retreat')
 }
 if(duel.locked&&duel.rounds<3)return duel.leave()
 const occupied=occupiedTiles()
 const near=tree||occupied.has(key(goal.x,goal.z))
 const steps=route(hero,goal,near?1:0,distance,occupied)
 if(!steps)return say('That spot is blocked.')
 if(!steps.length&&!tree&&duel.locked)return say('Choose a different tile to retreat.')
 if(!duel.leave())return
 stop();path=steps;interactionTarget=tree
 previewWalk()
 const tile=steps.at(-1)||hero
 marker.position.set(tile.x,.16,tile.z)
 clicked=performance.now();marker.visible=true
}
function fitMenu(x,y,box=menu){
 box.style.left=Math.max(0,Math.min(x,innerWidth-box.offsetWidth))+'px'
 box.style.top=Math.max(0,Math.min(y,innerHeight-box.offsetHeight))+'px'
}
document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))menu.hidden=true})
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.hidden=true})
renderer.domElement.onpointerdown=e=>{
 if(e.button!==0)return
 const {hit,goal}=pick(e)
 if(hit?.peerId)return attackPlayer(hit)
 if(!arena.active)selectPlayer(null)
 if(hit?.role)return attackEnemy(hit)
 walkTo(goal,hit?.parts?hit:null)
}
renderer.domElement.oncontextmenu=e=>{
 e.preventDefault()
 const {hit,goal}=pick(e)
 menuTarget=hit
 ui('use').style.display=!hit?.role&&hit?.parts?'block':'none'
 ui('use').textContent=verb(hit)
 ui('walk').style.display=hit?.kind==='pine'?'none':'block'
 destination={x:goal.x,z:goal.z}
 ui('whisper').textContent='Whisper '+(hit?.name||'')
 ui('whisperName').textContent=(hit?.name||'')+' · local bot only'
 ui('whisper').style.display=hit?.role==='duelist'?'block':'none'
 ui('attack').style.display=hit?.role||hit?.peerId?'block':'none'
 ui('attack').textContent='Attack '+(hit?.name||'')+' · '+(duel.mode==='Magic'?duel.spell||'Choose spell':duel.gearName(duel.weapon)||'Unarmed')
 ui('options').hidden=false;ui('whisperForm').hidden=true
 menu.hidden=false;fitMenu(e.clientX,e.clientY)
}
ui('use').onclick=()=>{menu.hidden=true;walkTo(menuTarget,menuTarget)}
ui('walk').onclick=()=>{
 menu.hidden=true
 if(!menuTarget?.role&&menuTarget?.parts){
  const steps=route(hero,destination,1)
  if(steps?.length)walkTo(steps.at(-1))
 }else walkTo(destination)
}
ui('attack').onclick=()=>{menu.hidden=true;menuTarget?.peerId?attackPlayer(menuTarget):attackEnemy(menuTarget)}
function attackEnemy(enemy){
 if(guestActive&&hero.fallAt!=null)return
 arena.clearFocus()
 if(arena.active)return say('Already fighting a player.')
 menu.hidden=true
 if(duel.locked)return say('Already fighting '+bot.name+'.')
 if(!duel.target(enemy))return
 bot=enemy
 if(duel.attack(occupiedTiles())){
  marker.visible=false;path=[];interactionTarget=null
  if(!bot.hp)collectDrops(true)
  refresh()
 }
}
ui('whisper').onclick=()=>{
 ui('options').hidden=true;ui('whisperForm').hidden=false
 fitMenu(menu.offsetLeft,menu.offsetTop);ui('message').focus()
}
ui('whisperForm').onsubmit=e=>{
 e.preventDefault()
 const input=ui('message')
 if(!input.value.trim())return
 say('To '+menuTarget.name+' (local bot) · '+input.value.trim())
 input.value='';menu.hidden=true
}
function radar(){
 const {x,z}=hero
 let art='<rect x="-77" y="-174.5" width="128" height="193" fill="#63794c"/><rect x="-51.5" y="18.5" width="77" height="26" fill="#63794c"/>'
 art+='<rect x="-25.5" y="-19.5" width="24" height="39" fill="#8ca956"/><path d="'+roads+'" stroke="#cfba80" fill="none" stroke-width="1.4"/>'
 art+=townOverlay
 for(const {x,z,vertical} of crossings)art+='<rect transform="translate('+x+' '+z+') rotate('+(vertical?90:0)+')" x="-2" y="-1" width="4" height="2" fill="#dab883"/>'
 for(const h of houses)art+='<rect x="'+(h.x-2)+'" y="'+(h.z-2)+'" width="4" height="4" fill="#553e31"/>'
 for(const p of [...sites,...chests,...enemies]){
  if(p.hp===0||Math.abs(x-p.x)>20||Math.abs(z-p.z)>20)continue
  art+='<circle cx="'+p.x+'" cy="'+p.z+'" r="'+(p.role==='dragon'?1.65:p.job==='Grain'?.48:.89)+'" stroke="#312626" stroke-width=".22" fill="'+(p.role?'#ff7062':p.job?'#ffdb67':'#87eeff')+'"/>'
 }
 ui('radar').setAttribute('viewBox',[x-20,z-20,40,40].join(' '))
 ui('radar').innerHTML=art+'<g transform="translate('+x+' '+z+') rotate('+(-view.yaw*180/Math.PI)+')"><path d="M0 -4L1.8 .8L0 0L-1.8 .8Z" fill="white" stroke="#172627" stroke-width=".38"/></g><text x="'+x+'" y="'+(z-16)+'" text-anchor="middle" font-size="3.5" fill="white">N</text>'
}
const mini=ui('mini'),stick=ui('stick')
let dragCamera=null,rotated=false,steer=null
function cancelSteeringPath(){
 if(steer?.route===path)path=[]
}
function resetTouch(){
 cancelSteeringPath()
 dragCamera=steer=null
 stick.children[0].style.transform=''
}
mini.onpointerdown=e=>{
 if(dragCamera)return
 rotated=false
 if(e.pointerType==='mouse')return
 dragCamera={id:e.pointerId,x:e.clientX,y:e.clientY,...view}
 mini.setPointerCapture(e.pointerId)
}
mini.onpointermove=e=>{
 if(dragCamera?.id!==e.pointerId)return
 const dx=e.clientX-dragCamera.x,dy=e.clientY-dragCamera.y
 if(!rotated&&Math.hypot(dx,dy)<6)return
 rotated=true
 view.yaw=dragCamera.yaw+dx*.014
 view.pitch=T.MathUtils.clamp(dragCamera.pitch-dy*.008,.45,1.38)
 radar()
}
mini.onlostpointercapture=mini.onpointercancel=mini.onpointerup=e=>{
 if(dragCamera?.id===e.pointerId)dragCamera=null
}
mini.oncontextmenu=e=>e.preventDefault()
if(touchHUD?.matches){
 mini.title='Drag to rotate and tilt the camera'
 mini.setAttribute('aria-label',mini.title)
}
mini.onclick=e=>{
 if(!touchHUD?.matches&&(!rotated||e.detail===0))toggleMap()
 rotated=false
}
ui('mapClose').onclick=toggleMap
ui('zoomIn').onclick=()=>setZoom(zoom-2)
ui('zoomOut').onclick=()=>setZoom(zoom+2)
stick.onpointerdown=e=>{
 if(steer)return
 const r=stick.getBoundingClientRect()
 steer={id:e.pointerId,x:r.left+r.width/2,y:r.top+r.height/2,radius:r.width*.27,error:0}
 stick.setPointerCapture(e.pointerId)
 stick.onpointermove(e)
}
stick.onpointermove=e=>{
 if(steer?.id!==e.pointerId)return
 const dx=e.clientX-steer.x,dy=e.clientY-steer.y
 const length=Math.hypot(dx,dy),scale=steer.radius/Math.max(length,steer.radius)
 stick.children[0].style.transform='translate('+dx*scale+'px,'+dy*scale+'px)'
 steer.active=length>steer.radius*.27
 if(!steer.active)cancelSteeringPath()
 steer.angle=Math.atan2(dy,dx)
}
stick.onlostpointercapture=stick.onpointerup=stick.onpointercancel=e=>{
 if(steer?.id!==e.pointerId)return
 cancelSteeringPath()
 steer=null
 stick.children[0].style.transform=''
}
function steerPlayer(){
 if(!steer?.active)return
 if(atlas.open||ui('chest').open)return resetTouch()
 if(duel.locked&&duel.rounds<3){
  if(steer.warned!==duel.rounds)duel.leave()
  steer.warned=duel.rounds
  return
 }
 // Manual steering owns the path, while attacks still run on the combat clock.
 afterDoor=null;marker.visible=false;path=[];interactionTarget=null
 // Distribute cardinal steps in proportion to the camera-relative direction.
 const angle=steer.angle-view.yaw,x=Math.cos(angle),z=Math.sin(angle)
 steer.error+=Math.abs(x)/(Math.abs(x)+Math.abs(z))
 const horizontal=steer.error>=.5
 if(horizontal)steer.error--
 const occupied=occupiedTiles()
 for(const useX of [horizontal,!horizontal]){
  if(Math.abs(useX?x:z)<.15)continue
  const nx=hero.x+(useX?Math.sign(x):0),nz=hero.z+(useX?0:Math.sign(z))
  if(!open(nx,nz)||occupied.has(key(nx,nz)))continue
  if(duel.leave()){
   path=[{x:nx,z:nz}]
   // Give the server a short runway for a held cardinal direction. A turn
   // or release replaces only the stick's own path, never a later tap.
   if(sharedWorld.controlled){
    if(!steer.route||distance(steer.route[0]??hero,path[0]))previewWalk()
    steer.route=path
    if(Math.abs(useX?z:x)<.15){
     for(let i=2;i<=3;i++){
      const tile={x:hero.x+i*(nx-hero.x),z:hero.z+i*(nz-hero.z)}
      if(!open(tile.x,tile.z)||occupied.has(key(tile.x,tile.z)))break
      path.push(tile)
     }
    }
   }
  }
  break
 }
}
const chatLine=ui('chatLine'),bubble=ui('bubble')
const nameInput=ui('playerName'),talk=ui('talk')
const cleanName=value=>value.replace(/[^a-zA-Z0-9_ -]/g,'').replace(/^[ -]+/,'').trim().slice(0,16).trim()
let displayName='',bubbleTimer
try{displayName=cleanName(localStorage.getItem('ogscape.name')||'')}catch{}
nameInput.value=displayName
nameInput.onkeydown=e=>{if(e.key==='Enter')nameInput.blur()}
nameInput.onchange=()=>{
 displayName=nameInput.value=cleanName(nameInput.value)
 try{localStorage.setItem('ogscape.name',displayName)}catch{}
 if(guestActive&&displayName)network.rename(displayName)
}
function openChat(){
 keys.clear()
 chatLine.hidden=false
 chatLine.focus()
}
talk.onclick=()=>openChat()
chatLine.onblur=()=>{chatLine.hidden=true}
chatLine.onkeydown=e=>{
 if(e.key!=='Enter'&&e.key!=='Escape'||e.isComposing)return
 e.stopPropagation();e.preventDefault()
 const msg=chatLine.value.replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/gu,'').trim()
 if(e.key==='Enter'&&msg){
  const result=network.speak(msg)
  if(result==='busy'||result==='connecting'){
   say(result==='busy'?'Wait a moment before speaking again.':'Connecting… try again shortly.','warning')
   return
  }
  bubble.textContent=msg;bubble.hidden=false;say('You · '+msg)
  clearTimeout(bubbleTimer)
  bubbleTimer=setTimeout(()=>bubble.hidden=true,4500)
 }
 chatLine.value='';chatLine.hidden=true;chatLine.blur()
}
function collectDrops(alive){
 if(!duel.shared&&alive&&!bot.hp)showLoot(duel.ground.get(key(bot.x,bot.z)))
 if(duel.ground.size){
  const pickup=duel.collectNearby()
  for(const pile of pickup.changed){
   if(pile.items.size)showLoot(pile)
   else{
    lootLabels.get(pile)?.remove()
    lootLabels.delete(pile)
    if(interactionTarget===pile)stop()
   }
  }
  if(pickup.items.size)say((alive&&!bot.hp?bot.name+' defeated. ':'')+'Auto-picked up '+contents(pickup)+'.')
 }
}
function chargeDash(actor,steps,duration,target){
 const pos=actor.model.position
 const points=[{x:pos.x,z:pos.z},...steps]
 if(!steps.length){
  const {x,z}=actor
  points.push({x:x+.38*(target.x-x),z:z+.38*(target.z-z)},{x,z})
 }
 actor.dash={start:performance.now(),duration,points,target}
}
duel.onCharge=(steps,duration,target)=>{
 if(sharedWorld.controlled)sharedWorld.charge=enemies.indexOf(target)
 chargeDash(hero,steps,duration,target)
}
function tick(){
 if(sharedWorld.recovering)return
 if(guestActive&&hero.fallAt!=null){
  stop()
  ui('life').textContent='0 / '+duel.maxHP
  ui('lock').textContent='Defeated · Returning to Alderford…'
  return
 }
 if(steer?.active)arena.clearFocus()
 if(arena.active){
  if(steer?.active&&arena.ready)arena.request("retreat")
  arena.step()
 }else steerPlayer()
 if(!duel.locked){
  if(duel.action&&!steer?.active){
   path=duel.approach(occupiedTiles())
  }
  if(path.length){
   const occupied=occupiedTiles()
   if(occupied.has(key(path[0].x,path[0].z))){
    const end=path.at(-1)
    path=route(hero,end,occupied.has(key(end.x,end.z))?1:0,distance,occupied)||[]
    if(!path.length)return stop()
   }
   if(!sharedWorld.controlled){
    const next=path.shift()
    face(hero,next);Object.assign(hero,next)
   }
  }else if(interactionTarget){
   const obj=interactionTarget,follow=afterDoor
   stop()
   interact(obj)
   if(follow&&obj.open)walkTo(follow,follow)
  }
 }
 const alive=bot.hp
 duel.tick()
 collectDrops(alive)
 if(duel.locked){stop();face(hero,bot);face(bot,hero)}
 if(duel.respawn&&duel.action)stop()

 ui('ready').textContent=duel.weapon==='Staff'&&duel.staffMelee?'Staff melee · '+(duel.spell||'No spell'):duel.mode==='Magic'?'Staff · '+(duel.spell||'Select spell')+(duel.cooldown>duel.clock?' · '+((duel.cooldown-duel.clock)/5).toFixed(1)+'s':''):duel.mode==='Bow'?duel.bowMode+' · '+(duel.launching?'Unlimited rockets':duel.stock.Arrows+' arrows'):''
 locate()
 radar()
 const remaining=3-duel.rounds
 for(const id of ['retreat','lock'])ui(id).classList.toggle('warning',duel.locked&&remaining>0)
 ui('retreat').textContent=duel.locked?(remaining>0?'⚠ You can’t run away yet · '+remaining+' melee round'+(remaining===1?'':'s')+' left':'Free to retreat · Click ground to run'):''
 ui('place').textContent=region(hero)+' · '+(pvpSafe(hero)?'Sanctuary':'Open PvP')
 ui('level').textContent='Lv '+duel.characterLevel
 const life=ui('life')
 life.textContent=hero.hp+' / '+duel.maxHP
 life.style.setProperty('--tint','hsl('+120*hero.hp/duel.maxHP+' 63% 37%)')
 ui('stats').textContent='Apples '+duel.food+' · '+duel.goods.Coins.toLocaleString()+' gold'
 ui('lock').textContent=arena.stage==='locked'&&!arena.ready?'Locked · '+arena.bout.rounds+'/3 rounds':duel.locked?(duel.rounds<3?'Locked · '+duel.rounds+'/3 rounds':'Click away to retreat'):duel.stun>duel.clock?bot.name+' stunned':'Free movement'
 refresh()
}
// Measure only when the HUD changes size, never on every animation frame.
if(typeof ResizeObserver!=='undefined'){
 const combat=ui('quickCombat'),header=combat.parentElement,prayers=ui('prayers')
 const layout=new ResizeObserver(()=>{
  const panel=(combat.hidden?header:combat).getBoundingClientRect()
  const overlaps=prayers.getBoundingClientRect().left<panel.right+8
  prayers.style.setProperty('--half-stack',prayers.offsetHeight/2+'px')
  prayers.style.setProperty('--panel-bottom',overlaps?(panel.bottom+10)+'px':'0px')
 })
 for(const el of [header,combat,prayers,document.documentElement])layout.observe(el)
}
function project(el,pos,h){
 v.copy(pos);v.y+=h;v.project(camera)
 el.style.left=(1+v.x)*50+'%'
 const top=(1-v.y)*50+'%'
 if(el.id==='prayers')el.style.setProperty('--player-y',top)
 else el.style.top=top
 // The vitals bar is translated up by its full height, so top is its bottom edge.
 if(el.id==='vitals')ui('prayers').style.setProperty('--vitals-bottom',top)
}
// A new player life is a teleport even when spawn is just across the bridge.
function syncPlayerLife(a,state){
 if(state.life==null)return
 const respawn=a.life!=null&&state.life!==a.life
 a.life=state.life
 if(!respawn&&state.hp!==0)return
 if(!respawn&&a.fallAt!=null)return
 a.x=state.x;a.z=state.z;a.hp=state.hp
 a.dash=null
 a.waypoints=[]
 delete a.routePlan
 a.model.position.set(a.x,.1,a.z)
 if(a===hero){
  stop();resetTouch();duel.reset()
  arena.clearFocus()
  arena.escapeTo=arena.command=arena.ability=undefined
  sharedWorld.predicting=false
  sharedWorld.hits=[]
  sharedWorld.claim=sharedWorld.charge=sharedWorld.swing=undefined
  sharedWorld.rest=false
  duel.barrier=0
  selectPlayer(null)
 }
 if(state.hp===0){
  // Hold the last tile until the killing swing or projectile arrives.
  const last=effects.findLast(e=>e.b===a&&e.life===a.life&&e.damage>0)
  a.fallAt=Math.max(performance.now(),last?last.start+last.duration:0)
 }else{
  resetPose(a)
  a.splat.hidden=true
 }
}
// Two-link arm solver in torso space, shared by grip and face poses.
function reachHand(a,i,dx,dy,dz){
 const reach=Math.min(.592,Math.hypot(dx,dy,dz))
 const bend=Math.acos(T.MathUtils.clamp((reach*reach-.292**2-.3**2)/(2*.292*.3),-1,1))
 const lift=Math.atan2(.3*Math.sin(bend),.292+.3*Math.cos(bend))
 a.arms[i].rotation.set(lift-Math.atan2(Math.hypot(dx,dz),-dy),Math.atan2(dx,dz),0,'YXZ')
 a.elbows[i].rotation.x=-bend
}
function playerCollapse(a,elapsed){
 const ease=(start,end)=>{
  const t=T.MathUtils.clamp((elapsed-start)/(end-start),0,1)
  return t*t*(3-2*t)
 }
 const kneel=ease(0,335),cover=ease(100,470),bow=ease(270,590)
 const drop=ease(645,1080),settle=ease(1050,1210)
 const impact=Math.sin(Math.PI*ease(1060,1190))
 const {gear,twoHander,launcher,cloak}=a.kit
 for(const item of Object.values(gear))item.visible=false
 twoHander.visible=launcher.visible=false
 cloak.rotation.x=.14*(1-drop)
 // Bend the shins back, then pivot over the planted knees.
 const thigh=1.34*drop-.12*kneel*(1-drop)
 const shin=1.53*kneel
 const hip=.39*Math.cos(thigh)+.43*Math.cos(shin)+.05*kneel+.022*impact
 const back=-.39*Math.sin(thigh)
 a.waist.position.set(0,hip+.08,back)
 a.waist.rotation.set(.12*kneel+.21*bow+1.19*drop-.06*impact,0,.04*bow*(1-drop))
 const nod=.34*bow-.26*drop
 a.head.rotation.set(nod,.12*settle,0)
 for(let i=0;i<2;i++){
  const side=i?1:-1
  a.legs[i].position.set(side*(.117+.036*kneel),hip,back)
  a.legs[i].rotation.set(thigh,0,0)
  a.knees[i].rotation.x=shin-thigh
  // Raise each glove in front of the chest before bringing it to the eyes.
  const arm=a.arms[i]
  const z=.276*Math.cos(nod)*cover+.22*Math.sin(Math.PI*cover)+.04*(1-cover)
  const y=(1.62-.276*Math.sin(nod)-arm.position.y)*cover-.56*(1-cover)
  reachHand(a,i,(side*.075-arm.position.x)*cover,y,z)
 }
}
function fallenPose(a,now){
 const {fall,buckle,impact,fold,settle}=collapse(now-a.fallAt,a.role)
 const pos=a.model.position
 a.blade.visible=false
 const beast=a.role==='hog'||a.wings
 if(a.kit)playerCollapse(a,now-a.fallAt)
 else if(beast){
  const large=a.role==='dragon'
  const radius=large?.91:a.wings?.39:.48
  const angle=fall*1.57-.08*impact
  const height=large?1.1:a.wings?.47:.57
  a.body.rotation.z=angle
  a.body.position.set(height*Math.sin(angle)-radius*.45*fall,
   (radius-.06)*Math.sin(angle)-height*.18*buckle+.035*impact,0)
  a.legs.forEach((leg,i)=>leg.rotation.x=(i%2?1:-1)*(.68*fold-.27*settle))
  if(a.wings)for(const [i,wing] of a.wings.entries()){
   const side=i?1:-1
   wing.rotation.z=side*.48*(1-fold)
   wing.rotation.y=side*(large?1.65:.55)*fold
  }
 }else{
  // Lower the hips, extend the legs, and let the shoulders follow.
  const hip=.82-.67*fall-.19*buckle+.035*impact
  const back=-.58*fall-.1*buckle
  a.waist.position.set(0,hip+.08,back)
  a.waist.rotation.set(-1.57*fall+.24*buckle+.08*impact,0,.08*buckle)
  a.head.rotation.set(.3*buckle,.43*settle,.09*settle)
  for(let i=0;i<2;i++){
   const side=i?1:-1
   a.legs[i].position.set(side*.117,hip,back)
   a.legs[i].rotation.set(-1.54*fall-.64*buckle,0,side*.16*fall)
   a.knees[i].rotation.x=.11+1.2*buckle
   a.arms[i].rotation.set(.13-.52*buckle-.18*fall,0,side*(.07+.77*fold-.4*settle))
   a.elbows[i].rotation.x=-.31-.45*buckle+.24*settle
  }
 }
 a.splat.hidden=now-a.hurt>560
 if(!a.splat.hidden)project(a.splat,pos,(a.role==='dragon'?3.6:beast?1.35:1.9)+(now-a.hurt)/650)
}
function resetPose(a){
 a.fallAt=null
 a.model.position.set(a.x,.1,a.z)
 a.moving=0
 a.start=a.hurt=-1000
 a.body.rotation.z=0
 if(a.role==='hog'||a.wings){
  a.body.position.set(0,0,0)
  for(const wing of a.wings||[])wing.rotation.y=0
 }else{
  for(const [i,leg] of a.legs.entries()){
   leg.position.x=i?.117:-.117
   leg.position.y=.82
   leg.position.z=0
   leg.rotation.z=0
  }
 }
}
function pose(a,now,dt){
 if(a.fallAt!=null){
  if(a.hp&&!(guestActive&&a===hero))resetPose(a)
  else if(now>=a.fallAt)return fallenPose(a,now)
 }
 const pos=a.model.position
 if(a.dash){
  const {start,duration,points,target}=a.dash
  const progress=(now-start)/duration
  const point=dashPoint(points,progress),ahead=dashPoint(points,progress+.035)
  pos.set(point.x,.1,point.z)
  if(progress>.85||points.length===3&&distance(a,points[0])<.5)face(a,target)
  else a.heading=Math.atan2(ahead.x-point.x,ahead.z-point.z)
  if(progress>=1)a.dash=null
 }
 let travel=0
 if(a.waypoints){
  if(!a.dash)travel=advancePeer(a,dt)
 }else{
  v.set(a.x,.1,a.z)
  const dist=pos.distanceTo(v)
  if(!a.dash&&dist>3)pos.copy(v)
  travel=a.dash||dist>3?0:Math.min(dist,dt*.005)
  if(travel){
   if(a!==hero&&!duel.locked&&now-a.start>450)a.heading=Math.atan2(a.x-pos.x,a.z-pos.z)
   pos.lerp(v,travel/dist)
  }
 }
 a.stride+=travel*Math.PI
 const turn=a.heading-a.model.rotation.y
 a.model.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt/55))
 if(a.dash)a.stride+=dt*.029
 a.moving+=((a.dash||travel>0?1:0)-a.moving)*(1-Math.exp(-dt/55))
 const walk=Math.sin(a.stride)*a.moving
 const lift=Math.cos(a.stride)*a.moving
 if(a.wings)for(const [i,wing] of a.wings.entries())wing.rotation.z=(i?1:-1)*(.48+.24*Math.sin(now/240)+.37*a.moving)
 if(a.role==='hog'||a.wings){
  a.body.position.z=.29*Math.sin(Math.PI*Math.min(1,(now-a.start)/420))
  a.body.position.y=.04*Math.abs(walk)
  a.legs.forEach((leg,i)=>leg.rotation.x=walk*(i===0||i===3?1:-1)*.58)
  a.splat.hidden=now-a.hurt>560
  if(!a.splat.hidden)project(a.splat,pos,(a.role==='dragon'?3.6:1.35)+(now-a.hurt)/650)
  return
 }
 const clip=a.clip||'Melee:Controlled'
 const elapsed=now-a.start
 const m=motion(clip,elapsed)
 const recoil=Math.sin(Math.PI*T.MathUtils.clamp((now-a.hurt)/315,0,1))
 const melee=a.kind==='Melee'
 const breath=a.role==='wraith'?.16+.09*Math.sin(now*.004):.007*Math.sin(now*.0026+a.x*.03)*(1-a.moving)
 const effort=Math.min(1,m.arm+m.guard)
 const twist=m.twist*.74+walk*.105
 a.waist.position.set(walk*.019,.9+breath+Math.abs(walk)*.034-m.dip*.48,m.lunge*.56-recoil*.067)
 a.waist.rotation.set(m.lean*.68-recoil*.17+a.moving*.066,twist,m.roll-walk*.025)
 a.head.rotation.set(-a.waist.rotation.x*.48,-twist*.7,0)
 for(let i=0;i<2;i++){
  const side=i?1:-1
  const bend=Math.max(0,lift*side)*.76
  a.legs[i].rotation.x=-side*walk*.54-bend*.47-.055-effort*.08
  a.knees[i].rotation.x=.11+bend+effort*.16
 }
 const attacking=m.arm
 const guarding=m.guard
 a.arms[0].rotation.set(-walk*.36-attacking*.74+.13,0,m.spread*.75-.06,'XYZ')
 a.arms[1].rotation.set(walk*.36-guarding*.71+.13,0,m.brace*.79+.06,'XYZ')
 a.elbows[0].rotation.x=-.31-attacking*.24-.11*a.moving
 a.elbows[1].rotation.x=-.31-guarding*.29-.11*a.moving
 a.blade.visible=!a.kit&&a.role!=='mage'&&melee&&elapsed<clips[clip][0]
 if(a.kit){
  const {gear,strings,worn,helm,cloak,twoHander,launcher,poseTwoHander}=a.kit
  const outfit=a===hero?duel:a.outfit
  if(clip.startsWith('Fist:')&&elapsed<clips[clip][0]){
   a.elbows[0].rotation.x+=m.extend
   a.arms[0].rotation.y=m.sweep
  }
  const draw=m.draw
  gear.Shield.rotation.y=clip==='Melee:Defensive'?-m.guard:0
  gear['Steel sword'].rotation.x=m.wrist
  strings.forEach((part,i)=>{
   part.position.z=-.12-.19*draw
   part.rotation.x=(i?1:-1)*Math.atan2(.38*draw,.64)
   part.scale.y=Math.hypot(.64,.38*draw)/.64
  })
  for(const [name,parts] of Object.entries(worn))for(const m of parts)m.visible=outfit.armor[name]
  helm.visible=outfit.armor.Helm
  cloak.visible=outfit.armor.Cloak
  cloak.rotation.x=.14+a.moving*.25+walk*.09
  twoHander.visible=outfit.weaponSpec?.type==='two-handed sword'
  if(twoHander.visible)poseTwoHander(clip,elapsed,walk)
  launcher.visible=outfit.launching
  if(launcher.visible){
   const kick=clip.startsWith('Bow:')?Math.max(0,1-Math.abs(elapsed-clips[clip][1]-45)/135):0
   launcher.position.set(-.37,1.54,-kick*.2)
   launcher.rotation.x=-kick*.18
   a.arms[0].rotation.set(-1.3-kick*.15,0,-.12)
   a.arms[1].rotation.set(-1.27,-.65,.17)
   a.elbows[0].rotation.x=-.83
   a.elbows[1].rotation.x=-.46
  }
  for(const [name,model] of Object.entries(gear)){
   model.visible=name==='Shield'?outfit.shield:name===outfit.weapon&&!outfit.launching&&!twoHander.visible
   if(name==='Bow'||name==='Staff')model.rotation.x=-a.arms[0].rotation.x-a.elbows[0].rotation.x+(name==='Staff'?(melee?m.arm:m.wrist):0)
  }
 }
 a.splat.hidden=now-a.hurt>560
 if(!a.splat.hidden)project(a.splat,pos,1.9+(now-a.hurt)/650)
}
// Visitors use the local walking rig, with separate player targeting and no save data.
// Only currently visible slots cross the network. Never serialize the save.
function publicAppearance(){
 const slots=[duel.weapon,duel.shield&&'Shield',...Object.keys(duel.armor).filter(slot=>duel.armor[slot])]
 const kit=slots.filter(Boolean).map(slot=>duel.fitted[slot]||slot).join('|')
 return {...(sharedWorld.serverNpcs?{xp:duel.xp,style:duel.style}:{}),name:displayName,kit,hp:hero.hp,max:duel.maxHP,level:duel.characterLevel}
}
function visitorOutfit(kit){
 const outfit={armor:{Helm:false,Cloak:false,Mail:false,Greaves:false,Boots:false},fitted:{},shield:false,weapon:null}
 for(const item of kit.split('|')){
  const spec=Object.hasOwn(catalog,item)?catalog[item]:null
  const slot=spec?.slot??item
  if(weapons.includes(slot))outfit.weapon=slot
  else if(slot==='Shield')outfit.shield=true
  else if(Object.hasOwn(outfit.armor,slot))outfit.armor[slot]=true
  else continue
  if(spec)outfit.fitted[slot]=item
 }
 outfit.weaponSpec=catalog[outfit.fitted[outfit.weapon]]
 outfit.launching=outfit.weaponSpec?.type==='rocket'
 if(outfit.weapon==='Bow'||outfit.weaponSpec?.two)outfit.shield=false
 return outfit
}
const visitors=new Map(),peerVolumes=new Set()
const peerCylinder=new T.CylinderGeometry(.7,.7,2.2,12)
const peerMaterial=new T.MeshBasicMaterial({visible:false})
const playerRing=new T.Mesh(new T.RingGeometry(.68,.78,40),new T.MeshBasicMaterial({color:0x72ffde,side:T.DoubleSide}))
playerRing.rotation.x=-Math.PI/2
playerRing.position.y=.06
let selectedPlayer=null
function attackPlayer(player){
 if(guestActive&&hero.fallAt!=null)return
 if(visitors.get(player.peerId)!==player||!player.hp)return
 if(arena.bout){
  if(sharedWorld.serverNpcs&&arena.bout.foe===player.peerId&&!arena.command)arena.command='attack'
  return
 }
 if(!duel.shared||!player.pvp||player.dueling)return
 if(!openPvp(hero,player))return say('Both players must be outside Alderford.')
 if(duel.locked&&!duel.leave())return
 if(arena.focus===player.peerId)return arena.fire()
 const opener=duel.opener
 arena.clearFocus()
 stop();duel.reset()
 selectPlayer(player)
 arena.focus=player.peerId
 arena.ability=opener
 arena.step()
}
function selectPlayer(player){
 if(selectedPlayer){
  selectedPlayer.model.remove(playerRing)
  selectedPlayer.label.classList.toggle('targeted',false)
 }
 selectedPlayer=player
 if(player){
  player.model.add(playerRing)
  player.label.classList.toggle('targeted',true)
 }
}

const lastVolley=new Map()
function showVisitors(players,volleys=[]){
 const ids=new Set(players.map(p=>p.id))
 for(const [id,a] of visitors)if(!ids.has(id)){
  if(selectedPlayer===a)selectPlayer(null)
  peerVolumes.delete(a.selectionVolume)
  scene.remove(a.model)
  a.kit.dispose()
  a.label.remove()
  a.splat.remove()
  visitors.delete(id)
 }
 for(const player of players){
  const {id,x,z}=player
  let a=visitors.get(id)
  if(!a){
   a=actor(x,0x199e88,false)
   a.kit=createKit(a)
   a.peerId=id
   a.selectionVolume=new T.Mesh(peerCylinder,peerMaterial)
   a.selectionVolume.position.y=1.05
   a.selectionVolume.userData=a
   a.model.add(a.selectionVolume)
   peerVolumes.add(a.selectionVolume)
   a.model.position.set(x,.1,z)
   a.label=document.createElement('button')
   a.caption=document.createElement('span')
   a.words=document.createElement('span')
   a.words.className='words'
   a.words.hidden=true
   a.label.append(a.caption,a.words)
   a.label.title=player.pvp?'Target and attack player':'Nearby player'
   a.label.onclick=()=>attackPlayer(a)
   a.label.className='enemyTag peer'
   a.label.hidden=true
   document.body.append(a.label)
   visitors.set(id,a)
  }
  const {kit='',level,hp,max,attack}=player
  if(a.lastKit!==kit){
   a.lastKit=kit
   a.outfit=visitorOutfit(kit)
   a.kit.updateKit(a.outfit)
  }
  a.name=player.name||'Player '+id.slice(0,4).toUpperCase()
  const speech=player.speech
  if(speech&&speech.seq!==a.lastSpeech){
   a.lastSpeech=speech.seq
   a.words.textContent=speech.text
   a.words.hidden=false
   a.hideWords=performance.now()+4500
   say(a.name+' · '+speech.text,'speech')
  }
  a.pvp=player.pvp
  if(sharedWorld.serverNpcs&&player.dueling&&!a.dueling){
   a.waypoints=[]
   delete a.routePlan
  }
  a.dueling=player.dueling
  a.fx=player.fx
  a.hp=hp??1
  syncPlayerLife(a,player)
  if(!a.hp&&selectedPlayer===a)selectPlayer(null)
  const caption=a.name+(level?' · Lv '+level+' · '+hp+'/'+max+' HP':'')
  if(a.caption.textContent!==caption)a.caption.textContent=caption
  if(attack&&attack.seq!==a.lastAttack&&Object.hasOwn(clips,attack.clip)){
   a.lastAttack=attack.seq
   a.clip=attack.clip
   a.kind=a.clip.split(':')[0]
   a.start=performance.now()
  }
  setPeerMotion(a,player)
 }
 const active=new Set(volleys.map(v=>v.id))
 for(const id of lastVolley.keys())if(!active.has(id))lastVolley.delete(id)
 for(const {id,x,z,seq,list} of volleys){
  if(lastVolley.get(id)===seq)continue
  lastVolley.set(id,seq)
  playStrikes({id,x,z,list})
 }
}
function playStrikes({id,x,z,list}){
 const shooter=id===arena.id?hero:visitors.get(id)??{x,z,model:{position:new T.Vector3(x,.1,z)}}
 list.forEach((shot,i)=>{
  const target=enemies[shot.id]
  const style=Object.hasOwn(bowModes,shot.style)?shot.style:'Accurate'
  const clip=shot.kind==='Melee'?'Melee:Controlled':shot.kind==='Bow'?'Bow:'+style:shot.kind
  if(target&&target.life===shot.life&&Object.hasOwn(clips,clip)){
   animate(shooter,target,shot.kind,shot.damage,false,0,i&&shot.kind==='Bow'?'Double Tap':shot.special||'',{...shot,style})
  }
 })
}
// Keep online drops separate from the solo auto-pickup map. Only a private
// receipt can add items, even when two players reach a pile together.
// PvP is a separate target from the local NPC duel. Only server snapshots
// change duel HP, advance rounds or confirm spending supplies.
const arena={
 spent:{},due:Infinity,root:0,
 get stage(){return this.bout?.stage},
 get active(){return !!this.focus||this.stage==='locked'},
 get foe(){return visitors.get(this.bout?.foe??this.focus)},
 get ready(){return this.bout?.rounds>=3&&performance.now()>=this.root},
 profile(){
  return {enabled:true,
   guard:duel.barrier?duel.shieldReady:undefined,
   mode:duel.mode,prayer:duel.prayer,style:duel.bowMode,spell:duel.spell,
   stock:{Apple:duel.food,Pie:duel.goods.Pie,...duel.stock}}
 },
 outgoing(){
  const profile=this.profile()
  this.sent=JSON.stringify(profile)
  const command=this.command
  const ability=command==='attack'?this.ability??undefined:undefined
  if(ability)this.ability=undefined
  this.command=undefined
  return {...profile,command,ability,target:this.bout?.foe??this.focus,seen:this.seen}
 },
 dirty(){
  return this.command||performance.now()>=this.due||
   this.sent!==JSON.stringify(this.profile())
 },
 clearFocus(){
  if(!this.focus)return
  this.focus=this.ability=undefined
  if(this.command==='attack')this.command=undefined
  selectPlayer(null)
  path=[]
 },
 fire(){
  if(!this.focus||this.command||!this.foe)return
  const charge=this.ability==='Steel sword'&&rangeDistance(hero,this.foe)<=chargeRange
  if(!charge&&this.closing())return
  if(!this.ability&&performance.now()<this.next)return
  this.command='attack'
  this.next=performance.now()+1000
 },
 request(command){
  if(this.command&&command!=='retreat')return
  if(command==='retreat'&&this.stage==='locked'&&!this.ready){
   return say(performance.now()<this.root?'Rooted.':'Finish three rounds before retreating.','warning')
  }
  if(command==='Apple'||command==='Pie'){
   if(!this.profile().stock[command])return say('No '+command+' left.')
   if(hero.hp>=duel.maxHP)return say('Already at full health.')
   if(this.bout)say(command+' queued for the next round.')
  }
  this.command=command
 },
 leave(){
  this.bout=this.command=this.seen=this.id=this.sent=this.escapeTo=undefined
  hero.lastDuel=undefined
  this.spent={}
  this.due=Infinity
  this.clearFocus()
  this.next=0
 },
 apply(state){
  const now=performance.now(),old=this.stage,previousFoe=this.bout?.foe
  if(state.id!==this.id){this.spent={};this.seen=undefined;this.id=state.id}
  this.bout=state.bout
  if(this.bout){
   // A movement push or the opening hit may arrive between keydown and send.
   if((this.focus??previousFoe)!==this.bout.foe){
    this.ability=undefined
    if(this.command==='attack')this.command=undefined
   }
   this.focus=undefined
  }
  this.root=now+(state.rooted||0)
  this.next=now+(this.bout?.wait??state.reload??0)
  this.due=this.bout?now+this.bout.expires:Infinity
  if(this.stage==='locked')this.due=Math.min(this.due,this.next)
  if(this.bout&&this.active){
   if(old!==this.stage){
    if(sharedWorld.serverNpcs){
     sharedWorld.predicting=false
     this.escapeTo=null
     hero.waypoints=[]
     delete hero.routePlan
    }
    stop();duel.reset();resetTouch()
   }
   if(this.foe&&selectedPlayer!==this.foe)selectPlayer(this.foe)
   hero.hp=state.hp
   if(state.guard?.token===duel.shieldReady)duel.barrier=Math.min(duel.barrier,state.guard.hp)
   if(!sharedWorld.serverNpcs&&this.stage==='locked'&&(!this.closing()||this.root>now||distance(hero,state)>3)){
    hero.x=state.x;hero.z=state.z
   }
  }
  for(const [key,total] of Object.entries(state.spent)){
   const n=total-(this.spent[key]||0)
   if(n<=0)continue
   if(key==='Apple')duel.food=Math.max(0,duel.food-n)
   else if(key==='Pie')duel.goods.Pie=Math.max(0,duel.goods.Pie-n)
   else duel.stock[key]=Math.max(0,duel.stock[key]-n)
  }
  this.spent=state.spent
  if(state.result&&state.result.revision!==this.seen){
   this.seen=state.result.revision
   hero.hp=state.hp
   if(state.guard?.token===duel.shieldReady)duel.barrier=Math.min(duel.barrier,state.guard.hp)
   if(state.result.message==='Defeated'){
    this.clearFocus()
    stop();duel.reset();hero.dash=null
    Object.assign(hero,{x:state.x,z:state.z})
   }else if(state.result.message==='Victory')this.clearFocus()
  }
  if(old&&!this.bout){
   this.command=this.ability=undefined
   const goal=this.escapeTo
   this.escapeTo=null
   selectPlayer(null)
   if(goal&&state.result?.message!=='Defeated')walkTo(goal)
  }
  this.play(hero,state.fx)
  for(const peer of visitors.values())this.play(peer,peer.fx)
 },
 play(actor,fx){
  if(!fx||actor.lastDuel===fx.revision)return
  actor.lastDuel=fx.revision
  if(actor===hero&&fx.food)say('Ate '+fx.food+' · +'+fx.heal+' HP')
  if(actor===hero&&fx.empty){this.clearFocus();say('Check your arrows, spell and runes.','warning')}
  if(actor===hero&&fx.special){
   const slot=Object.keys(abilities).find(k=>abilities[k]===fx.special)
   if(slot)duel.abilityReady[slot]=duel.clock+75
  }
  const target=fx.foe===this.id?hero:visitors.get(fx.foe)
  if(!target||!fx.kind)return
  if(fx.special==='Charge'){
   const {x,z}=actor.model.position
   // The combat event can arrive before the next position patch.
   const end=fx.landing??{x:actor.x,z:actor.z}
   const gap=Math.hypot(end.x-x,end.z-z)
   chargeDash(actor,gap<.5?[]:[end],fx.duration??(280+85*Math.sqrt(gap)),target)
  }
  animate(actor,target,fx.kind,fx.damage,false,fx.absorbed,fx.second?'':fx.special,fx)
  if(fx.second)animate(actor,target,fx.kind,fx.second.damage,false,fx.second.absorbed,'Double Tap',fx)
 },
 closing(){
  const target=this.foe
  return target&&(!distance(hero,target)||(duel.reach===1?distance(hero,target)!==1:rangeDistance(hero,target)>duel.reach))
 },
 step(){
  path=[]
  const enemy=this.foe
  if(this.focus){
   if(!enemy||!enemy.hp||enemy.dueling||!openPvp(hero,enemy))return this.clearFocus()
   this.fire()
   if(this.command==='attack'){face(hero,enemy);return}
  }
  if(!enemy)return
  face(hero,enemy)
  if(!this.closing()||performance.now()<this.root||this.command==='retreat')return
  const occupied=occupiedTiles()
  if(distance(hero,enemy)===0){
   const step=[[1,0],[-1,0],[0,1],[0,-1]].map(([x,z])=>({x:hero.x+x,z:hero.z+z}))
    .find(t=>open(t.x,t.z)&&!pvpSafe(t)&&!occupied.has(key(t.x,t.z)))
   if(step)path=[step]
   return
  }
  const steps=route(hero,enemy,duel.reach,duel.reach===1?distance:rangeDistance,occupied)
  const next=steps?.[0]
  if(next&&!pvpSafe(next)){
   const boundary=steps.findIndex(pvpSafe)
   path=this.stage==='locked'?[next]:boundary<0?steps:steps.slice(0,boundary)
  }
 }
}
const sharedPiles=new Map()
const linkKey=saveKey+'.lastOnline'
const sharedWorld={
 portalDenied(){finishTravel('Travel unavailable. Move closer or finish combat.')},
 connectionLost(lost){
  if(lost)finishTravel()
  this.recovering=lost
  ui('reconnecting').hidden=!lost
  keys.clear()
  resetTouch()
  stop()
  this.predicting=false
  this.hits=[]
  this.charge=this.claim=this.swing=undefined
  this.rest=false
  arena.clearFocus()
  arena.command=arena.ability=arena.escapeTo=undefined
  hero.waypoints=[]
  delete hero.routePlan
 },
 useSolo(){
  if(!saving||localStorage.getItem(saveKey)!==lastSave)return false
  const synced=localStorage.getItem(linkKey)
  if(synced===null)return true
  return synced!==duel.progress()
 },
 progress(){return duel.progress()},
 enterGuest({progress,hp,primary}){
  this.linked=primary&&saving
  if(this.linked){
   try{
    if(localStorage.getItem(saveKey)!==lastSave)this.linked=false
    else if(!localStorage.getItem(saveKey+'.beforeLink'))localStorage.setItem(saveKey+'.beforeLink',duel.progress())
   }catch{this.linked=false}
  }
  guestActive=true
  hero.life=0
  this.guest={progress:duel.progress(),x:hero.x,z:hero.z,hp:hero.hp,ground:duel.ground,
   abilityReady:duel.abilityReady,shieldReady:duel.shieldReady}
  for(const pile of duel.ground.values()){
   lootLabels.get(pile)?.remove()
   lootLabels.delete(pile)
  }
  duel.ground=new Map()
  duel.abilityReady={'Steel sword':0,Bow:0,Staff:0}
  duel.shieldReady=duel.barrier=0
  duel.restoreProgress(JSON.parse(progress))
  hero.hp=hp
  stop()
  refresh()
 },
 exitGuest(){
  if(!this.guest)return
  const {progress,x,z,hp,ground,abilityReady,shieldReady}=this.guest
  if(!this.linked)duel.restoreProgress(JSON.parse(progress))
  for(const pile of duel.ground.values()){
   lootLabels.get(pile)?.remove()
   lootLabels.delete(pile)
  }
  Object.assign(duel,{ground,abilityReady,shieldReady,barrier:0})
  for(const pile of ground.values())showLoot(pile)
  Object.assign(hero,{x,z,hp:Math.min(hp,duel.maxHP),dash:null})
  delete hero.life
  if(hero.fallAt!=null)resetPose(hero)
  hero.model.position.set(x,.1,z)
  this.rest=false
  this.guest=null
  guestActive=false
  if(this.linked){
   saveProgress()
   if(saving)try{localStorage.setItem(linkKey,duel.progress())}catch{}
  }
  this.linked=false
  refresh()
 },
 strikes:playStrikes,
 position(state,accepted,revision,reconnects){
  syncPlayerLife(hero,state)
  if(crossingTown?.online&&(!state.hp||!distance(state,crossingTown.dest)))finishTravel()
  netTiming.reconnects=reconnects
  const now=performance.now()
  netTiming.mode=typeof state.preview==='string'?'Route preview':'Snapshots'
  if(netTiming.walking&&distance(hero,state)){
   netTiming.gap=Math.round(now-netTiming.tileAt)
   netTiming.tileAt=now
  }
  if(!netTiming.walking&&state.goal)netTiming.tileAt=now
  netTiming.walking=!!state.goal
  if(!this.controlled){
   stop()
   this.controlled=true
  }
  const moved=distance(hero,state)
  if(moved)face(hero,state)
  hero.x=state.x;hero.z=state.z
  if(accepted||!path.length||moved>2)this.predicting=false
  if(typeof state.preview==='string'&&!this.predicting){
   setPeerMotion(hero,{...state,revision})
  }
  if(accepted&&!state.goal){
   if(path.length&&distance(hero,path.at(-1)))interactionTarget=null
   path=[]
  }else if(moved&&path.length){
   const i=path.findIndex(tile=>!distance(tile,hero))
   if(i>=0)path.splice(0,i+1)
   else path=route(hero,path.at(-1),0,distance,occupiedTiles())||[]
  }
 },
 hits:[],due:Infinity,
 get shortcutPending(){return arena.command==='attack'&&!!arena.ability},
 hit(enemy,kind,damage,special){
  if(this.hits.length<6)this.hits.push({id:enemies.indexOf(enemy),life:enemy.life,kind,damage,...(this.serverNpcs?{special}:{}),
   ...(kind==='Bow'?{style:duel.bowMode,rocket:duel.launching}:{})})
 },
 following(){
  return bot.aggro&&bot.hp&&(duel.alert||duel.locked||duel.escape)
 },
 dirty(){
  return arena.dirty()||this.hits.length||this.swing||this.claim||performance.now()>=this.due||
   this.following()&&(bot.x!==bot.serverX||bot.z!==bot.serverZ)
 },
 outgoing(){
  if(!duel.shared)return {pvp:arena.outgoing()}
  const claim=this.claim,charge=this.charge
  this.charge=undefined
  this.claim=undefined
  const follow=this.following()?{id:enemies.indexOf(bot),life:bot.life,x:bot.x,z:bot.z,...(this.swing?{swing:this.swing}:{}),...(this.serverNpcs?{flee:duel.escape>duel.clock,stunned:duel.stun>duel.clock}:{})}:undefined
  this.swing=undefined
  this.sentStyle=duel.style
  const rest=this.rest;this.rest=false
  return {...(rest?{rest}:{}),pvp:arena.outgoing(),follow,claim,charge,hits:this.hits.length?this.hits.splice(0):undefined}
 },
 combatDirty(){
  return this.rest||arena.command||arena.sent!==JSON.stringify(arena.profile())||this.sentStyle!==duel.style
 },
 effect({id,fx,npc}){
  const actor=npc!=null?enemies[npc]:id===arena.id?hero:visitors.get(id)
  if(actor)arena.play(actor,fx)
 },
 battle(state){arena.apply(state)},
 settle({hits=[],loot}){
  for(const {id,kind,damage,kill} of hits){
   duel.train(kind,damage)
   say('You hit '+enemies[id].name+' for '+damage+'.')
   if(kill){duel.wins++;say(enemies[id].name+' defeated. Tap the shared loot to collect it.')}
  }
  if(loot===null)say('That drop is gone or out of reach.')
  if(loot){
   const items=new Map(Object.entries(loot)),pile={items,reward:new Map(items)}
   for(const [item,count] of items)duel.takeLoot(pile,item,count)
   say('Picked up '+contents(pile)+'.')
   refresh()
  }
 },
 apply({npcs,drops},ack){
  if(!duel.shared){
   duel.reset()
   this.solo=enemies.map(({x,z,hp,returns,spawn,life,fallAt,lastSwing,nextCast})=>({x,z,hp,returns,life,fallAt,lastSwing,nextCast,max:spawn.hp}))
   duel.shared=this
   say("Open PvP outside Alderford · Tap a player to attack. First loot pickup wins.")
  }
  const now=performance.now()
  this.due=Infinity
  const states=new Map(npcs.map(n=>[n.id,n]))
  enemies.forEach((enemy,id)=>{
   const [,,x,z,hp]=spawns[id]
   const n=states.get(id)??{x,z,hp,life:0}
   enemy.spawn.hp=hp
   enemy.returns=0
   enemy.bonus=0
   const revived=n.hp&&(!enemy.hp||enemy.life!==n.life)
   if(revived)delete enemy.nextCast
   if(!n.hp){
    enemy.fallAt??=now
    this.due=Math.min(this.due,now+n.wait)
    if(enemy===bot&&enemy.hp){
     if(duel.action||duel.locked)path=[]
     duel.reset()
    }
   }
   if(n.swing&&enemy.lastSwing!==n.swing.seq&&n.hp){
    enemy.lastSwing=n.swing.seq
    enemy.start=now
    enemy.kind=n.swing.kind
    enemy.clip=enemy.kind==='Melee'?'Melee:Controlled':enemy.kind==='Bow'?'Bow:Accurate':enemy.kind
    face(enemy,n.swing)
   }
   // Other players can push a snapshot while our pathfinder is between sends.
   if(!revived&&!ack&&n.aggro&&enemy.aggro&&n.life===enemy.life){
    enemy.hp=n.hp
    return
   }
   if(n.x!==enemy.x||n.z!==enemy.z)face(enemy,n)
   Object.assign(enemy,{x:n.x,z:n.z,serverX:n.x,serverZ:n.z,hp:n.hp,life:n.life,aggro:n.aggro})
   if(revived)resetPose(enemy)
  })
  this.updateDrops(drops,now)
 },
 updateDrops(drops,now){
  const ids=new Set(drops.map(d=>d.id))
  for(const [id,pile] of sharedPiles)if(!ids.has(id)){
   lootLabels.get(pile)?.remove()
   lootLabels.delete(pile)
   sharedPiles.delete(id)
   if(interactionTarget===pile)stop()
  }
  for(const d of drops){
   this.due=Math.min(this.due,now+d.wait)
   if(sharedPiles.has(d.id))continue
   const pile={kind:'loot',sharedId:d.id,x:d.x,z:d.z,items:new Map(Object.entries(d.items))}
   sharedPiles.set(d.id,pile)
   showLoot(pile)
  }
 },
 releaseMovement(){
  if(!this.controlled)return
  stop()
  resetTouch()
  this.controlled=false
  this.predicting=false
  delete hero.waypoints
  delete hero.motionRevision
  delete hero.routePlan
 },
 leave(){
  if(!duel.shared)return
  this.releaseMovement()
  this.charge=undefined
  arena.leave()
  this.updateDrops([])
  this.due=Infinity
  this.hits=[]
  this.swing=undefined
  this.claim=undefined
  duel.shared=null
  duel.reset()
  enemies.forEach((e,i)=>{
   const {max,...saved}=this.solo[i]
   Object.assign(e,saved,{aggro:false})
   if(saved.hp)resetPose(e)
   e.spawn.hp=max
   duel.scaleEnemy(e)
  })
 }
}
const netTiming={since:performance.now(),frames:0}
function portalArch(gate){
 const arch=new T.Group()
 arch.position.set(gate.x,1.36,gate.z)
 scene.add(arch)
 for(let i=0;i<16;i++){
  const a=i*Math.PI/8
  const block=shape(-1.24*Math.sin(a),1.24*Math.cos(a),0,.47,.32,.44,
   i%4===0?0xc59143:i%2?0x535467:0x393c50,arch)
  block.rotation.z=a
  interactive(gate,block)
 }
 interactive(gate,shape(0,-1.21,0,2.24,.32,1,0x464455,arch))
 const glow=new T.MeshBasicMaterial()
 arch.add(new T.Mesh(new T.TorusGeometry(1.07,.065,6,40),glow))
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=256
 const ctx=canvas.getContext('2d')
 ctx.translate(128,128)
 const mist=ctx.createRadialGradient(0,0,0,0,0,128)
 mist.addColorStop(0,'#13132c')
 mist.addColorStop(.72,'#7465a9')
 mist.addColorStop(1,'#ffffff')
 ctx.fillStyle=mist
 ctx.fillRect(-128,-128,256,256)
 for(let i=0;i<9;i++){
  ctx.rotate(2*Math.PI/9)
  ctx.beginPath()
  ctx.moveTo(12,0)
  ctx.bezierCurveTo(83,0,84,87,0,126)
  ctx.quadraticCurveTo(97,36,12,0)
  ctx.fillStyle='#ffffff55'
  ctx.fill()
 }
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 const veil=interactive(gate,new T.Mesh(new T.CircleGeometry(1.08,40),
  new T.MeshLambertMaterial({map,emissiveMap:map,side:T.DoubleSide})))
 arch.add(veil)
 return {arch,glow,veil}
}
let crossingTown=null
function finishTravel(message){
 if(!crossingTown)return
 clearTimeout(crossingTown.timer)
 crossingTown=null
 ui('worldFade').classList.remove('active')
 if(message)say(message,'warning')
}
function canTravel(){
 return hero.hp>0&&hero.fallAt==null&&!hero.dash&&!duel.locked&&!arena.active&&
  !sharedWorld.recovering&&!(arena.root>performance.now())
}
function travelTown(gate){
 const fade=ui('worldFade')
 if(crossingTown||fade.classList.contains('active')||ui('crossing').open)return
 if(rangeDistance(hero,gate)>4)return say('Move closer to the town portal.','warning')
 if(!canTravel())return say('Finish combat before using the portal.','warning')
 const dest=townExit(hero)
 if(!dest)return
 stop()
 resetTouch()
 keys.clear()
 showSettings(false)
 ui('travel').open=false
 const trip=crossingTown={dest,online:guestActive}
 fade.classList.add('active')
 trip.timer=setTimeout(()=>{
  if(!canTravel()||guestActive!==trip.online||rangeDistance(hero,gate)>4)return finishTravel('Travel interrupted.')
  if(guestActive){
   trip.timer=setTimeout(()=>finishTravel('No travel confirmation. Check your connection.'),4500)
   if(!network.townPortal(hero.life))finishTravel('Waiting for the server.')
   return
  }
  Object.assign(hero,dest)
  hero.model.position.set(dest.x,.1,dest.z)
  delete hero.waypoints
  delete hero.routePlan
  finishTravel()
 },270)
}
const townPortals=townGates.map((point,i)=>{
 const gate={...point,kind:'townPortal',title:'Travel to '+townGates[1-i].name,parts:[]}
 const {veil,glow}=portalArch(gate)
 glow.color.setHex(0xd999ff)
 veil.material.color.copy(glow.color)
 return veil
})
function createPortal(){
 const gate={kind:'portal',x:-4,z:-3,parts:[]}
 const {arch,glow,veil}=portalArch(gate)
 const tag=ui('crossing'),input=ui('portalName'),fade=ui('worldFade')
 let online=false,joining=false,nearOnly=false,transition=false
 const near=()=>rangeDistance(hero,gate)<=4||Math.abs(hero.x)<=2&&Math.abs(hero.z)<=1
 function position(){
  project(tag,arch.position,1.58)
  const w=tag.offsetWidth/2+6
  tag.style.left=Math.max(w,Math.min(innerWidth-w,(1+v.x)*innerWidth/2))+'px'
  tag.style.top=Math.max(tag.offsetHeight+6,Math.min(innerHeight-6,(1-v.y)*innerHeight/2))+'px'
 }
 gate.ask=local=>{
  if(crossingTown)return
  if(tag.open)return
  if(joining)return network.toggle()
  if(transition)return
  if(local&&!near())return say('Move closer to the portal or onto the bridge.','warning')
  nearOnly=local
  showSettings(false)
  keys.clear()
  resetTouch()
  ui('crossQuestion').textContent='Are you sure you want to go to '+(online?'single player':'multiplayer')+'?'
  input.value=displayName
  input.disabled=ui('crossName').hidden=online||!!displayName
  input.setCustomValidity('')
  tag.showModal()
  if(!local){tag.style.left='50%';tag.style.top=(innerHeight+tag.offsetHeight)/2+'px'}
  else position()
  if(online||displayName)ui('crossNo').focus()
  else input.focus()
 }
 input.oninput=()=>input.setCustomValidity('')
 ui('crossNo').onclick=()=>tag.close()
 ui('crossForm').onsubmit=e=>{
  e.preventDefault()
  if(transition)return
  if(!input.disabled){
   if(!cleanName(input.value)){
    input.setCustomValidity('Enter a display name using letters or numbers.')
    return input.reportValidity()
   }
   nameInput.value=input.value
   nameInput.onchange()
  }
  if(!online)saveProgress()
  tag.close()
  if(nearOnly&&!near())return say('Move closer to the portal.','warning')
  transition=true
  fade.classList.add('active')
  setTimeout(()=>network.toggle(),270)
 }
 gate.mode=(text,enabled,message)=>{
  joining=text==='Cancel join'
  online=enabled&&!joining
  if(tag.open)tag.close()
  glow.color.setHex(online?0xffcc67:0x65fff1)
  veil.material.color.copy(glow.color)
  if(!joining){
   transition=false
   fade.classList.remove('active')
   if(message)say(message,'warning')
  }else{
   setTimeout(()=>{
    if(!joining)return
    fade.classList.remove('active')
    say('Joining multiplayer…')
   },1100)
  }
 }
 gate.mode('',false)
 gate.draw=now=>{
  veil.rotation.z=now*.00085
  if(tag.open&&nearOnly){
   if(!near())tag.close()
   else position()
  }
 }
 return gate
}
const onlineButton=ui('online')
let portal
const network=multiplayer(hero,showVisitors,(text,enabled,message)=>{
 talk.hidden=!enabled
 chatLine.placeholder=enabled?'Nearby chat · Everyone nearby can read this':'Enter to speak · Esc to cancel'
 portal?.mode(text,enabled,message)
 onlineButton.textContent=text
 onlineButton.setAttribute('aria-pressed',String(enabled))
},undefined,()=>path,publicAppearance,(ms,count)=>{
 const stats=ui('netStats')
 stats.hidden=ms===null
 netTiming.rtt=ms
 netTiming.count=count
 if(ms===null){
  netTiming.walking=false
  netTiming.gap=netTiming.mode=undefined
  stats.textContent=''
 }
},sharedWorld)
if(network.offline)onlineButton.hidden=true
else{
 portal=createPortal()
 onlineButton.onclick=()=>portal.ask(false)
}
addEventListener('pagehide',network.suspend)
addEventListener('pageshow',network.resume)
document.addEventListener('visibilitychange',()=>document.hidden?network.hide():network.resume())

say('Travel to the market or copper quarry, or press M for the world map.')
tick();setInterval(tick,200)
let last=performance.now()
renderer.setAnimationLoop(()=>{
 const now=performance.now(),dt=Math.min(100,now-last)
 last=now
 netTiming.frames++
 if(now-netTiming.since>=1000){
  const fps=Math.round(netTiming.frames*1000/(now-netTiming.since))
  netTiming.frames=0
  netTiming.since=now
  if(netTiming.rtt!=null){
   const {mode,rtt,count,walking,tileAt,gap}=netTiming
   const interval=walking?Math.max(gap||0,Math.round(now-tileAt)):gap
   ui('netStats').textContent=(mode||'Legacy')+' · '+fps+' FPS · '+rtt+' ms RTT · '+count+' sent · '+(netTiming.reconnects||0)+' reconnects'+
    (interval?' · '+interval+' ms between tiles':'')
  }
 }
 pose(hero,now,dt)
 for(const enemy of enemies)pose(enemy,now,dt)
 const pos=hero.model.position
 sun.target.position.copy(pos)
 sun.position.set(pos.x-24,40,pos.z+18)
 orbit(view,keys,dt)
 const radius=zoom*Math.cos(view.pitch)
 camera.position.set(pos.x+Math.sin(view.yaw)*radius,.65+zoom*Math.sin(view.pitch),pos.z+Math.cos(view.yaw)*radius)
 camera.lookAt(pos.x,.65,pos.z);camera.updateMatrixWorld()
 for(const a of visitors.values()){
  if(!a.words.hidden&&now>=a.hideWords)a.words.hidden=true
  pose(a,now,dt)
  const same=a.x===hero.x&&a.z===hero.z
  project(a.label,a.model.position,same?3.65:2.36)
  const tiles=rangeDistance(hero,a)
  a.label.hidden=Math.abs(v.z)>1||Math.abs(v.x)>1||Math.abs(v.y)>1||tiles>24
  if(a===selectedPlayer){
   const info='Target · '+Math.ceil(tiles)+' tiles'
   if(a.targetInfo!==info){
    a.targetInfo=info
    a.label.setAttribute('data-target',info)
   }
  }
 }
 project(ui('prayers'),pos,1.05)
 for(const veil of townPortals)veil.rotation.z=-now*.00085
 portal?.draw(now)
 project(ui('vitals'),pos,2.36)
 if(!bubble.hidden)project(bubble,pos,3.1)
 for(const obj of marked){
  const label=obj.tag
  label.hidden=rangeDistance(hero,obj)>16||!!duel.locked
  if(label.hidden)continue
  project(label,v.set(obj.x,0,obj.z),obj.job==='Forge'||counters.includes(obj)?2.85:1.65)
  label.hidden=Math.abs(v.z)>1||Math.abs(v.x)>1||Math.abs(v.y)>1
 }
 if(marker.visible){
  const age=now-clicked
  marker.scale.setScalar(.86+.55*Math.exp(-age/170)+.09*Math.sin(age*.012))
  if(!path.length&&age>430&&pos.distanceTo(marker.position)<.25)marker.visible=false
 }
 for(let i=bursts.length-1;i>=0;i--){
  const {burst,now:start}=bursts[i],t=(now-start)/350
  if(t>=1){scene.remove(burst);bursts.splice(i,1);continue}
  burst.scale.setScalar(.2+1.25*Math.sqrt(t))
  for(const spark of burst.children)spark.scale.setScalar(.47*(1-t))
 }
 for(let i=effects.length-1;i>=0;i--){
  const {obj,rocket,start,origin,end,b,damage,maximum,absorbed,special,kind,height,duration}=effects[i],f=(now-start)/duration
  if(f<0)continue
  if(obj){
   obj.visible=true
   if(b.life===effects[i].life)aimAt(end,b)
   obj.position.copy(origin).lerp(end,Math.min(1,f))
   obj.position.y+=Math.sin(f*Math.PI)*height
   if(rocket)obj.lookAt(end)
   else obj.quaternion.copy(camera.quaternion)
   obj.rotateZ(f*Math.PI*(kind==='Drain'?-3:kind==='Weaken'?5:2))
   if(kind==='Drain'||kind==='Weaken')obj.scale.setScalar((special==='Empower'?1.8:1)*(1+.28*Math.sin(f*12)))
  }
  if(f>=1){
   if(b.life!==effects[i].life){if(obj)scene.remove(obj);effects.splice(i,1);continue}
   if(special==='Charge')end.copy(b.model.position).add(v.set(0,1,0))
   if(rocket||special==='Empower'||special==='Charge')starBurst(end,now)
   if(obj)scene.remove(obj)
   effects.splice(i,1)
   if(rangeDistance(b,origin)>bowModes['Long range'].reach+10)continue
   b.hurt=now
   b.splat.classList.toggle('maximum',!!maximum)
   b.splat.classList.toggle('blocked',!!absorbed&&!damage)
   b.splat.classList.toggle('specialHit',!!special)
   const status=b!==hero&&(kind==='Root'||kind==='Weaken')
   b.splat.classList.toggle('statusHit',status)
   b.splat.textContent=status?kind+(damage?' · '+damage:''):
    absorbed&&!damage?'Blocked':maximum?'★ MAX '+damage:damage||'Miss'
  }
 }
 for(const [pile,el] of lootLabels){
  v.set(pile.x,.15,pile.z).project(camera)
  el.hidden=Math.abs(v.z)>1||Math.abs(v.x)>1||Math.abs(v.y)>1
  el.style.left=(1+v.x)*50+'%'
  el.style.top=(1-v.y)*50+'%'
 }
 for(const enemy of enemies){
  const label=enemy.label
  project(label,enemy.model.position,enemy.role==='dragon'?4.2:enemy.role==='hog'||enemy.role==='chicken'?1.75:2.85)
  label.hidden=!enemy.hp||Math.abs(v.x)>.98||Math.abs(v.y)>1||Math.abs(v.z)>1||rangeDistance(hero,enemy)>bowModes['Long range'].reach+12
  const status=enemy===bot?(duel.root>duel.clock?' · Rooted':'')+(duel.weak>duel.clock?' · Weak':''):''
  const targeted=enemy===bot&&enemy.hp>0&&!!(duel.action||duel.alert||duel.locked)
  if(enemy.barActive!==targeted){
   label.classList.toggle('combatTarget',targeted)
   enemy.barActive=targeted
  }
  if(targeted&&enemy.barHP!==enemy.hp){
   const fraction=Math.min(1,enemy.hp/enemy.spawn.hp)
   label.style.setProperty('--health',fraction*100+'%')
   label.style.setProperty('--life','hsl('+Math.max(0,(fraction-.2)*150)+' 76% 55%)')
   enemy.barHP=enemy.hp
  }
  const caption=enemy.name+(enemy.role==='duelist'?'':' · '+enemy.role)+' · '+enemy.hp+(targeted?'/'+enemy.spawn.hp:'')+' HP'+status
  if(label.textContent!==caption)label.textContent=caption
  enemy.model.updateMatrixWorld()
 }
 updateHouses(dt)
 hero.model.updateMatrixWorld()

 hover(dt)
 renderer.render(scene,camera)
})
