import {read,write} from './db.js'
import {reminderService} from './sync.js'

export async function deviceId(db){
  // One ID per installation, including concurrent tabs on first use.
  const key='reminder-device'
  await write(db,['data'],tx=>{
    const store=tx.objectStore('data'),request=store.get(key)
    request.onsuccess=()=>{if(!request.result)store.put(crypto.randomUUID(),key)}
  })
  return read(db,'data',key)
}

export async function loadReminder(db,connection){
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))throw Error('Abra o Ritmo no Chrome do Android para configurar as notificações.')
  if(!connection)throw Error('Conecte este aparelho à sincronização para acessar o serviço da família.')
  if(!navigator.onLine)throw Error('Conecte o aparelho à internet para configurar o lembrete.')
  const [config,id,reg]=await Promise.all([reminderService(connection),deviceId(db),navigator.serviceWorker.getRegistration(new URL('./',location.href))])
  if(!reg?.active)throw Error('Aguarde o aviso Pronto para usar offline e abra os lembretes novamente.')
  async function call(path,data={}){
    let r
    try{
      r=await fetch(config.url+'/'+path,{method:'POST',headers:{Authorization:'Bearer '+config.secret,'Content-Type':'application/json'},
        body:JSON.stringify({...data,id}),credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(15000)})
    }catch{throw Error('Sem resposta do serviço. Verifique a internet e tente novamente.')}
    const result=await r.json()
    if(!r.ok)throw Error(result.error||'O serviço não confirmou a alteração.')
    return result
  }
  const [status,{key},sub]=await Promise.all([call('status'),call('key'),reg.pushManager.getSubscription()])
  const raw=Uint8Array.from(atob(key.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
  return {
    plan:status.plan,active:!!sub&&sub.endpoint===status.plan?.endpoint&&Notification.permission==='granted',
    async save(days,time,zone){
      if(!days.length||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Escolha ao menos um dia e um horário.')
      const permission=await Notification.requestPermission()
      if(permission!=='granted')throw Error('Para ativar, permita as notificações do Ritmo nas configurações do navegador.')
      let subscription=await reg.pushManager.getSubscription()
      if(subscription){
        const previous=new Uint8Array(subscription.options.applicationServerKey)
        if(previous.length!==raw.length||!raw.every((v,i)=>v===previous[i])){await subscription.unsubscribe();subscription=null}
      }
      subscription||=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:raw})
      await call('save',{days,time,zone,endpoint:subscription.endpoint})
    },
    test:()=>call('test'),
    async off(){
      await call('off')
      const sub=await reg.pushManager.getSubscription()
      if(sub)await sub.unsubscribe()
    }
  }
}
