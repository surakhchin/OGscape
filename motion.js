// Clip and release times in milliseconds. Combat rules run independently.
export const clips={
 'Fist:Jab':[380,145],'Fist:Hook':[500,235],'Fist:Uppercut':[560,305],
 'Melee:Controlled':[510,240],'Melee:Aggressive':[575,310],
 'Melee:Accurate':[440,185],'Melee:Defensive':[555,290],
 'Bow:Accurate':[590,340],'Bow:Rapid fire':[395,155],'Bow:Long range':[760,475],
 Bolt:[480,190],Root:[580,315],Weaken:[620,290],Frost:[540,245],Ember:[650,360],Drain:[630,265]
}
// Pitch, sideways angle, grip height and forward reach in torso space.
// Each track passes through wind-up, contact and follow-through.
const readyGrip=[.46,.53,1.158,.354]
const swordTracks={
 'Melee:Aggressive':[[-.12,.15,1.54,.35],[1.32,.02,1.25,.38],[1.99,-.22,1.09,.34]],
 'Melee:Controlled':[[1.29,1.12,1.24,.32],[1.48,0,1.23,.37],[1.55,-1.07,1.21,.32]],
 'Melee:Accurate':[[1.51,-.34,1.3,.26],[1.55,-.03,1.28,.41],[1.5,-.02,1.27,.395]],
 'Melee:Defensive':[[.26,-1.01,1.33,.31],[.96,-.38,1.29,.35],[.35,.47,1.39,.32]]
}
export function swordGrip(clip,elapsed){
 const track=swordTracks[clip]
 if(!track||elapsed<=0||elapsed>=clips[clip][0])return readyGrip
 const [length,release]=clips[clip]
 // Keep the blade moving through contact, timed to the existing damage frame.
 const wind=release*.55,end=release+(length-release)*.34
 const ease=t=>t*t*(3-2*t)
 if(elapsed<wind)return readyGrip.map((v,i)=>v+(track[0][i]-v)*ease(elapsed/wind))
 if(elapsed>end)return track[2].map((v,i)=>v+(readyGrip[i]-v)*ease((elapsed-end)/(length-end)))
 const before=elapsed<release
 const t=before?(elapsed-wind)/(release-wind):(elapsed-release)/(end-release)
 return track[1].map((v,i)=>{
  const velocity=(track[2][i]-track[0][i])/(end-wind)
  return before?track[0][i]+(v-track[0][i])*ease(t)+velocity*(release-wind)*t*t*(t-1)
   :v+(track[2][i]-v)*ease(t)+velocity*(end-release)*t*(1-t)**2
 })
}
export function motion(clip,elapsed){
 const [length,release]=clips[clip]
 const t=Math.max(0,Math.min(1,elapsed/length))
 const arc=Math.sin(t*Math.PI),wave=Math.sin(t*2*Math.PI)
 const pulse=(at,width)=>Math.max(0,1-Math.abs(elapsed-at)/width)
 const hit=pulse(release,Math.min(release,length-release))
 const wind=pulse(release*.54,release*.54)
 const pose={extend:0,sweep:0,lean:0,twist:0,roll:0,lunge:0,dip:0,arm:0,guard:0,spread:0,brace:0,wrist:0,draw:0}
 switch(clip){
  case 'Fist:Jab':
   return {...pose,arm:2.15*hit,extend:.78*hit,guard:1.35*arc,twist:.42*arc,spread:.28*hit,lunge:.37*hit}
  case 'Fist:Hook':
   return {...pose,arm:1.53*arc,guard:1.28*arc,spread:-.86*wind,sweep:.92*hit-.55*wind,twist:.94*hit-.57*wind,roll:-.16*arc,lunge:.26*hit}
  case 'Fist:Uppercut':
   return {...pose,arm:1.92*hit,guard:1.48*arc,extend:-.76*hit,spread:.44*hit,lean:.32*wind-.19*hit,dip:.25*wind,twist:.55*hit,lunge:.38*hit}
  case 'Melee:Controlled':
   return {...pose,lean:.18*arc,twist:.65*wave,lunge:.19*arc,arm:1.1*arc,guard:.45*arc,spread:-.6*arc}
  case 'Melee:Aggressive':
   return {...pose,lean:.43*hit-.22*wind,twist:.46*wave,lunge:.25*hit,arm:2.6*wind+1.2*hit,guard:.84*arc,spread:-.43*arc,wrist:.36*wind}
  case 'Melee:Accurate':
   return {...pose,lean:.25*hit,twist:-.44*arc,lunge:.36*hit,arm:1.55*hit,guard:.26*arc,wrist:1.55*hit,spread:.28*hit}
  case 'Melee:Defensive':
   return {...pose,lean:-.16*arc,twist:.6*arc-.84*hit,dip:.1*arc,arm:.94*hit,guard:1.3*arc,brace:-.55*arc,spread:-.6*wind,wrist:.64*hit}
 }
 if(clip.startsWith('Bow:')){
  const high=clip==='Bow:Long range',quick=clip==='Bow:Rapid fire'
  const lift=Math.max(0,Math.min(1,elapsed/(release*.55),(length-elapsed)/145))
  const draw=Math.max(0,Math.min(1,elapsed/release,1-(elapsed-release)/60))*(quick?.65:1)
  return {...pose,draw,lean:(high?-.24:quick?.24:0)*lift,twist:(quick?-.18:-.42)*lift,
   dip:quick?.12*lift:0,arm:(high?1.94:quick?1.22:1.55)*lift,guard:1.45*lift+.84*draw,brace:-.85*lift}
 }
 switch(clip){
  case 'Bolt':return {...pose,arm:1.58*hit,guard:.4*arc,lunge:.27*hit,wrist:.98*hit}
  case 'Root':return {...pose,arm:1.3*wind,guard:.68*arc,dip:.19*hit,lean:.27*hit,wrist:.25*hit}
  case 'Weaken':return {...pose,arm:1.24*arc,spread:wave,guard:.5*arc,twist:wave*.85,wrist:.84*arc}
  case 'Frost':return {...pose,arm:1.45*arc,guard:1.53*arc,brace:-.46*arc,spread:.44*arc,wrist:hit}
  case 'Ember':return {...pose,arm:2.3*wind+1.43*hit,lean:.29*hit-.18*wind,guard:1.15*arc,wrist:1.18*hit}
  case 'Drain':return {...pose,arm:1.4*arc,guard:1.75*wind,lean:-.25*arc,twist:-.5*arc,wrist:.66*arc,brace:-.67*hit}
 }
}

