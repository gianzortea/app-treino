import {initial,validate,targets,detailed} from './model.js'

export const repo='gianzortea/app-treino-dados'
const repoId=1486176855
const path='/contents/ritmo.enc.json'
const api='https://api.github.com/repos/'+repo
const encoder=new TextEncoder()
const utf8=new TextDecoder('utf-8',{fatal:true})
const domain=encoder.encode('ritmo/sync/1/'+repoId)
const LIMIT=950000
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const ids=ps=>ps.map(p=>p.id)
const byId=ps=>new Map(ps.map(p=>[p.id,p]))

// Only these fields are shared. Credentials, media blobs, drafts, live workouts and
// profile names stay on the device. Normalize order of object keys across devices.
export function snapshot(s){
  const p=s.prefs
  return {
    plans:s.plans.map(t=>({id:t.id,title:t.title,example:!!t.example,items:t.items.map(targets)})),
    next:s.next||null,
    prefs:{goal:p.goal,level:p.level,days:p.days,minutes:p.minutes,gear:p.gear,priority:p.priority,likes:p.likes,avoid:p.avoid},
    custom:s.custom.map(e=>({id:e.id,name:e.name,group:e.group,gear:e.gear,tip:e.tip,video:false})).sort((a,b)=>a.id.localeCompare(b.id)),
    history:s.history.map(t=>({id:t.id,source:t.source,extra:t.extra,title:t.title,start:t.start,end:t.end,timer:0,
      items:t.items.map((i,n)=>({...targets(i),original:i.original,slot:i.slot??n,done:i.done,logs:i.logs.map(l=>({value:l.value,kg:l.kg}))}))
    })).sort((a,b)=>b.end-a.end||a.id.localeCompare(b.id))
  }
}
function checked(value){
  validate({app:'ritmo',type:'registros',version:1,data:value})
  if(value.plans.length?!ids(value.plans).includes(value.next):value.next!==null)throw Error('Próxima ficha inválida.')
  return snapshot(value)
}
export function applySnapshot(s,data){
  data=structuredClone(data)
  if(s.active&&data.history.some(t=>t.id===s.active.id))throw Error('Esta sessão já foi finalizada em outro aparelho. Encerre a sessão local para comparar os registros.')
  const local=byId(s.custom)
  return {...s,...data,custom:data.custom.map(e=>({...e,video:!!local.get(e.id)?.video})),
    received:data.history.reduce((ts,t)=>Math.max(ts,t.end),s.received)}
}

// Three-way reconciliation. Never use device clocks to resolve competing edits.
// The last successfully shared snapshot distinguishes real deletions from missing data.
export function reconcile(base,left,right,choices={}){
  if(!right)return {data:checked(left),conflicts:[]}
  const conflicts=[]
  const pick=(key,title,b,l,r)=>{
    if(equal(l,r)||equal(b,r))return l
    if(equal(b,l))return r
    if(choices[key]==='remote')return r
    if(choices[key]!=='local')conflicts.push({key,title,l,r})
    return l
  }
  const first=snapshot(initial())
  const b=base||first
  // On first connection untouched samples are placeholders. Absence on a new
  // device is not a deletion request for a pre-existing shared record.
  function combine(kind,label,appendOnly=false){
    const bs=byId(b[kind]),ls=byId(left[kind]),rs=byId(right[kind]),out=new Map()
    for(const id of new Set([...rs.keys(),...ls.keys()])){
      const l=ls.get(id),r=rs.get(id),old=bs.get(id)
      let result
      if(!base&&!l)result=r
      else if(!base&&!r)result=equal(old,l)?undefined:l
      else if(appendOnly&&(!l||!r))result=l||r
      else result=pick(kind+'/'+id,label+' · '+((l||r).title||(l||r).name),old,l,r)
      if(result)out.set(id,result)
    }
    return out
  }
  const merged=combine('plans','Ficha')
  const custom=[...combine('custom','Exercício',true).values()]
  const history=[...combine('history','Sessão',true).values()]
  const ls=ids(left.plans),rs=ids(right.plans)
  const common=new Set(ls.filter(id=>rs.includes(id)&&merged.has(id)))
  const shared=list=>list.filter(id=>common.has(id))
  const preferred=pick('order','Ordem das fichas',shared(ids(b.plans)),shared(ls),shared(rs))
  const order=[...preferred]
  // Insert new IDs near their original neighbors without losing concurrent additions.
  for(const list of [rs,ls]){
    let prev
    for(const id of list){
      if(!merged.has(id))continue
      if(!order.includes(id)){
        const following=list.slice(list.indexOf(id)+1).find(x=>order.includes(x))
        order.splice(prev?order.indexOf(prev)+1:following?order.indexOf(following):order.length,0,id)
      }
      prev=id
    }
  }
  const plans=order.map(k=>merged.get(k))
  const valid=k=>merged.has(k)?k:null
  const l=valid(left.next),r=valid(right.next)
  const next=(l&&r?pick('next','Próxima ficha',valid(b.next),l,r):l||r)||plans[0]?.id||null
  const prefs=pick('prefs','Preferências',b.prefs,left.prefs,right.prefs)
  return {data:checked({plans,next,custom,history,prefs}),conflicts}
}

