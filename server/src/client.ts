import { reserveGuest } from './guest.js'
import { Client, type Room } from '@colyseus/sdk'
import type { Alderford } from './Alderford.js'
export { setPeerMotion, advancePeer, previewRoute } from '../../multiplayer.js'

// The Pages build pins the Render origin. Local and Render previews use their own host.
declare const OGSCAPE_GAME_ORIGIN: string
type State = Alderford['state']
type Hero = { x: number, z: number, model: { position: { set(x:number,y:number,z:number):void } } }
type Tile = { x:number, z:number }
type Motion = Tile & { preview:string, heading:number }
type Peer = Motion & { life:number, pvp:boolean,kit:string,hp:number,max:number,level:number,dueling:boolean, id:string, name:string, revision:number }
type Movement = {
  portalDenied():void
  position(state: Motion & {life:number,hp:number,goal:Tile|null}, accepted:boolean, revision:number, reconnects:number):void
  serverNpcs?:boolean
  progress():string
  useSolo():boolean
  enterGuest(data:unknown):void
  exitGuest():void
  combatDirty():boolean
  battle(state:unknown):void
  effect(event:unknown):void
  leave():void
  releaseMovement():void
  connectionLost(lost:boolean):void
  apply(scene:unknown,ack:boolean):void
  settle(receipt:unknown):void
  strikes(event:unknown):void
  hits:unknown[]
  swing?:string
  claim?:number
  following():boolean
  outgoing():{pvp:unknown,rest?:boolean,hits?:unknown[],charge?:number,claim?:number,follow?:unknown}
}
const same = (a:Tile|null,b:Tile|null) => a?.x===b?.x && a?.z===b?.z

