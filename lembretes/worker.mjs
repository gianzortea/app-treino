const origin='https://gianzortea.github.io'
const base64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const encode=value=>base64url(new TextEncoder().encode(JSON.stringify(value)))
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})

function pushEndpoint(value){
  try{
    const u=new URL(value)
    const allowed=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com']
    return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&allowed.includes(u.hostname)&&u.pathname.length>1&&value.length<4096
  }catch{return false}
}

export function validPlan(p){
  if(!p||!Array.isArray(p.days)||!p.days.length||p.days.length>7||!p.days.every(n=>Number.isInteger(n)&&n>=0&&n<=6))return false
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)||typeof p.zone!=='string'||!p.zone||p.zone.length>80)return false
  try{new Intl.DateTimeFormat('en',{timeZone:p.zone});return true}catch{return false}
}

export function dueDate(p,now){
  // Allow a late tick or a temporary push-service error for up to ten minutes.
  const format=new Intl.DateTimeFormat('en-US',{timeZone:p.zone,weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hourCycle:'h23',hour:'2-digit',minute:'2-digit'})
  for(let n=0;n<=10;n++){
    const stamp=Math.floor(now/60000)*60000-n*60000
    if(stamp+59999<p.changed)break
    const v=Object.fromEntries(format.formatToParts(stamp).map(x=>[x.type,x.value]))
    const day=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(v.weekday)
    const date=[v.year,v.month,v.day].join('-')
    if(p.days.includes(day)&&p.time===v.hour+':'+v.minute&&date!==p.sent)return date
  }
  return null
}

// A payload-free Web Push wakes the worker. The notification text comes from the app.
export async function sendPush(endpoint,keys){
  if(!pushEndpoint(endpoint))throw Error('Destino inválido.')
  const token=encode({alg:'ES256',typ:'JWT'})+'.'+encode({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+1800,sub:'https://gianzortea.github.io/app-treino/'})
  const key=await crypto.subtle.importKey('jwk',keys.privateKey,{name:'ECDSA',namedCurve:'P-256'},false,['sign'])
  const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(token))
  // With this Workers compatibility date, manual returns a redirect without
  // forwarding the signed request. The caller treats every 3xx as a failure.
  const response=await fetch(endpoint,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(8000),headers:{
    Authorization:'vapid t='+token+'.'+base64url(sig)+', k='+keys.publicKey,
    TTL:'600',Urgency:'normal',Topic:'ritmo-treino'
  }})
  return response.status
}

export class Agenda {
  constructor(ctx){this.ctx=ctx;this.store=ctx.storage}
  async keys(){
    let keys=await this.store.get('vapid')
    if(!keys){
      const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
      keys={privateKey:await crypto.subtle.exportKey('jwk',pair.privateKey),publicKey:base64url(await crypto.subtle.exportKey('raw',pair.publicKey))}
      await this.store.put('vapid',keys)
    }
    return keys
  }
  async tick(){
    const plans=await this.store.list({prefix:'phone:'})
    if(!plans.size)return
    const keys=await this.keys()
    await Promise.all([...plans].map(async([id,p])=>{
      const date=dueDate(p,Date.now())
      if(!date)return
      const status=await sendPush(p.endpoint,keys).catch(()=>503)
      if(status===404||status===410)await this.store.delete(id)
      else if(status>=200&&status<300)await this.store.put(id,{...p,sent:date})
    }))
  }
  async fetch(req){
    return this.ctx.blockConcurrencyWhile(async()=>{
      const path=new URL(req.url).pathname
      if(path==='/tick'){await this.tick();return reply({ok:true})}
      const b=await req.json()
      if(path==='/key')return reply({key:(await this.keys()).publicKey})
      if(!/^[a-f0-9-]{36}$/.test(b.id))return reply({},400)
      const id='phone:'+b.id
      const old=await this.store.get(id)
      if(path==='/status')return reply({plan:old?{days:old.days,time:old.time,zone:old.zone,endpoint:old.endpoint}:null})
      if(path==='/off'){await this.store.delete(id);return reply({ok:true})}
      if(path==='/save'){
        if(!validPlan(b)||!pushEndpoint(b.endpoint))return reply({error:'Confira os dias, o horário e o navegador.'},400)
        if(!old&&(await this.store.list({prefix:'phone:',limit:10})).size>=10)return reply({error:'Limite de dez aparelhos.'},409)
        await this.store.put(id,{days:b.days,time:b.time,zone:b.zone,endpoint:b.endpoint,changed:Date.now(),sent:old?.sent||''})
        return reply({ok:true})
      }
      if(path==='/test'&&old){
        if(Date.now()-(old.tested||0)<30000)return reply({error:'Aguarde 30 segundos para testar novamente.'},429)
        let status
        try{status=await sendPush(old.endpoint,await this.keys())}
        catch(error){
          const message=['AbortError','TimeoutError'].includes(error.name)?'O envio demorou demais. Tente novamente.':'Falha ao conectar ou assinar o envio. Tente novamente.'
          return reply({error:message},503)
        }
        if(status===404||status===410){await this.store.delete(id);return reply({error:'Permissão expirada. Ative os lembretes novamente.'},410)}
        if(status<200||status>=300){
          const reasons={400:'O provedor recusou o formato do envio.',401:'O provedor recusou a autenticação do envio.',403:'O provedor recusou a credencial desta inscrição.',411:'O provedor exige o tamanho do envio.',413:'O provedor recusou o tamanho do envio.',429:'O provedor limitou os envios. Aguarde e tente novamente.'}
          return reply({error:(reasons[status]||'O provedor recusou o envio.')+' (HTTP '+status+')'},502)
        }
        await this.store.put(id,{...old,tested:Date.now()})
        return reply({ok:true})
      }
      return reply({},404)
    })
  }
}
const agenda=env=>env.AGENDA.get(env.AGENDA.idFromName('ritmo'))
export default {
  async fetch(req,env){
    const url=new URL(req.url)
    const from=req.headers.get('Origin')
    if(![origin,'http://localhost:8787'].includes(from))return reply({},403)
    const cors={'Access-Control-Allow-Origin':from,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type',Vary:'Origin'}
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
    let result
    if(!env.FAMILY_SECRET||req.headers.get('Authorization')!=='Bearer '+env.FAMILY_SECRET)result=reply({},403)
    else if(req.method!=='POST'||!['/key','/save','/status','/off','/test'].includes(url.pathname))result=reply({},404)
    else if(Number(req.headers.get('content-length')||0)>8192)result=reply({},413)
    else{
      try{
        const body=await req.text()
        if(body.length>8192)result=reply({},413)
        else result=await agenda(env).fetch(new Request(req.url,{method:'POST',body}))
      }catch{result=reply({error:'Não foi possível concluir agora.'},503)}
    }
    const headers=new Headers(result.headers)
    for(const [k,v] of Object.entries(cors))headers.set(k,v)
    return new Response(result.body,{status:result.status,headers})
  },
  async scheduled(_,env){const res=await agenda(env).fetch('https://agenda/tick');if(!res.ok)throw Error('Falha no agendamento.')}
}
