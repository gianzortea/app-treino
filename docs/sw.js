// Ritmo 1.2.1. The worker only handles bundled assets, never authenticated API requests.
import {database,read,write} from './db.js'
import {assets} from './assets.js'

const db=database('offline',['files'])
const root=self.registration.scope
const urls=new Map(Object.entries(assets).map(([path,hash])=>[new URL(path,root).href,hash]))
urls.set(root,assets['index.html'])

async function download(url,hash){
  const r=await fetch(url,{cache:'reload'})
  if(!r.ok) throw Error(url)
  const b=await r.blob()
  const digest=await crypto.subtle.digest('SHA-256',await b.arrayBuffer())
  const actual=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
  if(actual!==hash)throw Error('Download incompleto: '+url)
  await write(await db,['files'],tx=>tx.objectStore('files').put(b,hash))
  return b
}
async function ensure(){
  const keys=new Set(await read(await db,'files',null,true))
  const queue=Array.from(urls).filter(([u,h])=>u!==root&&!keys.has(h))
  const worker=async()=>{while(queue.length){await download(...queue.shift())}}
  await Promise.all(Array.from({length:5},worker))
}
// New versions wait until all old tabs close. No CacheStorage shared with Cifras.
self.addEventListener('install',e=>e.waitUntil(ensure()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const d=await db, keep=new Set(urls.values())
  const keys=await read(d,'files',null,true)
  await write(d,['files'],tx=>keys.filter(k=>!keep.has(k)).forEach(k=>tx.objectStore('files').delete(k)))
  await self.clients.claim()
})()))
self.addEventListener('message',e=>{
  if(e.data==='check')e.waitUntil(ensure().then(()=>e.ports[0].postMessage(true),()=>e.ports[0].postMessage(false)))
})
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url)
  u.search=''
  u.hash=''
  const hash=urls.get(u.href)
  if(!hash||e.request.method!=='GET')return
  e.respondWith((async()=>{
    const blob=await read(await db,'files',hash)||await download(u.href,hash)
    return new Response(blob,{headers:{'Content-Type':blob.type,'Content-Length':blob.size}})
  })())
})
