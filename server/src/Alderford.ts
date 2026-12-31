import { randomUUID } from 'node:crypto'
import { validEncounter } from '../../backend/src/encounters.mjs'
import { Guest } from './Guests.mjs'
import { Combat } from './Combat.mjs'
import { Room, type Client } from '@colyseus/core'
import { Schema, MapSchema, defineTypes } from '@colyseus/schema'

import { townExit, route, open, key, distance } from '../../backend/src/rules.mjs'
import { Encounters, type Action } from './Encounters.js'

type Tile = { x:number, z:number }
type Move = { life:number, seq:number, goal:Tile|null }
function directions(start:Tile, goal:Tile|null, obstacles:Set<string>) {
  if (!goal || obstacles.has(key(goal.x,goal.z))) return ''
  const path:Tile[] = route(start,goal,0,distance,obstacles) ?? []
  let from = start, result = ''
  for (const to of path) {
    result += to.x > from.x ? 'E' : to.x < from.x ? 'W' : to.z > from.z ? 'S' : 'N'
    from = to
  }
  return result
}

class Player extends Schema {
  declare name: string
  declare x: number
  declare z: number
  declare preview: string
  declare ack: number
  declare heading: number
  declare life:number
  declare hp:number
  declare max:number
  declare level:number
  declare kit:string
  declare dueling:boolean
  nextStep = 0
}
defineTypes(Player, { life:'uint32', hp:'uint16', max:'uint16', level:'uint8', kit:'string', dueling:'boolean', name: 'string', x: 'int16', z: 'int16', preview:'string', ack:'uint32', heading:'float32' })

class World extends Schema {
  declare tick: number
  declare players: MapSchema<Player>
  constructor() {
    super()
    this.tick = 0
    this.players = new MapSchema<Player>()
  }
}
defineTypes(World, { tick: 'uint32', players: { map: Player } })

// A room can change without a process restart.
const bootId=randomUUID().slice(0,6)
const step = 50
const ticksPerTile = 200 / step
const spawns = [-5, -3, -7, -9]

export class Alderford extends Room<{ state: World }> {
  private guests=new Map<string,Guest>()
  private async save(client:Client){
    const p=this.state.players.get(client.sessionId)
    const guest=this.guests.get(client.sessionId)
    if(!p||!guest)return
    try{
      const {x,z,hp}=p
      const accepted=guest.accepted
      const revision=await guest.checkpoint(p)
      if(revision!==undefined&&this.clients.includes(client))client.send('saved',{revision,accepted,x,z,hp})
    }catch{
      console.error('Guest checkpoint failed')
      client.send('saveError','Guest save failed')
    }
  }
  private combat = new Combat(this)
  private encounters = new Encounters(this.combat)
  private sceneDirty=false
  publish(){this.sceneDirty=true}
  private flushScene(){
    if(!this.sceneDirty)return
    this.sceneDirty=false
    for (const c of this.clients) {
      const p = this.state.players.get(c.sessionId)
      if (p) c.send('scene',this.encounters.snapshot(c.sessionId,p,this.state.tick*step))
    }
  }
  private pending = new Map<string,Move>()

  private advance() {
    const tick = ++this.state.tick
    this.combat.tick()
    let changed = this.encounters.advance(tick*step,this.state.players)
    let obstacles:Set<string>|undefined
    this.state.players.forEach((p,id) => {
      if(this.combat.frozen(id)){ this.combat.stop(this.combat.fighters.get(id)); return }
      const move = this.pending.get(id)
      if (move) {
        this.pending.delete(id)
        // Keep the step deadline when turning. Repeated clicks cannot
        // accelerate a walk or keep postponing the next tile.
        if (!p.preview) p.nextStep = tick + ticksPerTile
        p.preview = directions(p, move.goal, obstacles??=this.encounters.obstacles())
        p.ack = move.seq
      }
      if (!p.preview || tick < p.nextStep) return
      const dir = p.preview[0]
      const dx = dir === 'E' ? 1 : dir === 'W' ? -1 : 0
      const dz = dir === 'S' ? 1 : dir === 'N' ? -1 : 0
      if ((obstacles??=this.encounters.obstacles()).has(key(p.x+dx,p.z+dz))) {
        p.preview=''
        return
      }
      if (this.encounters.visibilityChanged(p,{x:p.x+dx,z:p.z+dz})) changed=true
      p.heading = Math.atan2(dx,dz)
      p.x += dx
      p.z += dz
      p.preview = p.preview.slice(1)
      p.nextStep += ticksPerTile
    })
    if (changed) this.publish()
  }

