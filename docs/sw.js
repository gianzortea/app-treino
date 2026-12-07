// Ritmo 1.8. Fetch interception is limited to bundled assets.
import {database,read,write} from './db.js'
import {assets} from './assets.js'

const db=database('offline',['files'])
const root=self.registration.scope
self.addEventListener('push',event=>{
  event.waitUntil(self.registration.showNotification('Hora do treino',{
    body:'Toque para abrir o treino de hoje no Ritmo.',
    icon:new URL('icon-192.png',root).href,tag:'ritmo-lembrete'
  }))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window'})
    const app=windows.find(client=>[root,new URL('index.html',root).href].includes(client.url.split(/[?#]/)[0]))
    if(!app)return self.clients.openWindow(root)
    await app.focus()
    app.postMessage('abrir-hoje')
  })())
})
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
  const worker=async()=>{
    while(queue.length){
      const [url,hash]=queue.shift()
      try{await download(url,hash)}
      catch{
        // Retry transient failures or stale CDN responses without skipping verification.
        await new Promise(resolve=>setTimeout(resolve,1500))
        await download(url+'?v='+hash,hash)
      }
    }
  }
  await Promise.all(Array.from({length:5},worker))
}
// Wait for consent or for every old tab to close. No CacheStorage shared with Cifras.
self.addEventListener('install',e=>e.waitUntil(ensure()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const d=await db, keep=new Set(urls.values())
  const keys=await read(d,'files',null,true)
  await write(d,['files'],tx=>keys.filter(k=>!keep.has(k)).forEach(k=>tx.objectStore('files').delete(k)))
  await self.clients.claim()
})()))
self.addEventListener('message',e=>{
  if(e.data==='check')e.waitUntil(ensure().then(()=>e.ports[0].postMessage(true),()=>e.ports[0].postMessage(false)))
  if(e.data==='apply-update')e.waitUntil(self.skipWaiting())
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