function b64(bytes){
  let out=''
  for(let n=0;n<bytes.length;n+=8192)out+=String.fromCharCode(...bytes.subarray(n,n+8192))
  return btoa(out)
}
const decode=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
export const minPasswordLength=8
export async function derive(password){
  password=password.normalize('NFC')
  if(password.trim().length<minPasswordLength||password.length>200)throw Error(`Use uma senha de ${minPasswordLength} a 200 caracteres.`)
  const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:domain},
    material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function transform(bytes,stream){
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())
}
// V2 separates the long-lived data key from the password used for enrollment.
// Only devices with a saved baseline take the migration path from V1. Once
// enrolled, each device keeps its own encrypted copy (slot) in IndexedDB.
const slotDomain=encoder.encode('ritmo/device-key/2/'+repoId)
const dataDomain=(ring,version)=>version===1?domain:encoder.encode('ritmo/sync/'+version+'/'+repoId+'/'+JSON.stringify(ring??null))
const importDataKey=raw=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])
async function protectKey(raw,key){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:slotDomain},key,raw)
  return {iv:b64(iv),cipher:b64(new Uint8Array(cipher))}
}
async function openKey(slot,key){
  try{
    const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(slot.iv),additionalData:slotDomain},key,decode(slot.cipher))
    if(raw.byteLength!==32)throw Error()
    return new Uint8Array(raw)
  }catch{throw Error('Acesso inválido. Para conectar um aparelho novo, use a senha atual e um QR novo.')}
}
export async function seal(data,key,ring){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const normalized=checked(data)
  // Older clients discard new targets. Block their writes before normalization.
  const version=detailed(normalized)?3:ring?2:1
  const plain=encoder.encode(JSON.stringify(normalized))
  const bytes=await transform(plain,new CompressionStream('gzip'))
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:dataDomain(ring,version)},key,bytes)
  const packed=JSON.stringify({version,ring,iv:b64(iv),cipher:b64(new Uint8Array(cipher))})
  if(packed.length>LIMIT)throw Error('O arquivo ultrapassou o limite de sincronização. Use o backup local.')
  return packed
}
export async function unseal(packed,key){
  const doc=JSON.parse(packed)
  if(doc.version!==3&&doc.version!==(doc.ring?2:1))throw Error('Versão de dados desconhecida. Atualize o app.')
  let bytes
  try{bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(doc.iv),additionalData:dataDomain(doc.ring,doc.version)},key,decode(doc.cipher))}
  catch{throw Error('Senha incorreta ou dados danificados. Nenhuma alteração foi aplicada.')}
  return checked(JSON.parse(utf8.decode(await transform(bytes,new DecompressionStream('gzip')))))
}

