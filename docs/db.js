export function database(name, stores) {
  return new Promise((resolve,reject)=>{
    const r=indexedDB.open('ritmo-'+name,1)
    r.onupgradeneeded=()=>stores.forEach(s=>r.result.createObjectStore(s))
    r.onerror=()=>reject(r.error)
    r.onsuccess=()=>resolve(r.result)
  })
}
export function read(db,store,key,allKeys=false) {
  return new Promise((resolve,reject)=>{
    const s=db.transaction(store).objectStore(store)
    const r=allKeys?s.getAllKeys():s.get(key)
    r.onsuccess=()=>resolve(r.result)
    r.onerror=()=>reject(r.error)
  })
}
export function write(db,stores,fn){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(stores,'readwrite')
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error||new Error('Dados alterados em outra aba. Reabra o aplicativo.'))
    try {fn(tx)} catch(e){tx.abort();reject(e)}
  })
}
// Compare revisions inside the transaction to prevent stale tabs overwriting newer work.
export async function save(db,state,blobs=[],reset=false,sync){
  const copy=structuredClone(state)
  const revision=copy.revision
  copy.revision=crypto.randomUUID()
  await write(db,['data','videos'],tx=>{
    const s=tx.objectStore('data'),r=s.get('state')
    r.onsuccess=()=>{
      if(r.result?.revision!==revision){tx.abort();return}
      s.put(copy,'state')
      if(reset||sync===null)s.delete('sync')
      else if(sync)s.put(sync,'sync')
      const v=tx.objectStore('videos')
      if(reset)v.clear()
      for(const [id,blob] of blobs) blob===null?v.delete(id):v.put(blob,id)
    }
  })
  state.revision=copy.revision
}
