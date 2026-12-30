import {createHash,randomUUID} from 'node:crypto'
import {mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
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
  if(typeof raw!=='string'||raw.length>32768)throw Error('Invalid character size')
  const data=JSON.parse(raw)
  const d=new Duel({},{},()=>{},()=>{})
  d.starterKit()
  if(!d.restoreProgress(data))throw Error('Invalid character')
  return {progress:d.progress(),level:d.characterLevel,max:d.maxHP}
}

export class Guest {
  constructor(token,seed){
    if(typeof token!=='string'||!/^([0-9a-f]{8}-[0-9a-f-]{27})$/.test(token))throw Error('Invalid guest key')
    this.key=createHash('sha256').update(token).digest('hex')
    if(active.has(this.key))throw Error('Guest already online')
    this.file=new URL(this.key+'.json',dir)
    let saved
    try{saved=JSON.parse(readFileSync(this.file,'utf8'))}
    catch(e){if(e.code!=='ENOENT')throw e}
    this.character=normalize(saved?saved.progress:seed)
    this.name=saved?.name??'Guest '+randomUUID().slice(0,6)
    this.spawn=saved
    active.add(this.key)
  }
  update(raw){
    this.character=normalize(raw)
  }
  save(p){
    // A disconnect during the fall must resume at spawn, never at zero HP.
    const location=p.hp?{x:p.x,z:p.z,hp:p.hp}:{x:-5,z:0,hp:p.max}
    const data=JSON.stringify({name:this.name,...location,progress:this.character.progress})
    if(data===this.last)return
    const temp=new URL(this.key+'.tmp',dir)
    writeFileSync(temp,data,{mode:0o600})
    renameSync(temp,this.file)
    this.last=data
  }
  close(){active.delete(this.key)}
}