// A lethal hit starts the fall at impact. Hold the final pose until respawn.
export function collapse(elapsed,role){
 const duration=role==='dragon'?1150:role==='chicken'?470:780
 const t=Math.max(0,Math.min(1,elapsed/duration))
 const ease=(start,end)=>{
  const x=Math.max(0,Math.min(1,(t-start)/(end-start)))
  return x*x*(3-2*x)
 }
 const fall=ease(.12,.85)
 const buckle=ease(0,.4)*(1-ease(.42,.94))
 const impact=Math.sin(Math.PI*ease(.8,1))
 return {fall,buckle,impact,fold:ease(0,.65),settle:ease(.48,1)}
}

// Ease into and out of a charge, rounding tile corners without skipping the route.
export function dashPoint(points,progress){
 const t=Math.max(0,Math.min(1,progress))
 const last=points.length-1
 const u=t*t*(3-2*t)*last
 const i=Math.floor(u+.5),f=u-i+.5
 const a=points[Math.max(0,i-1)],b=points[i],c=points[Math.min(last,i+1)]
 const w1=(1-f)**2/2,w2=f*f/2
 const axis=k=>b[k]+(a[k]-b[k])*w1+(c[k]-b[k])*w2
 if(i===0||i===last){
  const p=points[Math.floor(u)],q=points[Math.min(last,Math.floor(u)+1)]
  return {x:p.x+(q.x-p.x)*(u%1),z:p.z+(q.z-p.z)*(u%1)}
 }
 return {x:axis('x'),z:axis('z')}
}