  onCreate() {
    this.maxMessagesPerSecond=100
    this.maxClients = spawns.length
    this.setState(new World())
    this.setPatchRate(step)
    this.onMessage('resume',client=>{
      const id=client.sessionId
      if(!this.recovering.delete(id))return
      const p=this.state.players.get(id)
      if(!p)return
      this.combat.send(this.combat.fighters.get(id))
      client.send('resumed',{scene:this.encounters.snapshot(id,p,this.state.tick*step),
        accepted:this.guests.get(id)!.accepted})
    })
    this.onMessage('townPortal',(client,life)=>{
      const id=client.sessionId
      const p=this.state.players.get(id)
      const dest=p&&townExit(p)
      if(!p||p.life!==life||this.recovering.has(id)||this.combat.frozen(id)||!dest||
         !open(dest.x,dest.z)||this.encounters.obstacles().has(key(dest.x,dest.z))){
        client.send('portalDenied',null)
        return
      }
      this.combat.stop(this.combat.fighters.get(id))
      this.encounters.leave(id)
      Object.assign(p,dest,{heading:0,nextStep:this.state.tick+ticksPerTile})
      this.publish()
    })
    this.onMessage('walk', (client, move:Move) => {
      const id = client.sessionId
      const player = this.state.players.get(id)
      if (this.recovering.has(id)||!player?.hp || !move || move.life!==player.life || !Number.isSafeInteger(move.seq) || move.seq > 0xffffffff ||
          move.seq <= (this.pending.get(id)?.seq ?? player.ack)) return
      const goal = move.goal
      if (goal !== null && (!goal || !Number.isInteger(goal.x) || !Number.isInteger(goal.z) ||
          !open(goal.x,goal.z))) return
      this.pending.set(id, move)
    })
    this.onMessage('ready',(client,data)=>{
      const id=client.sessionId
      if(this.guests.has(id))return
      try{
        const guest=new Guest(data?.token,data?.seed,data?.useSolo===true)
        guest.rename(data?.name)
        guest.resumable=data?.resume===true
        this.guests.set(id,guest)
        const p=this.spawn(client,guest)
        const loaded=guest.spawn ? guest.revision : null
        guest.save(p)
        client.send('character',{progress:guest.character.progress,hp:p.hp,resumable:guest.resumable,bootId,loaded,revision:guest.revision})
        client.send('scene',this.encounters.snapshot(id,p,this.state.tick*step))
      }catch(error){
        const reason=error instanceof Error?error.message:''
        console.error('Guest join failed',error instanceof Error?error.name:'Unknown')
        client.send('saveError',reason==='Guest already online'?'Character already online. Try again shortly.':
          reason.startsWith('Invalid character')?'Character data rejected. Your browser save is intact.':'Could not load guest save')
        client.leave(4001)
      }
    })
    this.onMessage('rename',(client,value)=>{
      const guest=this.guests.get(client.sessionId)
      const player=this.state.players.get(client.sessionId)
      if(!guest||!player)return
      guest.rename(value)
      player.name=guest.name
    })
    this.onMessage('progress',(client,raw)=>{
      try{this.guests.get(client.sessionId)?.update(raw)}
      catch{client.send('saveError','Character update rejected')}
    })
    this.clock.setInterval(()=>{for(const c of this.clients)this.save(c)},2000)
    this.onMessage('act', (client,action:Action) => {
      const id=client.sessionId
      const p=this.state.players.get(id)
      if(!p?.hp||this.recovering.has(id)||action?.life!==p.life)return
      if(!this.guests.get(id)?.acceptAction(action.seq,this.state.tick))return
      if(!validEncounter(action)||action.charge!==undefined&&!Number.isInteger(action.charge))return
      if(!action?.pvp||!this.combat.input(id,action.pvp,action.look,action.rest===true))return
      if(!action.claim&&!action.follow&&!action.hits?.length)return
      const result=this.encounters.act(id,p,action,this.state.tick*step)
      if (!result) return
      this.publish()
      if (result.strikes.length) {
        this.broadcast('strikes',{id,x:p.x,z:p.z,list:result.strikes})
      }
      this.guests.get(id)?.award(result.receipt.hits??[])
      client.send('receipt',result.receipt)
    })
    let elapsed = 0
    this.setSimulationInterval(delta => {
      elapsed += Math.min(delta,step*5)
      while (elapsed >= step) {
        elapsed -= step
        this.advance()
      }
      this.flushScene()
    }, step)
  }

  private spawn(client: Client,guest:Guest) {
    const occupied = new Set(Array.from(this.state.players.values(), p => p.x))
    const player = new Player()
    player.name = guest.name
    player.x = spawns.find(x => !occupied.has(x))!
    player.z = 0
    player.life = 0
    player.ack = 0
    player.preview = ''
    player.heading = 0
    this.combat.join(client.sessionId,player)
    const saved=guest.spawn
    const {max,level}=guest.character
    Object.assign(player,{max,level,hp:Math.min(max,saved?.hp||max)})
    if(saved?.hp&&open(saved.x,saved.z)&&!this.encounters.obstacles().has(key(saved.x,saved.z))&&
       !Array.from(this.state.players.values()).some(p=>!distance(p,saved))){
      player.x=saved.x
      player.z=saved.z
    }
    this.state.players.set(client.sessionId, player)
    return player
  }

  private recovering=new Set<string>()
  onDrop(client:Client,code?:number){
    const id=client.sessionId
    if(!this.guests.get(id)?.resumable||![1001,1005,1006,4010].includes(code??0))return
    // Keep the fighter in combat while the seat is reserved.
    this.recovering.add(id)
    this.combat.stop(this.combat.fighters.get(id))
    this.allowReconnection(client,20)
  }

  onBeforeShutdown(){
    // Flush the latest received state before Colyseus disconnects sockets.
    for(const [id,guest] of this.guests){
      const p=this.state.players.get(id)
      try{if(p)guest.save(p)}
      catch{console.error('Guest checkpoint failed during shutdown')}
      finally{guest.close()}
    }
    super.onBeforeShutdown()
  }

  onLeave(client: Client) {
    const guest=this.guests.get(client.sessionId)
    const p=this.state.players.get(client.sessionId)
    try{if(p)guest?.save(p)}
    catch{console.error('Could not save guest on leave')}
    finally{guest?.close()}
    this.recovering.delete(client.sessionId)
    this.guests.delete(client.sessionId)
    this.combat.leave(client.sessionId)
    this.encounters.leave(client.sessionId)
    this.pending.delete(client.sessionId)
    this.state.players.delete(client.sessionId)
    this.publish()
    console.log('Left', this.roomId, client.sessionId)
  }
}
