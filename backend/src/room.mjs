import {requestWalk,advanceWalk} from './movement.mjs'
import {randomUUID} from 'node:crypto'
import {deadline,owns,schedule,tickAt,stepMs} from './simulation.mjs'
import {advancePvp,privatePvp} from './pvp.mjs'
import {encounter,view} from './encounters.mjs'
import {GetItemCommand, PutItemCommand} from '@aws-sdk/client-dynamodb'
import {setTimeout as delay} from 'node:timers/promises'

// Only server-routed steps are safe to preview. Never forward client guesses.
const preview=p=>p.bout?.stage==='locked'?'':p.walk??''
const nearby = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)<=24

// A bounded roster fits in one item. A conditional write prevents concurrent
// Lambdas from overwriting each other's moves. Prune missed disconnects on write.
export async function changeRoom(db, table, room, caller, move, send, {worker,wake,resume,clock=Date.now}={}){
  const key={connectionId:{S:'room:'+room}}
  for(let attempt=0;attempt<6;attempt++){
    const {Item}=await db.send(new GetItemCommand({TableName:table,Key:key,ConsistentRead:true}))
    const time=Math.max(clock(),Number(Item?.serverTime?.N??0))
    const now=Math.floor(time/1000)
    const tick=tickAt(time)
    const lease=Item?.lease&&JSON.parse(Item.lease.S)
    if(worker&&!owns(lease,worker,time))return
    const revision=Number(Item?.revision.N??0)+1
    const before=JSON.parse(Item?.roster.S??'[]')
    const controlled=room==='world'
    // Store a bounded, short-lived checkpoint on disconnect or presence expiry.
    // Only the owner gets the opaque ticket. Public IDs never authorize a resume.
    const parked=JSON.parse(Item?.parked?.S??'[]').filter(p=>p.expires>now)
    const sameSocket=before.find(p=>p.socket===caller)
    const returning=controlled&&move?.seq===1&&resume&&!sameSocket
      ? [...before,...parked].find(p=>p.ticket===resume&&p.until+90>now) : undefined
    const previous=sameSocket??returning??(controlled&&move&&parked.find(p=>p.socket===caller))
    if(!worker&&!move&&!previous)return
    if(move&&previous&&!returning&&previous.seq>=move.seq)return
    if(controlled&&move&&!previous&&move.seq!==1)return
    const peers=before.filter(p=>p.socket!==caller&&p!==returning&&p.until>now)
    // Read the connection after the roster on every retry. A disconnect
    // either invalidates this session or advances the roster revision.
    if(move){
      const {Item:session}=await db.send(new GetItemCommand({
        TableName:table,Key:{connectionId:{S:caller}},ConsistentRead:true
      }))
      if(!session?.playerId||session.lobby?.S!==room)return
      move.id=previous?.id??session.playerId.S
    }
    if(move&&peers.length>=16){
      await send(caller,{action:'full'})
      return
    }
    if(controlled){
      for(const p of before){
        if(!p.ticket||p===returning||peers.includes(p)||move&&p===previous)continue
        if(p.until+90<=now)continue
        const {socket,ticket,id,x,z,until,stepAt,chargeAt,cooldowns,reload,root,rootGuard,weak,readyAt,spent,guard,hp,max,level}=p
        parked.push({socket,ticket,id,x,z,until,stepAt,chargeAt,cooldowns,reload,root,rootGuard,weak,readyAt,spent,guard,hp,max,level,expires:now+90})
      }
    }
    const checkpoints=parked.filter(p=>p!==previous).slice(-16)
    const current=move&&{...move,socket:caller,until:now+35,kit:move.kit??previous?.kit}
    if(current){
      if(controlled){
        current.ticket=previous?.ticket??randomUUID()
        if(returning)Object.assign(current,{hp:previous.hp,max:previous.max,level:previous.level})
      }
      delete current.pvp
      delete current.hits
      delete current.follow
      delete current.claim
      current.readyAt=previous?.readyAt
      current.name=move.name??previous?.name
      if(move.chat&&!(previous?.speech?.until>time+3000)){
        current.speech={text:move.chat.trim(),seq:move.seq,until:time+4500}
      }else if(previous?.speech?.until>time)current.speech=previous.speech
      delete current.chat
      // Retain a short-lived animation ID across overlapping snapshots.
      if(move.clip)current.attack={seq:move.seq,clip:move.clip,until:time+900}
      else if(previous?.attack?.until>time)current.attack=previous.attack
      delete current.clip
    }
    const saved=Item?.scene?.S??'{"npcs":{},"drops":[]}'
    const scene=JSON.parse(saved)
    if(current&&controlled)requestWalk(current,previous,move,scene,time,peers)
    const roster=current?[...peers,current]:peers
    const at=worker?tick*stepMs:time
    const moved=[]
    if(controlled){
      for(const p of roster){
        if(!p.walk)continue
        const origin={x:p.x,z:p.z}
        if(advanceWalk(p,roster,scene,time))moved.push({id:p.id,origin})
      }
    }
    const updates=advancePvp(roster,current,previous,move?.pvp,revision,at,Math.random,!!worker)
    for(const {id} of moved)updates.add(id)
    const fighting=current?.bout?.stage==='locked'
    const receipt=encounter(scene,current,fighting?{}:move,revision,at)
    if(current&&!current.shots&&previous?.shots?.until>time)current.shots=previous.shots
    // A delayed worker can arrive after a client already resolved its timer.
    // Preserve the latest committed state and schedule only outstanding work.
    const next=deadline(roster,scene)
    const plan=worker||wake?schedule(lease,worker,time,next,randomUUID):{}
    if(worker&&plan.lease)plan.lease.wake=time+plan.wait
    const encoded=JSON.stringify(scene)
    // A remote fight should not produce pushes for players across the map.
    const changedTiles=moved.map(m=>m.origin)
    if(encoded!==saved){
      const old=JSON.parse(saved)
      for(const n of Object.values(scene.npcs)){
        const prior=old.npcs[n.id]
        if(!prior||prior.hp!==n.hp||prior.x!==n.x||prior.z!==n.z||
           prior.owner!==n.owner||n.swing?.seq===revision){
          changedTiles.push(n)
          if(prior)changedTiles.push(prior)
        }
      }
      for(const d of old.drops)if(!scene.drops.some(item=>item.id===d.id))changedTiles.push(d)
    }
    try{
      await db.send(new PutItemCommand({
        TableName:table,
        Item:{...key,serverTime:{N:String(time)},tick:{N:String(tick)},
          ...(checkpoints.length?{parked:{S:JSON.stringify(checkpoints)}}:{}),
          ...(plan.lease?{lease:{S:JSON.stringify(plan.lease)}}:{}),scene:{S:encoded},revision:{N:String(revision)},roster:{S:JSON.stringify(roster)},expiresAt:{N:String(now+120)}},
        ConditionExpression:Item?'#rev = :old':'attribute_not_exists(#rev)',
        ExpressionAttributeNames:{'#rev':'revision'},
        ExpressionAttributeValues:Item?{':old':Item.revision}:undefined
      }))
    }catch(error){
      if(error.name!=='ConditionalCheckFailedException'||attempt===5)throw error
      await delay(Math.random()*5*2**attempt)
      continue
    }

    const dispatch=async()=>{
      if(!plan.ticket)return
      try{await wake({room,ticket:plan.ticket})}
      catch(error){
        // The next input after lease expiry can retry. Keep serving clients.
        console.error('Simulation wake failed',error.name)
      }
    }
    const waking=dispatch()
    // Acknowledge the caller. Push only to observers entering, leaving or
    // watching the changed area. Never expose gateway connection IDs.
    const changed=!worker&&(!previous||!current||previous.x!==current.x||previous.z!==current.z||
      previous.walk!==current.walk||previous.heading!==current.heading||previous.steps!==current.steps||
      previous.kit!==current.kit||previous.level!==current.level||previous.hp!==current.hp||
      previous.max!==current.max||!!move.clip||current.shots?.seq===move.seq||previous.name!==current.name||current.speech?.seq===move.seq)
    await Promise.all(roster.map(async recipient=>{
      const self=recipient===current
      if(!self&&!recipient.push)return
      if(!self&&(!worker||before.length===roster.length)&&!updates.has(recipient.id)&&!roster.some(p=>updates.has(p.id)&&nearby(p,recipient))&&!changedTiles.some(t=>Math.hypot(t.x-recipient.x,t.z-recipient.z)<=48)&&(!changed||
        !(previous&&nearby(previous,recipient)||current&&nearby(current,recipient))))return
      const players=roster.filter(p=>p!==recipient&&nearby(p,recipient))
        .map(p=>{
          const {id,x,z,heading,steps,seq,kit,hp,max,level,attack,name,speech,profile,fx,bout}=p
          return {
            preview:controlled?preview(p):undefined,
            pvp:profile?.enabled,dueling:bout?true:undefined,fx:fx?.until>time?fx:undefined,
            id,x,z,heading,steps,seq,kit,hp,max,level,
            name,speech:speech?.until>time?{text:speech.text,seq:speech.seq}:undefined,
            attack:attack?.until>time?{clip:attack.clip,seq:attack.seq}:undefined
          }
        })
      // A long shot can enter view from beyond the player visibility radius.
      const volleys=[]
      for(const p of roster){
        if(p===recipient||!(p.shots?.until>time))continue
        const {x,z,seq,list}=p.shots
        if(nearby(p,recipient)||list.some(s=>nearby(scene.npcs[s.id],recipient))){
          volleys.push({id:p.id,x,z,seq,list})
        }
      }
      try{
        await send(recipient.socket,{action:'world',revision,tick,serverTime:time,
          self:controlled?{preview:preview(recipient),x:recipient.x,z:recipient.z,seq:recipient.seq,goal:recipient.goal??null}:undefined,players,volleys,pvp:privatePvp(recipient,time),population:roster.length,scene:view(scene,recipient,time),...(self?{seq:move.seq,receipt,resume:move.seq===1?recipient.ticket:undefined}:{})})
      }catch(error){
        if(self)throw error
        // A missed peer push is repaired by its next heartbeat.
        if(error.name!=='GoneException')console.warn('Peer delivery failed',error.name)
      }
    }))
    await waking
    return plan.wait&&Math.max(1,time+plan.wait-clock())
  }
}