// Fixed repository identity, no redirects, no token in query strings or logging.
export function credential(token){
  if(!/^github_pat_[A-Za-z0-9_]{20,240}$/.test(token))throw Error('Use um token fine-grained exclusivo deste repositório.')
  return token
}
export async function lockToken(token,key){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(credential(token)))
  return {iv,bytes}
}
async function unlock(cfg){
  return credential(utf8.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:cfg.access.iv},cfg.key,cfg.access.bytes)))
}

// No invitation is hosted online or embedded in a URL. Bind the purpose,
// destination and timestamp to the ciphertext so none can be substituted.
export const inviteTTL=10*60*1000
const invitePrefix='RITMO:1:'+repoId+':'
export class PasswordNeeded extends Error{}
export async function invite(cfg,password){
  if(!cfg.base||cfg.paired)throw Error('Sincronize no PC antes de conectar o celular.')
  const r=await remote(cfg)
  let key=cfg.key
  if(r.ring&&!equal(r.ring.current,r.slot)){
    if(!password)throw new PasswordNeeded('A senha mudou. Digite a senha atual para gerar o QR.')
    key=await derive(password)
    await openKey(r.ring.current,key)
  }
  const token=await unlock(cfg)
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const header=invitePrefix+Date.now()+':'
  const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(header)},key,encoder.encode(token))
  return header+b64(iv)+b64(new Uint8Array(bytes))
}
export function checkInvite(text){
  if(typeof text!=='string'||text.length>500||!text.startsWith(invitePrefix))throw Error('Leia o QR de conexão que aparece no Ritmo do PC.')
  const match=/^(\d{13}):([A-Za-z0-9+/]{16})([A-Za-z0-9+/]{60,360}={0,2})$/.exec(text.slice(invitePrefix.length))
  if(!match)throw Error('Convite inválido. Gere outro QR no PC.')
  const [,time,nonce,payload]=match,age=Date.now()-Number(time)
  if(age< -60000||age>inviteTTL)throw Error('QR fora do prazo. Confira os relógios e gere outro no PC.')
  return {header:invitePrefix+time+':',nonce,payload}
}
export async function join(text,password){
  const {header,nonce,payload}=checkInvite(text)
  const key=await derive(password)
  let token
  try{
    token=utf8.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(nonce),additionalData:encoder.encode(header)},key,decode(payload)))
  }catch{throw Error('Senha incorreta ou QR danificado. Tente novamente.')}
  const config={key,paired:true,access:await lockToken(token,key)}
  // Never persist the invitation or replace access before validating the
  // private repo and decrypting the current data with the supplied key.
  const r=await remote(config)
  if(!r.data)throw Error('Sincronize o PC antes de conectar o celular.')
  return {...config,slot:r.slot}
}
async function call(cfg,route,body,missing=false){
  const token=await unlock(cfg)
  const headers={Authorization:'Bearer '+credential(token),Accept:'application/vnd.github+json'}
  if(body)headers['Content-Type']='application/json'
  let res
  try{
    res=await fetch(api+route,{method:body?'PUT':'GET',headers,body:body&&JSON.stringify(body),
      redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)})
  }catch{throw Error('Sem resposta do GitHub. Os dados locais continuam disponíveis.')}
  if(missing&&res.status===404)return null
  if(!res.ok){
    if(body&&[409,422].includes(res.status))throw new Retry('O outro aparelho enviou mudanças. Tentando atualizar.')
    const msg={401:cfg.paired?'Acesso vencido. Atualize o token no PC e leia o novo QR.':'Token inválido ou expirado. Atualize o acesso.',403:'Confira a permissão Contents → Read and write e os limites do GitHub.',
      404:'Confira se o token tem acesso ao repositório de dados.',429:'Limite do GitHub. Tente novamente mais tarde.'}
    throw Error(msg[res.status]||'GitHub indisponível ('+res.status+').')
  }
  return res.json()
}
export class Retry extends Error{}
async function privateRepository(cfg){
  const meta=await call(cfg,'')
  if(meta.private!==true||meta.id!==repoId||meta.default_branch!=='main')throw Error('Sincronização bloqueada. Confira o repositório privado e a branch main.')
}
export async function reminderService(cfg){
  await privateRepository(cfg)
  const file=await call(cfg,'/contents/ritmo-lembretes.json?ref=main',undefined,true)
  if(!file)throw Error('O serviço de lembretes ainda precisa ser ativado pelo PC.')
  const config=JSON.parse(atob(file.content))
  if(!/^https:\/\/ritmo-lembretes\.[a-z0-9-]+\.workers\.dev$/.test(config.url)||!/^[a-f0-9]{64}$/.test(config.secret))throw Error('Configuração do serviço de lembretes inválida.')
  return config
}
export async function remote(cfg){
  await privateRepository(cfg)
  const file=await call(cfg,path+'?ref=main',undefined,true)
  if(!file){
    if(cfg.base||cfg.paired)throw Error('O arquivo remoto desapareceu. A sincronização foi suspensa.')
    return {data:null,sha:null}
  }
  if(file.type!=='file'||!file.sha||file.size>LIMIT||file.encoding!=='base64')throw Error('Arquivo remoto inválido.')
  const packed=atob(file.content),{version,ring}=JSON.parse(packed)
  if([1,3].includes(version)&&!ring&&!cfg.slot){
    const data=cfg.base&&cfg.sha===file.sha?cfg.base:await unseal(packed,cfg.key)
    return {sha:file.sha,data}
  }
  if(![2,3].includes(version)||!ring?.current||!ring?.legacy)throw Error('Versão de dados incompatível. Nenhum dado foi alterado.')
  const slot=cfg.slot||(cfg.base?ring.legacy:ring.current)
  const dataKey=await importDataKey(await openKey(slot,cfg.key))
  const data=await unseal(packed,dataKey)
  return {sha:file.sha,data,dataKey,ring,slot}
}
export async function changePassword(cfg,password,isCurrent){
  if(!cfg?.base||cfg.paired)throw Error('Use o PC que já está sincronizado.')
  const key=await derive(password)
  const r=await remote(cfg)
  if(cfg.sha!==r.sha)throw new Retry('Há alterações online. Sincronize antes de alterar a senha.')
  const raw=r.slot?await openKey(r.slot,cfg.key):crypto.getRandomValues(new Uint8Array(32))
  const slot=await protectKey(raw,key)
  const ring={current:slot,legacy:r.ring?.legacy||await protectKey(raw,cfg.key)}
  const access=await lockToken(await unlock(cfg),key)
  const content=btoa(await seal(r.data,await importDataKey(raw),ring))
  raw.fill(0)
  if(!await isCurrent())throw new Retry('O acesso local mudou. Reabra o app.')
  // Same file and SHA guard as a normal sync. A stale writer cannot undo the
  // rotation. If the acknowledgment is lost, the original device slot still works.
  const result=await call(cfg,path,{branch:'main',message:'Atualiza acesso do Ritmo',content,sha:r.sha})
  if(!result?.content?.sha)throw Error('Não foi possível confirmar a troca. Sincronize e tente novamente.')
  return {...cfg,key,access,slot,sha:result.content.sha,at:Date.now()}
}
export async function exchange(cfg,local,isCurrent,decision){
  const r=await remote(cfg)
  // Bind user choices to the exact two snapshots the user has reviewed.
  const choices=decision?.sha===r.sha&&equal(decision.local,local)?decision.choices:{}
  const {data,conflicts}=reconcile(cfg.base,local,r.data,choices)
  if(conflicts.length)return {review:{conflicts,sha:r.sha,local,remote:r.data,choices}}
  let sha=r.sha
  if(!equal(data,r.data)){
    const content=btoa(await seal(data,r.dataKey||cfg.key,r.ring))
    if(!await isCurrent())throw new Retry('Dados locais alterados.')
    const result=await call(cfg,path,{branch:'main',message:'Atualiza Ritmo',content,...(sha?{sha}:{})})
    if(!result?.content?.sha)throw new Retry('Verificando o envio.')
    sha=result.content.sha
  }
  return {config:{...cfg,slot:r.slot,base:data,sha,at:Date.now()},changed:!equal(data,local)}
}