export function multiplayer(hero: Hero, render: (players:Peer[])=>void, status:(text:string,enabled:boolean,message?:string)=>void,
  _connect:unknown, getPath:()=>Tile[], appearance:()=>{name:string,level:number,kit:string}, _measure:unknown, world:Movement) {
  const client = new Client((OGSCAPE_GAME_ORIGIN || location.origin).replace(/^http/, 'ws'))
  const badge = document.getElementById('netStats')!
  const title = document.title
  let room: Room<any,State> | undefined
  let generation = 0
  let enabled = false
  let frame = 0
  let lease:Awaited<ReturnType<typeof reserveGuest>>|undefined
  let lastProgress:string|undefined
  let saveError=''
  let submitted=0
  let timeout:number|undefined
  let recovering=false
  function save(){
    if(recovering||!room||lastProgress===undefined)return
    const raw=world.progress()
    if(raw!==lastProgress){
      room.send('progress',raw)
      submitted++
      lastProgress=raw
    }
  }
  function release() {
    clearTimeout(timeout)
    timeout=undefined
    if(recovering)world.connectionLost(false)
    recovering=false
    cancelAnimationFrame(frame)
    lease?.release()
    lease=undefined
    lastProgress=undefined
    world.leave()
    world.exitGuest()
    world.serverNpcs=false
    world.releaseMovement()
    render([])
  }

  function disconnected(message:string) {
    room = undefined
    enabled = false
    release()
    status('Join multiplayer', false,message)
    document.title = title
    badge.hidden = !message
    badge.textContent = message
  }
  async function join() {
    const attempt = ++generation
    status('Cancel join', true)
    timeout=window.setTimeout(()=>{
      if(generation!==attempt)return
      suspend()
      disconnected('Join timed out. Try again.')
    },15000)
    badge.hidden = false
    badge.title = 'Multiplayer · Shared combat'
    badge.textContent = 'Joining Alderford…'
    try {
      const slot=await reserveGuest()
      if(generation!==attempt){slot.release();return}
      lease=slot
      saveError=''
      const active = await client.joinOrCreate<State>('alderford')
      if (generation !== attempt) { void active.leave(); return }
      room = active
      // Only resume a fully joined character. Never replay buffered actions.
      Object.assign(active.reconnection,{enabled:false,minUptime:0,maxRetries:10,maxDelay:2000,maxEnqueuedMessages:0})
      let reconnects=0
      active.onDrop(()=>{
        if(room!==active||recovering||!active.reconnection.enabled)return
        recovering=true
        world.connectionLost(true)
        badge.textContent='Reconnecting…'
        timeout=window.setTimeout(()=>{
          if(room!==active||!recovering)return
          suspend()
          disconnected('Connection lost. Join again to continue.')
        },20000)
      })
      active.onReconnect(()=>{
        // Let the SDK acknowledge JOIN_ROOM before requesting the snapshot.
        queueMicrotask(()=>{
          if(room!==active){void active.leave();return}
          active.send('resume')
        })
      })
      active.onMessage('resumed',({scene,accepted})=>{
        if(room!==active||!recovering)return
        clearTimeout(timeout)
        timeout=undefined
        reconnects++
        submitted=accepted
        sent=null
        lastKit='-'
        checkpoint=undefined
        world.apply(scene,true)
        recovering=false
        world.connectionLost(false)
        lastProgress=''
        save()
      })
      active.onLeave(code => {
        if (room === active) disconnected(saveError||('Disconnected ('+code+'). Try again.'))
      })
      submitted=0
      let server=''
      let checkpoint:{revision:number,accepted:number,x:number,z:number,hp:number}|undefined
      active.onMessage('portalDenied',()=>{if(room===active)world.portalDenied()})
      active.onMessage('saved',data=>{
        if(room!==active)return
        checkpoint=data
        if(saveError==='Guest save failed')saveError=''
      })
      let ready = false
      let saveAt=0
      active.onMessage('saveError', message=>{if(room===active)saveError=message})
      active.onMessage('character',data=>{
        if(room!==active)return
        world.serverNpcs=true
        server=data.bootId?'Server '+data.bootId+' · '+(data.loaded===null?'New guest':'Loaded #'+data.loaded):''
        world.enterGuest({...data,primary:slot.slot===0})
        clearTimeout(timeout)
        timeout=undefined
        active.reconnection.enabled=data.resumable===true
        status('Leave multiplayer', true)
        lastProgress=world.progress()
      })
      active.onMessage('scene', scene => {
        if (room !== active) return
        world.serverNpcs=true
        world.apply(scene,true)
        ready=true
      })
      active.onMessage('receipt', receipt => { if(room===active){world.settle(receipt);save()} })
      active.onMessage('strikes', event => { if(room===active) world.strikes(event) })
      active.onMessage('battle', state=>{if(room===active){world.battle(state);save()}})
      active.onMessage('effect', event=>{if(room===active) world.effect(event)})
      active.send('ready',{resume:true,token:slot.token,seed:world.progress(),name:appearance().name,
        useSolo:slot.slot===0&&world.useSolo()})
      let lastKit='-'
      let refreshAt = 0
      let actionSeq=0,nextAction=0,nextBadge=0,nextPing=0,rtt=0
      let spawned = false
      let life=0,dead=false
      let seq = 0, revision = 0
      let sent:Tile|null = null
      const goal = () => getPath().at(-1) ?? null
      // Send only changed destinations, without waiting for an earlier ack.
      function flush() {
        if (room !== active) return
        if(recovering){frame=requestAnimationFrame(flush);return}
        const now=performance.now()
        if(now>=nextPing){
          nextPing=now+4000
          active.ping(ms=>{rtt=Math.round(ms)})
        }
        if(now>=saveAt){save();saveAt=now+500}
        if(dead){frame=requestAnimationFrame(flush);return}
        const next = goal()
        if (!same(next,sent)) {
          sent = next && {x:next.x,z:next.z}
          active.send('walk',{life,seq:++seq,goal:sent})
        }
        if(ready&&now>=nextAction){
          nextAction=now+1000/30
          if(world.combatDirty()||appearance().kit!==lastKit||world.hits.length||world.claim||world.swing||
              world.following()&&now>=refreshAt)sendAction()
        }
        frame = requestAnimationFrame(flush)
      }
      function sendAction(){
        save()
        const {hits,charge,claim,follow,pvp,rest} = world.outgoing()
        const look=appearance()
        lastKit=look.kit
        active.send('act',{life,seq:++actionSeq,hits:hits??[],look,pvp:JSON.parse(JSON.stringify(pvp)),rest:!!rest,
          ...(charge!==undefined?{charge}:{}),...(claim?{claim}:{}),...(follow?{follow}:{})})
        refreshAt=performance.now()+1500
      }
      active.onStateChange(state => {
        if (room !== active) return
        const self = state.players.get(active.sessionId)
        if (!self) return
        if (!spawned) {
          hero.x = self.x
          hero.z = self.z
          hero.model.position.set(self.x, .1, self.z)
          spawned = true
          frame = requestAnimationFrame(flush)
        }
        if(document.title!==self.name+' · OGscape')document.title=self.name+' · OGscape'
        dead=self.hp===0
        if(self.life!==life){
          life=self.life
          seq=self.ack
          sent=null
        }
        const accepted = self.ack === seq && same(goal(),sent)
        if (accepted && !self.preview) sent = null
        world.position({life,hp:self.hp,x:self.x,z:self.z,preview:self.preview,heading:self.heading,goal:sent},
          accepted,++revision,reconnects)
        const peers: Peer[] = []
        state.players.forEach((p,id) => {
          if (id !== active.sessionId) peers.push({ id, life:p.life, pvp:true,kit:p.kit,hp:p.hp,max:p.max,level:p.level,dueling:p.dueling,name:p.name, x:p.x, z:p.z, preview:p.preview, heading:p.heading, revision })
        })
        render(peers)
        if(recovering||performance.now()<nextBadge)return
        nextBadge=performance.now()+500
        const saved=checkpoint&&checkpoint.accepted===submitted&&checkpoint.x===self.x&&
          checkpoint.z===self.z&&checkpoint.hp===self.hp&&!self.preview
        const detail=server?server+' · '+(saved?'Saved #'+checkpoint!.revision:'Saving…'):'Shared combat · 20 Hz'
        badge.textContent = saveError||'7F.6 · ' + self.name + ' · ' + state.players.size + ' online\nRoom ' + active.roomId + ' · '+rtt+' ms RTT · '+reconnects+' reconnects · Tick ' + state.tick + '\n'+detail
      })
    } catch (error) {
      if (generation !== attempt) return
      console.error(error)
      void room?.leave()
      disconnected(error instanceof Error&&error.message==='All guest slots in use'?error.message:'Game server unavailable')
    }
  }
  function suspend() {
    generation++
    save()
    const previous = room
    room = undefined
    if(previous){
      previous.reconnection.enabled=false
      if(previous.connection.isOpen)void previous.leave()
    }
    release()
  }
  function toggle() {
    enabled = !enabled
    if (enabled) void join()
    else { suspend(); disconnected('') }
  }
  return { toggle, townPortal(life:number){
    if(!room||recovering)return false
    room.send('townPortal',life)
    return true
  }, rename(name:string){room?.send("rename",name)}, suspend, hide:save, resume(){ if (enabled && !room && timeout===undefined) void join() }, speak(){ return 'local' } }
}
