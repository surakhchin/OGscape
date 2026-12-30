import {createHash,randomUUID} from 'node:crypto'
import {copyFileSync,existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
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
  return {progress:d.progress(),level:d.characterLevel,max:d.maxHP}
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
  update(raw){
    this.character=normalize(raw)
    this.accepted++
  }
  save(p){
    // A disconnect during the fall must resume at spawn, never at zero HP.
    const location=p.hp?{x:p.x,z:p.z,hp:p.hp}:{x:-5,z:0,hp:p.max}
    const data={name:this.name,...location,progress:this.character.progress}
    if(this.last?.name===data.name&&this.last.progress===data.progress&&this.last.x===data.x&&this.last.z===data.z&&this.last.hp===data.hp)return
    const revision=this.revision+1
    const temp=new URL(this.key+'.tmp',dir)
    writeFileSync(temp,JSON.stringify({...data,revision}),{mode:0o600,flush:true})
    renameSync(temp,this.file)
    this.revision=revision
    this.last=data
  }
  close(){active.delete(this.key)}
}
