import {createHash,randomUUID} from 'node:crypto'
import {copyFileSync,existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {writeFile,unlink} from 'node:fs/promises'
import {Duel} from '../../world.js'

import {pathToFileURL} from 'node:url'
import {resolve,sep} from 'node:path'

const storage=process.env.OGSCAPE_DATA_DIR
if(process.env.RENDER==='true'&&!storage)throw Error('Configure OGSCAPE_DATA_DIR on the persistent disk')
const dir=storage?pathToFileURL(resolve(storage)+sep):new URL('../data/',import.meta.url)
mkdirSync(dir,{recursive:true,mode:0o700})
const active=new Set()

// Keep credentials out of public room state, filenames and character records.
function normalize(raw){
  if(typeof raw!=='string'||Buffer.byteLength(raw)>32768)throw Error('Invalid character size')
  const data=JSON.parse(raw)
  const d=new Duel({},{},()=>{},()=>{})
  d.starterKit()
  if(!d.restoreProgress(data))throw Error('Invalid character')
  return {loadout:d,progress:d.progress(),level:d.characterLevel,max:d.maxHP}
}

export class Guest {
  constructor(token,seed,useSolo=false){
    if(typeof token!=='string'||!/^([0-9a-f]{8}-[0-9a-f-]{27})$/.test(token))throw Error('Invalid guest key')
    this.key=createHash('sha256').update(token).digest('hex')
    if(active.has(this.key))throw Error('Guest already online')
    this.file=new URL(this.key+'.json',dir)
    let saved
    try{saved=JSON.parse(readFileSync(this.file,'utf8'))}
    catch(e){if(e.code!=='ENOENT')throw e}
    if(saved!==undefined&&(!saved||typeof saved.name!=='string'||!Number.isInteger(saved.hp)||
        !Number.isInteger(saved.x)||!Number.isInteger(saved.z)))throw Error('Invalid guest record')
    this.revision=Number.isSafeInteger(saved?.revision)?saved.revision:0
    this.accepted=0
    this.character=normalize(saved&&!useSolo?saved.progress:seed)
    if(saved&&useSolo&&saved.progress!==this.character.progress){
      const backup=new URL(this.key+'.before-link.json',dir)
      if(!existsSync(backup))copyFileSync(this.file,backup)
    }
    this.name=saved?.name??'Guest '+randomUUID().slice(0,6)
    this.spawn=saved
    if(this.revision)this.last=saved
    active.add(this.key)
  }
  rename(value){
    if(typeof value!=='string')return
    const name=value.slice(0,64).replace(/[^a-zA-Z0-9_ -]/g,'').replace(/^[ -]+/,'').trim().slice(0,16).trim()
    if(name)this.name=name
  }
  resumable=false
  acceptAction(seq,tick){
    if(this.resumable||seq!==undefined||this.sequence!==undefined){
      if(!Number.isSafeInteger(seq)||seq<1||seq<=(this.sequence??0))return false
      this.sequence=seq
    }
    if(this.actionTick!==tick){this.actionTick=tick;this.actions=0}
    return ++this.actions<=4
  }
  // Melee styles split XP differently, so budget the three melee skills together.
  earned={Melee:0,Ranged:0,Magic:0,Hitpoints:0}
  award(hits){
    for(const {kind,damage} of hits){
      this.earned.Hitpoints+=damage
      const skill=kind==='Bow'?'Ranged':kind==='Melee'?'Melee':'Magic'
      this.earned[skill]+=damage*3+(['Weaken','Root'].includes(kind)?6:0)
    }
  }
  update(raw){
    const next=normalize(raw)
    const prior=this.character.loadout.xp
    for(const skill in prior){
      if(next.loadout.xp[skill]<prior[skill])throw Error('Stale progress')
    }
    const delta=skill=>next.loadout.xp[skill]-prior[skill]
    const used={Melee:delta('Attack')+delta('Strength')+delta('Defence'),
      Magic:delta('Magic'),Ranged:delta('Ranged'),Hitpoints:delta('Hitpoints')}
    for(const skill in used)if(used[skill]>this.earned[skill]+1e-6)throw Error('Unearned XP')
    for(const skill in used)this.earned[skill]-=used[skill]
    this.character=next
    this.accepted++
  }
  snapshot(p){
    // A disconnect during the fall must resume at spawn, never at zero HP.
    const location=p.hp?{x:p.x,z:p.z,hp:p.hp}:{x:-5,z:0,hp:p.max}
    const data={name:this.name,...location,progress:this.character.progress}
    if(this.last?.name===data.name&&this.last.progress===data.progress&&this.last.x===data.x&&this.last.z===data.z&&this.last.hp===data.hp)return
    return data
  }
  // A final synchronous save on leave/shutdown supersedes any in-flight checkpoint.
  async checkpoint(p){
    if(this.writing||this.closed)return
    const data=this.snapshot(p)
    if(!data)return this.revision
    const revision=this.revision+1
    const temp=new URL(this.key+'.'+randomUUID()+'.tmp',dir)
    this.writing=true
    try{
      await writeFile(temp,JSON.stringify({...data,revision}),{mode:0o600,flush:true})
      if(this.closed||this.revision!==revision-1)return
      renameSync(temp,this.file)
      this.revision=revision
      this.last=data
      return revision
    }finally{
      this.writing=false
      if(this.last!==data)await unlink(temp).catch(()=>{})
    }
  }
  save(p){
    const data=this.snapshot(p)
    if(!data)return
    const revision=this.revision+1
    const temp=new URL(this.key+'.tmp',dir)
    writeFileSync(temp,JSON.stringify({...data,revision}),{mode:0o600,flush:true})
    renameSync(temp,this.file)
    this.revision=revision
    this.last=data
  }
  close(){this.closed=true;active.delete(this.key)}
}
