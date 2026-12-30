// A tab prefers its previous slot on reload. Duplicate tabs can inherit
// sessionStorage, so reserve each slot exclusively before using its key.
export async function reserveGuest(){
  const prefix='ogscape.guest.v1.'
  const preferred=Number(sessionStorage.getItem(prefix+'slot'))
  for(const slot of new Set([preferred,0,1,2,3])){
    if(!Number.isInteger(slot)||slot<0||slot>3)continue
    const key=prefix+slot
    const lease=await new Promise<{slot:number,token:string,release:()=>void}|null>((resolve,reject)=>{
      navigator.locks.request(key,{ifAvailable:true},lock=>{
        if(!lock){resolve(null);return}
        const token=localStorage.getItem(key)??crypto.randomUUID()
        localStorage.setItem(key,token)
        sessionStorage.setItem(prefix+'slot',String(slot))
        return new Promise<void>(release=>resolve({slot,token,release}))
      }).catch(reject)
    })
    if(lease)return lease
  }
  throw Error('All guest slots in use')
}
