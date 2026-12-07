import * as M from './model.js'
import {database,read,save} from './db.js'
import {icons} from './icons.js'
import * as Sync from './sync.js'
import * as QR from './qr.js'
import {loadReminder} from './reminders.js'
import {videoCredit} from './credits.js'

const $=s=>document.querySelector(s)
const root=$('#app'), modal=$('#modal')
const h=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const icon=(n,cls='')=>`<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${icons[n]}</svg>`
const handlers=new Map()
let serial=0,db,s,page='Hoje',toastTime,installEvent,offline='Preparando offline',ready=false,worker,mediaURL,busy=false
const bind=fn=>{handlers.set(String(++serial),fn);return `data-f="${serial}"`}
const button=(label,fn,cls='btn',ico='',attr='')=>`<button type="button" class="${cls}" ${bind(fn)} ${attr}>${ico?icon(ico):''}${label}</button>`
const small=(ico,name,fn,cls='')=>button('',fn,'square '+cls,ico,`aria-label="${h(name)}" title="${h(name)}"`)
const title=t=>`<h2>${h(t)}</h2>`
const line=(label,b)=>`<div class="between">${title(label)}${b}</div>`
const hint=t=>`<p class="hint">${h(t)}</p>`
const actions=(...buttons)=>`<div class="actions">${buttons.join('')}</div>`
const letter=n=>n<26?String.fromCharCode(65+n):String(n+1)
const date=(ts,options={day:'numeric',month:'short',year:'numeric'})=>new Date(ts).toLocaleDateString('pt-BR',options)
const fullDate=()=>date(Date.now(),{weekday:'long',day:'numeric',month:'long'})
const name=()=>s.names[s.role==='admin'?1:0]
const exercise=i=>M.ex(s,i.id)
const gear=e=>e.gear.join(' + ')||'Peso corporal'
const meta=e=>h(e.group+' · '+gear(e))
const number=n=>n.toLocaleString('pt-BR')
const range=i=>i.min+(i.max!==i.min?'–'+i.max:'')+(i.unit==='s'?' s':' reps')
const loadText=w=>number(w.min)+(w.min===w.max?'':'–'+number(w.max))+' kg'+(w.side?' por lado':'')
const block=i=>`${i.sets} × ${range(i)}`+(i.weight?' · '+loadText(i.weight):'')
const pyramid=i=>i.pyramid?'1 pirâmide · '+i.pyramid.reps+' reps por etapa · '+i.pyramid.kg.map(number).join(' → ')+' kg':''
const target=i=>(i.pyramid?pyramid(i)+'. Depois, ':'')+block(i)
const clearExtras=i=>{delete i.weight;delete i.pyramid;delete i.ref}
const empty=(ico,t,txt,btn='')=>`<div class="panel empty">${icon(ico)}${title(t)}${hint(txt)}${btn}</div>`
const saveState=async(blobs,reset)=>{
  try{
    await save(db,s,blobs,reset)
    if(reset)resetSync(null)
    else if(syncConfig)queueSync(4000)
  }
  catch(e){s=await read(db,'data','state')||M.initial();resetSync(await read(db,'data','sync')); close();go('Hoje');throw Error('Não foi possível salvar. '+e.message)}
}
function toast(t){
  const el=$('#toast')
  if(modal.open)modal.append(el)
  el.textContent=t;el.classList.add('show')
  clearTimeout(toastTime);toastTime=setTimeout(()=>el.classList.remove('show'),4500)
}
function clean(){
  const used=new Set(Array.from(document.querySelectorAll('[data-f]'),e=>e.dataset.f))
  for(const id of handlers.keys())if(!used.has(id))handlers.delete(id)
}
async function run(fn,event){
  if(busy)return
  busy=true
  try{await fn(event)}catch(e){toast(e.message||'Não foi possível concluir.')}
  finally{busy=false;clean()}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-f]')
  if(b)run(handlers.get(b.dataset.f),e)
})
document.addEventListener('change',e=>{
  if(e.target.dataset.f)run(handlers.get(e.target.dataset.f),e)
})
function clearModal(){
  endPairing()
  document.body.append($('#toast'))
  if(mediaURL){URL.revokeObjectURL(mediaURL);mediaURL=null}
  modal.innerHTML=''
}
function close(){modal.close();clearModal()}
modal.addEventListener('cancel',e=>{e.preventDefault();close()})
modal.addEventListener('click',e=>{if(e.target===modal)close()})
function dialog(t,body,wide=false){
  clearModal()
  modal.className=wide?'wide':''
  modal.innerHTML=`<article><header class="between"><h2 id="dialog-title">${h(t)}</h2>${small('x','Fechar',close)}</header>${body}</article>`
  modal.showModal();modal.scrollTop=0
}
function confirmAction(t,txt,label,fn){
  dialog(t,hint(txt)+actions(button('Cancelar',close),button(label,async()=>{close();await fn()},'primary')))
}
function go(p){close();page=p;render();window.scrollTo(0,0)}
history.pushState(null,'','#app')
window.onpopstate=()=>{
  if(modal.open)close()
  else if(page==='Editor'||page==='Preferências')go('Fichas')
  else if(page!=='Hoje')go('Hoje')
  else return
  history.pushState(null,'','#app')
}
const logo=`<span class="logo"><svg viewBox="10 19 62 42" aria-hidden="true"><path d="M15 56L30 24H41L26 56Z M33 56L48 24H60L45 56Z M51 56L58 41H68L61 56Z"/></svg>ritmo</span>`
const sections={'Hoje':'house','Fichas':'layers','Exercícios':'dumbbell','Histórico':'chart-no-axes-column','Ajustes':'settings'}
function render(){
  const views={Hoje:today,Fichas:plans,Exercícios:library,Histórico:historyView,Ajustes:settings,Editor:editor,Preferências:preferences,Treino:session}
  const selected=page==='Treino'?'Hoje':page in sections?page:'Fichas'
  const nav=Object.entries(sections).map(([k,i])=>button(k,()=>go(k),'nav '+(selected===k?'current':''),i,selected===k?'aria-current="page"':'')).join('')
  const profile=button(`<span class="avatar">${icon(s.role==='admin'?'shield-check':'user-round')}</span><span class="ptxt"><b>${h(name())}</b><small>${s.role==='admin'?'Administrador':'Pessoal'}</small></span>${icon('chevron-down')}`,profiles,'profile','','aria-label="Trocar perfil"')
  const syncButton=button(syncBadge(),syncPanel,'syncBadge')
  root.innerHTML=`<aside>${logo}<nav>${nav}</nav>${syncButton}${profile}</aside><main><div class="mobilebar">${logo}${syncButton}${profile}</div>${updateBanner()}${views[page]()}</main>`
  paintUpdate()
  if(page==='Exercícios')attachFilter()
  tick();clean()
}
const status=()=>icon(ready?'circle-check':'cloud-download')+offline
function head(t,sub='',b=''){
  return `<header class="heading"><div><h1>${h(t)}</h1>${sub?`<p>${h(sub)}</p>`:''}</div>${b}</header>`
}
const stats=p=>`<span class="stats"><span>${icon('clock-3')}${M.estimate(p)} min</span><span>${icon('dumbbell')}${p.items.length} exercícios</span></span>`
const addPlan=()=>button('Nova ficha',methods,'primary','plus')
function today(){
  const a=s.active,p=a||s.plans.find(p=>p.id===s.next)
  const heading=head('Hoje',fullDate(),button(status(),offlineInfo,'status'))
  if(!p)return heading+empty('layers','Vamos montar seu treino?','Crie uma ficha ou receba sugestões pelas suas preferências.',addPlan())
  const k=s.plans.findIndex(q=>q.id===(a?a.source:p.id))
  const order=k<0?s.plans:[...s.plans.slice(k+1),...s.plans.slice(0,k)]
  return heading+`<div class="dashboard"><section>
  <div class="hero"><div class="eyebrow"><span>${a?.extra?'Avulso':k<0?'Treino':'Treino '+letter(k)}</span>${p.example?'Exemplo':a?'Em andamento':''}</div>
  <h2>${h(p.title)}</h2>${stats(p)}
  ${button(a?'Continuar treino':'Iniciar treino',()=>a?go('Treino'):begin(p,false),'primary start','play')}</div>
  ${line('Exercícios de hoje',a?button('Continuar',()=>go('Treino'),'link','arrow-right'):button('Editar ficha',()=>edit(p),'link','pencil'))}
  <div class="panel rows">${p.items.map((i,n)=>previewRow(i,n)).join('')}</div>
  </section><section class="rail">${week()}
  <div class="panel pad"><h2>Na sequência</h2>${order.slice(0,3).map(q=>button(`<span class="letter">${letter(s.plans.indexOf(q))}</span><span class="grow"><b>${h(q.title)}</b><small>${q.items.length} exercícios · ${M.estimate(q)} min</small></span>${icon('chevron-right')}`,()=>planInfo(q),'next')).join('')||hint('A mesma ficha se repete.')}
  ${button('Ver todas as fichas '+icon('arrow-right'),()=>go('Fichas'),'link all')}</div>
  </section></div>`
}
function week(){
  const monday=new Date()
  monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7)
  const day=n=>new Date(monday.getFullYear(),monday.getMonth(),monday.getDate()+n)
  const recent=s.history.filter(t=>t.end>=monday&&t.end<day(7)&&t.items.some(i=>i.done||i.logs.length))
  return `<div class="panel pad week">${line('Sua semana',small('calendar-days','Ver histórico',()=>go('Histórico')))}
    <div class="weekdays">${['S','T','Q','Q','S','S','D'].map((x,n)=>{
    const d=day(n),done=recent.some(t=>date(t.end)===date(d))
    return `<div class="${date(d)===date(Date.now())?'now':''}">${x}<span class="${done?'done':''}">${done?icon('check'):d.getDate()}</span></div>`
  }).join('')}</div>
  <div class="between"><span>Meta semanal</span><b>${recent.length} de ${s.prefs.days} treinos</b></div>
  <progress value="${recent.length}" max="${s.prefs.days}"></progress></div>`
}
function thumb(e){
  return e.video&&!e.id.startsWith('custom-')?`<img class="thumb" loading="lazy" src="./thumb/${e.id}.webp" alt="">`:`<span class="thumb placeholder">${icon('dumbbell')}</span>`
}
function previewRow(i,n){
  const e=exercise(i)
  return button(`<span class="rownum">${i.done?icon('check'):String(n+1).padStart(2,'0')}</span>${thumb(e)}<span class="grow"><b>${h(e.name)}</b><small>${target(i)} · ${i.rest} s de descanso</small></span><span class="rounded">${icon(e.video?'play':'info')}</span>`,()=>movement(e,i),'preview')
}
async function movement(e,i){
  const personal=e.id.startsWith('custom-')
  dialog(e.name,`<p>${meta(e)}</p>${e.video?'<video playsinline muted loop controls></video>':hint('Sem vídeo neste aparelho.') }
    ${personal&&!e.video?actions(button('Importar do Instagram',()=>importVideo(e,i),'primary','download')):''}
    ${e.video?actions(button('0,5×',()=>{$('video').playbackRate=.5}),button('1×',()=>{$('video').playbackRate=1}),button('Tela cheia',()=>$('video').requestFullscreen(),'btn','expand')):''}
    ${i?hint(target(i)+' · '+i.rest+' s de descanso'+lastWeight(e.id)):''}<p class="tip">${h(e.tip)}</p>
    ${instagramLinks(e,i)}${videoCredit(e.id)}
    ${personal&&e.video?actions(button('Trocar vídeo',()=>importVideo(e,i)),button('Salvar uma cópia',()=>copyVideo(e),'btn','download'),
      button('Remover vídeo',()=>confirmAction('Remover vídeo?', 'Apenas o vídeo deste aparelho será apagado. A ficha, a referência e o histórico serão mantidos.', 'Remover vídeo',()=>setVideo(e,i,null)),'link')):''}`,true)
  if(!e.video)return
  const el=$('video')
  el.onerror=()=>toast('Não foi possível reproduzir este vídeo. Confira o download.')
  const blob=e.id.startsWith('custom-')?await read(db,'videos',e.id):await fetch('./video/'+e.id+'.mp4').then(r=>r.blob())
  if(!$('video')||!el.isConnected)return
  el.src=mediaURL=URL.createObjectURL(blob)
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches) el.play().catch(()=>{})
}
function instagramLinks(e,i){
  const refs=i?.ref?[i.ref]:[...new Set(s.plans.flatMap(p=>p.items.filter(row=>row.id===e.id&&row.ref).map(row=>row.ref)))]
  return refs.map((ref,n)=>`<p><a href="${h(ref)}" target="_blank" rel="noopener noreferrer">Abrir no Instagram${refs.length>1?' · '+(n+1):''} ↗</a></p>`).join('')
}
async function videoBlob(file,id){
  if(!file.size||file.size>20e6||!['video/mp4','video/webm'].includes(file.type))
    throw Error('Selecione um vídeo MP4 ou WebM de até 20 MB.')
  let total=file.size
  for(const k of await read(db,'videos',null,true))if(k!==id)total+=(await read(db,'videos',k)).size
  if(total>80e6)throw Error('Limite de 80 MB por aparelho. Remova outro vídeo pessoal ou escolha um arquivo menor.')
  return new Blob([await file.arrayBuffer()],{type:file.type})
}
async function setVideo(e,i,blob){
  const local=s.custom.find(x=>x.id===e.id)
  if(!local)throw Error('Reabra o exercício para atualizar o vídeo.')
  local.video=!!blob
  await saveState([[e.id,blob]])
  render()
  await movement(local,i)
  toast(blob?'Vídeo salvo para uso offline neste aparelho.':'Vídeo removido deste aparelho.')
}
async function copyVideo(e){
  const blob=await read(db,'videos',e.id)
  if(!blob)throw Error('Vídeo indisponível. Importe novamente.')
  const a=document.createElement('a')
  a.download=e.name.replace(/[^\p{L}\d -]/gu,'')+(blob.type==='video/mp4'?'.mp4':'.webm')
  a.href=URL.createObjectURL(blob)
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
function importVideo(e,i){
  const links=instagramLinks(e,i)
  dialog('Importar do Instagram',`<p><b>${h(e.name)}</b></p>
    <p>1. No Instagram, abra o vídeo e toque em <b>Compartilhar → Baixar</b>, se disponível.</p>
    ${links}
    <p>2. Volte aqui e selecione o vídeo da galeria ou da pasta Downloads.</p>
    <input id="clip" type="file" accept="video/mp4,video/webm" hidden>
    ${actions(button('Selecionar vídeo',()=>$('#clip').click(),'primary','upload'))}
    ${hint('MP4 ou WebM de até 20 MB. O vídeo fica só neste aparelho e entra no backup completo.')}
    <details><summary>Não aparece Baixar?</summary>
    <p>Salvar no Instagram guarda um favorito. Para assistir offline, peça o arquivo ao autor ou use uma gravação própria. Importe apenas vídeos que você pode usar.</p></details>`)
  const input=$('#clip')
  input.onchange=()=>run(async()=>{
    const file=input.files[0]
    if(!file)return
    input.value=''
    const blob=await videoBlob(file,e.id)
    if(!input.isConnected)return
    dialog('Conferir movimento',`<p><b>${h(e.name)}</b></p>
      <video controls muted playsinline preload="auto"></video>
      <p id="clipStatus" role="status">Aperte play para conferir a demonstração.</p>
      ${actions(button('Escolher outro',()=>importVideo(e,i)),
        button(e.video?'Substituir vídeo':'Salvar offline',()=>setVideo(e,i,blob),'primary','check','id="saveClip" disabled'))}`)
    const video=$('video'),save=$('#saveClip'),status=$('#clipStatus')
    const error=()=>{
      save.disabled=true
      status.textContent='O navegador não conseguiu abrir o vídeo. Tente outro arquivo, de preferência MP4 com vídeo H.264.'
    }
    video.onerror=error
    video.onloadeddata=()=>{
      if(!video.videoWidth||!video.videoHeight)return error()
      save.disabled=false
      status.textContent=e.video?'Ao confirmar, você substitui o vídeo deste exercício só neste aparelho.':'Confira se o movimento corresponde ao exercício antes de salvar.'
    }
    video.src=mediaURL=URL.createObjectURL(blob)
  })
}
function lastWeight(id){
  for(const t of s.history){
    const i=t.items.findLast(i=>i.id===id&&i.logs.some(l=>l.kg!=null))
    if(i)return ' · Última carga '+number(i.logs.findLast(l=>l.kg!=null).kg)+' kg'+(i.weight?.side?' por lado':'')
  }
  return ''
}

async function begin(p,extra){
  if(s.active)return confirmAction('Treino em andamento','Encerre o treino atual antes de iniciar outro.','Continuar treino',()=>go('Treino'))
  M.start(s,p,extra);await saveState();go('Treino')
}
const timerBar=()=>`<div class="timer" hidden>${icon('timer')} Descanso <strong></strong>${small('x','Parar descanso',async()=>{s.active.timer=0;await saveState();tick()})}</div>`
function tick(){
  for(const b of document.querySelectorAll('.timer')){
    b.hidden=!s.active?.timer
    if(b.hidden)continue
    const v=Math.max(0,Math.ceil((s.active.timer-Date.now())/1000))
    b.querySelector('strong').textContent=v?Math.floor(v/60)+':'+String(v%60).padStart(2,'0'):'Concluído'
  }
}
setInterval(tick,500)
function session(){
  const a=s.active,done=M.completed(a)
  const adapt=button('Ajustar para hoje',adaptToday,'link','sliders-horizontal')
  return `<div class="narrow">${button('Hoje',()=>go('Hoje'),'link','arrow-left')}
  ${head(a.title,done+' de '+a.items.length+' exercícios concluídos',button('Encerrar',endWorkout,'btn'))}
  <progress value="${done}" max="${a.items.length}"></progress>${adapt}${timerBar()}
  ${a.items.map((i,n)=>{
    const e=exercise(i)
    return `<div class="panel workrow ${i.done?'finished':''}"><div class="row">${thumb(e)}<div class="grow"><b>${h(e.name)}</b><small>${target(i)} · ${i.rest} s${lastWeight(i.id)}</small></div>
    ${button(i.logs.length?i.logs.length+' séries':'Detalhes',()=>details(i),'link')}</div>
    <div class="row tools">${button(e.video?'Ver movimento':'Ver instrução',()=>movement(e,i),'plain',e.video?'circle-play':'info')}
    ${button('Trocar',()=>swap(i,n),'plain','arrow-left-right')}
    ${button(i.done?'Desfazer':'Concluir',async()=>{i.done=!i.done;await saveState();render()},i.done?'btn success':'primary',i.done?'undo-2':'check')}</div></div>`
  }).join('')}
  ${actions(button('Continuar depois',()=>go('Hoje')),button('Finalizar treino',endWorkout,'primary','check'))}</div>`
}
function adaptToday(){
  const a=s.active
  const pick=()=>a.items.filter((_,n)=>$('#use'+n).checked)
  const time=()=>{$('#estimate').textContent=pick().length?M.estimate({items:pick()})+' min estimados':'Selecione ao menos um exercício'}
  dialog('Ajustar para hoje',hint('Desmarque o que não cabe no tempo ou no equipamento disponível. Esses exercícios saem apenas da sessão de hoje. Registros já feitos são mantidos.')+
    a.items.map((i,n)=>`<label class="row"><input type="checkbox" id="use${n}" checked ${i.done||i.logs.length?'disabled':''} ${bind(time)}> ${h(exercise(i).name)}</label>`).join('')+
    '<strong id="estimate"></strong>'+actions(button('Aplicar só hoje',async()=>{
      const selected=pick()
      if(!selected.length)return
      a.items=selected;close();await redraw()
    },'primary')))
  time()
}
function endWorkout(){
  const a=s.active,done=M.completed(a),partial=done<a.items.length
  dialog('Encerrar o treino?',hint(done+' de '+a.items.length+' exercícios concluídos. '+(a.extra?'Este treino avulso não altera a sequência.':'Finalizar avança para a próxima ficha.'))+
  actions(button('Continuar depois',()=>go('Hoje')),button(partial?'Finalizar parcial':'Finalizar',async()=>{
    M.finish(s);await saveState();go('Histórico');toast('Treino salvo.')
  },'primary'))+button('Descartar treino',()=>confirmAction('Descartar treino?','Os registros desta sessão serão removidos. A ficha continua pendente.','Descartar',async()=>{s.active=null;await saveState();go('Hoje')}),'link danger'))
}
function select(id,label,values,current,fn){
  const entries=values.map(x=>Array.isArray(x)?x:[x,x])
  if(!entries.some(([v])=>v===current))entries.push([current,current])
  return `<label>${h(label)}<select id="${id}" ${fn?bind(fn):''}>${entries.map(([v,l])=>`<option value="${h(v)}" ${current===v?'selected':''}>${h(l)}</option>`).join('')}</select></label>`
}
const seq=(n,start=1,step=1)=>Array.from({length:n},(_,k)=>start+k*step)
const val=id=>$('#'+id).value
const logtext=(l,i)=>number(l.value)+(i.unit==='s'?' s':' reps')+(l.kg===null?'':' · '+number(l.kg)+' kg'+(i.weight?.side?' por lado':''))
function details(i){
  const prev=i.logs.at(-1)
  const steps=i.pyramid?.kg.length||0,n=i.logs.length
  const step=n<steps,first=n===steps
  const kg=step?i.pyramid.kg[n]:first?i.weight?.min:prev?.kg
  const count=step?i.pyramid.reps:first?i.min:prev?.value
  dialog(exercise(i).name,hint('Meta · '+target(i)+lastWeight(i.id))+timerBar()+
    (steps?hint(step?'Pirâmide · etapa '+(n+1)+' de '+steps:'Série '+(n-steps+1)+' após a pirâmide'):'')+
    `<div class="fields">${select('count',i.unit==='s'?'Segundos':'Repetições',seq(i.unit==='s'?600:100),count)}
      ${select('kg',i.weight?.side?'Carga por lado (kg)':'Carga (kg)',[['','Sem carga'],...seq(501,0)],kg==null?'':Math.floor(kg))}
      ${select('fraction','Fração (kg)',[0,.25,.5,.75].map(n=>[n,'+ '+number(n)]),kg==null?0:kg%1)}</div>`+
    actions(button('Descanso · '+i.rest+' s',async()=>{s.active.timer=Date.now()+1000*i.rest;await saveState();tick()},'btn','timer'),
      button('Registrar série',async()=>{
        i.logs.push({kg:val('kg')===''&&!+val('fraction')?null:+val('kg')+ +val('fraction'),value:+val('count')})
        if(i.rest&&n+1>=steps)s.active.timer=Date.now()+1000*i.rest
        await saveState();render();details(i)
      },'primary','plus'))+
    i.logs.map((l,n)=>`<div class="between strip">Série ${n+1}<b>${logtext(l,i)}</b>${small('trash-2','Apagar série',async()=>{i.logs.splice(n,1);await saveState();render();details(i)})}</div>`).join('')+
    hint('Confirme os valores de cada série. Ao terminar, marque Concluir no exercício.'))
  tick()
}
function swap(i,n){
  if(i.done||i.logs.length)return toast('Desfaça a conclusão e remova as séries antes de trocar.')
  const list=M.library(s).filter(e=>M.allowed(s.prefs,e)&&!s.active.items.some(k=>k.id===e.id)).sort((a,b)=>M.score(s,b)-M.score(s,a))
  const same=list.filter(e=>e.group===exercise(i).group)
  const pick=e=>{
    const src=s.plans.find(p=>p.id===s.active.source)
    n=i.slot??n
    const permanent=src&&[i.id,i.original].includes(src.items[n]?.id)
    const apply=async both=>{
      if(both){src.items[n].id=e.id;src.example=false}
      i.id=e.id;await saveState();close();render()
    }
    dialog('Trocar por '+e.name+'?',hint('Confira a meta antes de treinar. A carga anterior não é transferida.')+
      setupItem(M.item(i.id,i.sets,i.min,i.max,i.rest,i.unit),async v=>{
        const both=val('scope')==='both'
        clearExtras(i)
        Object.assign(i,v)
        if(both)src.items[n]=M.targets(i)
        await apply(both)
      },select('scope','Aplicar em',permanent?[['once','Só hoje'],['both','Alterar a ficha']]:[['once','Só hoje']],'once')))
  }
  dialog('Trocar exercício',hint('Alternativas do mesmo grupo muscular com o equipamento selecionado.')+
    button('Ver outros grupos',()=>picker('Alternativas',list,pick),'link')+
    (same.length?listRows(same,pick):hint('Nenhuma alternativa. Confira os equipamentos em Preferências.')))
}
function plans(){
  return head('Fichas','Sua sequência de treinos',addPlan())+
    actions(button('Preferências',()=>go('Preferências'),'btn','sliders-horizontal'),button('Importar',chooseFile,'btn','upload'),button('Exportar',exportsMenu,'btn','download'))+
    (s.draft?`<div class="notice between">Rascunho salvo ${button('Continuar edição',()=>go('Editor'),'link','arrow-right')}</div>`:'')+
    `<div class="planGrid">${s.plans.map((p,n)=>`<div class="panel pad"><div class="between"><span class="letter">${letter(n)}</span>
      ${p.id===s.next?'<span class="tag">Próximo treino</span>':''}${small('ellipsis','Opções da ficha',()=>planOptions(p,n))}</div>
      <h2>${h(p.title)}</h2>${stats(p)}${p.example?hint('Ficha de exemplo'):''}
      ${actions(button('Ver ficha',()=>planInfo(p),'btn','eye'),button('Editar',()=>edit(p),'link','pencil'))}</div>`).join('')}</div>`+
    (!s.plans.length?empty('layers','Nenhuma ficha','Monte a primeira ficha para começar.',addPlan()):'')
}
function planInfo(p){
  dialog(p.title,stats(p)+actions(button('Editar',()=>edit(p),'btn','pencil'),button('Treino avulso',()=>begin(p,true)),button('Iniciar na sequência',()=>begin(p,false),'primary','play'))+
    hint('Iniciar na sequência passa para a ficha seguinte a esta ao finalizar. Como avulso, a próxima ficha permanece igual.')+
    p.items.map(previewRow).join(''),true)
}
const option=(ico,label,txt,fn)=>button(`<span class="grow"><b>${h(label)}</b><small>${h(txt)}</small></span>${icon('chevron-right')}`,fn,'option',ico)
function planOptions(p,n){
  const commit=async()=>{await saveState();close();render()}
  const move=async delta=>{s.plans.splice(n,1);s.plans.splice(n+delta,0,p);await commit()}
  dialog(p.title,
    option('target','Definir como próxima','Aparecerá na tela Hoje.',async()=>{s.next=p.id;await commit()})+
    option('copy','Duplicar','Editar uma cópia.',()=>draft([M.plan(p.title,M.clone(p.items))]))+
    option('download','Exportar ficha','Somente esta ficha, sem registros.',()=>exportFile('ficha',[p]))+
    actions(n?button('Subir',()=>move(-1),'btn','arrow-up'):'',n<s.plans.length-1?button('Descer',()=>move(1),'btn','arrow-down'):'',
      button('Excluir ficha',()=>confirmAction('Excluir '+p.title+'?','As sessões já iniciadas e o histórico serão preservados.','Excluir',async()=>{
        s.plans.splice(n,1)
        if(s.next===p.id)s.next=(s.plans[n]||s.plans[0])?.id||null
        await commit()
      }),'link danger','trash-2')))
}
function methods(){
  dialog('Como montar o treino?',
    option('pencil','Montar manualmente','Escolha exercícios e metas.',()=>draft([M.plan()]))+
    option('sliders-horizontal','Sugestão local','Personalize por seleção, mesmo offline.',()=>go('Preferências'))+
    option('sparkles','Usar OpenRouter','Disponível no PC com o serviço local.',()=>aiDialog())+
    option('history','Aproveitar um treino','Abra uma sessão e transforme em ficha.',()=>go('Histórico')))
}
async function draft(plans,mode='append',note=''){
  const apply=async()=>{s.draft={plans,index:0,note,mode,base:JSON.stringify(s.plans)};await saveState();go('Editor')}
  if(s.draft)return confirmAction('Substituir o rascunho?','Sua edição anterior ainda não foi aplicada.','Substituir',apply)
  await apply()
}
const edit=p=>draft([M.clone(p)],'edit')
const redraw=async()=>{await saveState();render()}
function editor(){
  const d=s.draft,p=d.plans[d.index]
  const move=async(n,j)=>{p.items.splice(j,0,p.items.splice(n,1)[0]);await redraw()}
  const add=()=>picker('Adicionar exercício',M.library(s),async e=>{
    p.items.push(e.timed?M.item(e.id,2,20,30,60,'s'):M.item(e.id));await redraw();close()
  })
  return `<div class="narrow">${button('Fichas',()=>go('Fichas'),'link','arrow-left')}
    ${head('Editar ficha','Rascunho salvo neste aparelho',small('trash-2','Descartar rascunho',()=>confirmAction('Descartar rascunho?','As fichas ativas não serão alteradas.','Descartar',async()=>{s.draft=null;await saveState();go('Fichas')})))}
    ${d.note?`<p class="notice">${h(d.note)}</p>`:''}
    ${d.plans.length>1?actions(...d.plans.map((q,n)=>button('Treino '+letter(n),async()=>{d.index=n;await redraw()},n===d.index?'primary':'btn'))):''}
    <div class="panel pad">${line(p.title,small('pencil','Renomear ficha',()=>rename(p.title,async t=>{p.title=t;await redraw()})))}${stats(p)}
    ${p.items.map((i,n)=>`<div class="editrow"><div class="row">${thumb(exercise(i))}<div class="grow"><b>${h(exercise(i).name)}</b><small>${target(i)} · ${i.rest} s de descanso</small></div></div>
    <div class="row">${n?small('arrow-up','Subir',()=>move(n,n-1)):''}${n<p.items.length-1?small('arrow-down','Descer',()=>move(n,n+1)):''}
    ${small('trash-2','Remover exercício',async()=>{p.items.splice(n,1);await redraw()})}
    ${small('arrow-left-right','Trocar exercício',()=>picker('Trocar',M.library(s),async e=>{if(i.id!==e.id)clearExtras(i);i.id=e.id;close();await redraw()}))}
    ${button('Metas',()=>dialog(exercise(i).name,setupItem(i,async v=>{clearExtras(i);Object.assign(i,v);close();await redraw()})),'link','sliders-horizontal')}</div></div>`).join('')}
    ${actions(button('Adicionar exercício',add,'btn','plus'))}</div>
    ${actions(button('Voltar',()=>go('Fichas')),button(d.mode==='replace'?'Revisar sequência':'Salvar ficha',saveDraft,'primary','check'))}</div>`
}
function rename(current,apply){
  dialog('Editar nome',`<label>Nome<input id="rename" maxlength="80" value="${h(current)}"></label>`+actions(button('Salvar',async()=>{
    const v=val('rename').trim()
    if(v){close();await apply(v)}else toast('Informe um nome.')
  },'primary')))
}
function setupItem(i,apply,extra=''){
  const ns=[...seq(60),...seq(36,75,15)]
  return `<div class="fields">
    ${select('sets','Séries',seq(12),i.sets)}
    ${select('unit','Medida',[['reps','Repetições'],['s','Segundos']],i.unit)}
    ${select('min','Mínimo',ns,i.min)}${select('max','Máximo',ns,i.max)}
    ${select('rest','Descanso (s)',seq(41,0,15),i.rest)}${extra}</div>
    <details ${i.weight||i.pyramid?'open':''}><summary>Carga e pirâmide (opcionais)</summary>
    <div class="fields">
    <label>Carga (kg)<input id="low" inputmode="decimal" value="${i.weight?.min??''}"></label>
    <label>Até (kg)<input id="high" inputmode="decimal" value="${i.weight?.max!==i.weight?.min?i.weight.max:''}"></label>
    ${select('side','Medida da carga',[['no','Em kg'],['yes','Por lado']],i.weight?.side?'yes':'no')}
    ${select('stepReps','Reps por etapa',seq(100),i.pyramid?.reps||10)}</div>
    <label>Cargas da pirâmide em kg, separadas por espaço<input id="steps" value="${i.pyramid?.kg.join(' ')||''}"></label></details>
    <details><summary>Referência online</summary><label>Link do Instagram<input id="ref" type="url" value="${h(i.ref)}"></label></details>`+
    actions(button('Aplicar',async()=>{
      const v=M.item(i.id,+val('sets'),+val('min'),+val('max'),+val('rest'),val('unit'))
      if(v.max<v.min)return toast('O máximo deve ser igual ou maior que o mínimo.')
      const kg=x=>Number(x.replace(',','.'))
      const low=val('low').trim(),high=val('high').trim(),steps=val('steps').trim()
      if(high&&!low)return toast('Informe também a carga mínima.')
      if(low)v.weight={min:kg(low),max:kg(high||low),side:val('side')==='yes'}
      if(steps)v.pyramid={reps:+val('stepReps'),kg:steps.split(/\s+/).map(kg)}
      if(!M.validItem(v,new Set([i.id])))return toast('Confira a faixa de kg (0 a 500, a cada 0,25) e a pirâmide (2 a 15 cargas, em repetições).')
      if(val('ref').trim())v.ref=val('ref').trim().split('?')[0].replace(/\/?$/,'/')
      if(!M.validItem(v,new Set([i.id])))return toast('Use o link direto de uma publicação ou reel do Instagram.')
      await apply(v)
    },'primary'))
}
const summarize=(p,state=s)=>`<strong>${h(p.title)}</strong><ul>${p.items.map(i=>`<li>${h(M.ex(state,i.id).name)} · ${target(i)} · ${i.rest} s</li>`).join('')}</ul>`
async function saveDraft(){
  const d=s.draft
  if(d.plans.some(p=>!p.items.length))return toast('Adicione pelo menos um exercício a cada ficha.')
  const commit=async()=>{
    d.plans.forEach(p=>delete p.example)
    const index=s.plans.findIndex(p=>p.id===d.plans[0].id)
    if(d.mode==='replace'){s.plans=d.plans;s.next=s.plans[0].id}
    else if(d.mode==='edit'&&index>=0)s.plans[index]=d.plans[0]
    else {s.plans.push(...d.plans);s.next||=s.plans[0].id}
    s.draft=null;await saveState();go('Fichas');toast('Ficha salva.')
  }
  if(d.mode==='replace')return dialog('Revisar sequência',hint('Ativar substitui todas as fichas. O histórico e o treino em andamento são preservados.')+
    `<details><summary>Sequência atual</summary>${s.plans.map(p=>summarize(p)).join('')}</details><h3>Nova sequência</h3>${d.plans.map(p=>summarize(p)).join('')}`+
    actions(button('Voltar',close),button('Ativar sequência',commit,'primary')),true)
  if(d.mode==='edit'&&d.base!==JSON.stringify(s.plans))return confirmAction('Fichas alteradas','Salvar este rascunho pode substituir uma alteração mais recente.','Salvar mesmo assim',commit)
  await commit()
}

const normalized=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
function listRows(list,pick){
  return list.map(e=>button(`${thumb(e)}<span class="grow"><b>${h(e.name)}</b><small>${meta(e)}${e.video?'':' · Sem demonstração'}</small></span>${icon('chevron-right')}`,()=>pick(e),'preview result','',
  `data-group="${h(e.group)}" data-words="${h(normalized([e.name,e.alias,e.group,gear(e)].join(' ')))}"`)).join('')
}
function searchable(list,pick){
  return `<div class="filters"><label>Buscar<input type="search" placeholder="Nome ou equipamento"></label>${select('group','Grupo muscular',['Todos',...M.groups],'Todos')}</div>
    <div class="panel rows">${listRows(list,pick)}<p class="noResults" hidden>Nenhum exercício encontrado.</p></div>`
}
function attachFilter(container=root){
  const search=container.querySelector('[type=search]'),g=container.querySelector('#group')
  const apply=()=>{
    let n=0
    for(const e of container.querySelectorAll('.result')){
      e.hidden=!(g.value==='Todos'||e.dataset.group===g.value)||!normalized(search.value.trim()).split(/\s+/).every(w=>e.dataset.words.includes(w))
      if(!e.hidden)n++
    }
    container.querySelector('.noResults').hidden=n>0
  }
  search.oninput=g.onchange=apply;apply()
}
function picker(t,list,pick){
  dialog(t,searchable(list,pick),true);attachFilter(modal)
}
function library(){
  const all=M.library(s)
  return head('Exercícios',all.length+' exercícios · '+all.filter(e=>e.video).length+' com vídeo',button('Cadastrar',()=>custom(),'primary','plus'))+
    searchable([...s.custom,...all.filter(e=>!e.id.startsWith('custom-'))],e=>e.id.startsWith('custom-')?dialog(e.name,actions(button('Ver exercício',()=>movement(e)),button('Importar do Instagram',()=>importVideo(e),'btn','download'),button('Vídeo e instruções',()=>custom(e),'btn','pencil'))):movement(e))
}
function custom(old){
  dialog(old?'Atualizar demonstração':'Exercício próprio',`<label>Nome<input id="customName" maxlength="80" value="${h(old?.name)}" ${old?'disabled':''}></label>
    ${old?hint(old.group+' · '+gear(old)):select('muscle','Grupo',M.groups,'Quadríceps')+select('equipment','Equipamento',['Peso corporal',...M.equipment],'Peso corporal')}
    <label>Instrução opcional<input id="tip" maxlength="500" value="${h(old?.tip)}"></label>
    <label>Vídeo opcional · MP4 ou WebM, até 20 MB<input type="file" id="videoFile" accept="video/mp4,video/webm"></label>`+
    actions(button('Salvar exercício',async()=>{
      const name=val('customName').trim(),file=$('#videoFile').files[0]
      if(!name)return toast('Informe o nome do exercício.')
      const e=old||{id:'custom-'+M.uid(),name,group:val('muscle'),gear:val('equipment')==='Peso corporal'?[]:[val('equipment')],video:false}
      const tip=val('tip').trim(),blob=file&&await videoBlob(file,e.id)
      e.tip=tip
      if(blob)e.video=true
      if(!old)s.custom.push(e)
      await saveState(blob?[[e.id,blob]]:[]);go('Exercícios')
    },'primary')))
}
function preferences(){
  const p=s.prefs
  const field=(k,label,values)=>select(k,label,values,p[k],async e=>{p[k]=typeof p[k]==='number'?+e.target.value:e.target.value;await saveState()})
  const toggle=async(k,x)=>{
    if(p[k].includes(x))p[k]=p[k].filter(v=>v!==x)
    else {
      p[k].push(x)
      if(k==='likes'||k==='avoid'){const other=k==='likes'?'avoid':'likes';p[other]=p[other].filter(v=>v!==x)}
    }
    await redraw()
  }
  const chips=(k,vs)=>`<div class="chips">${vs.map(x=>button(h(x),()=>toggle(k,x),'chip '+(p[k].includes(x)?'on':''),'',`aria-pressed="${p[k].includes(x)}"`)).join('')}</div>`
  const choose=(k,t)=>`<h3>${t}</h3><div class="chips">${p[k].map(x=>button(h(M.ex(s,x).name),()=>toggle(k,x),'chip on','x')).join('')}
    ${button('Selecionar',()=>picker(t,M.library(s).filter(e=>!p[k].includes(e.id)),async e=>{close();await toggle(k,e.id)}),'chip','plus')}</div>`
  return `<div class="narrow">${button('Fichas',()=>go('Fichas'),'link','arrow-left')}
    ${head('Preferências','As respostas ficam salvas neste aparelho.')}
    <div class="panel pad"><div class="fields">
    ${field('goal','Objetivo',M.goals)}${field('level','Experiência',M.levels)}
    ${field('days','Treinos por semana',seq(6))}${field('minutes','Minutos por treino',[20,30,40,45,60,75,90])}</div>
    <h3>Equipamentos disponíveis</h3>
    ${button(p.gear.length?'Limpar seleção':'Selecionar todos',async()=>{p.gear=p.gear.length?[]:[...M.equipment];await redraw()},'link')}
    ${chips('gear',M.equipment)}${hint('Sem equipamento selecionado, serão sugeridos apenas exercícios com peso corporal.')}
    <h3>Grupos prioritários</h3>${chips('priority',M.groups)}
    ${choose('likes','Exercícios favoritos') + choose('avoid','Exercícios a evitar')}</div>
    ${hint('As sugestões usam suas preferências e o histórico local. Revise o rascunho antes de ativar. Em caso de dor, interrompa o exercício e procure orientação profissional.')}
    ${actions(button('Usar IA no PC',()=>aiDialog(),'btn','sparkles'),button('Gerar sugestão local',localSuggestion,'primary','layers'))}</div>`
}
async function localSuggestion(){
  const {plans,gaps}=M.suggest(s)
  if(!plans.length)return toast('Sem exercícios compatíveis. Revise equipamentos e exclusões.')
  const note='Sugestão local · '+plans.length+' de '+s.prefs.days+' fichas. '+(gaps.length?'Sem opções compatíveis para '+gaps.join(', ')+'. ':'')+'Confira as metas e ajuste o rascunho.'
  await draft(plans,'replace',note)
}
function historyView(){
  const logs=s.history.flatMap(t=>t.items.filter(i=>i.logs.length).map(i=>i.id))
  const ids=[...new Set(logs)]
  return head('Histórico',s.history.length+' treinos registrados')+
  `<div class="dashboard"><section>${s.history.length?`<div class="panel pad">${s.history.map(t=>option(M.completed(t)===t.items.length?'circle-check':'history',t.title,
    date(t.end)+' · '+(M.completed(t)===t.items.length?'Completo':'Parcial')+' · '+M.completed(t)+' de '+t.items.length+(t.extra?' · Avulso':''),()=>sessionInfo(t))).join('')}</div>`:
    empty('history','Seu histórico começa aqui','Finalize um treino para consultar os exercícios e as séries.',button('Ir para Hoje',()=>go('Hoje'),'primary'))}</section>
    <section class="rail">${week()}<div class="panel pad">${title('Evolução')}
    ${ids.length?ids.map(id=>option('activity',M.ex(s,id).name,lastWeight(id).slice(3),()=>evolution(id))).join(''):hint('Registre séries para comparar repetições e cargas entre treinos.')}</div></section></div>`
}
function evolution(id){
  dialog(M.ex(s,id).name,s.history.flatMap(t=>t.items.filter(i=>i.id===id&&i.logs.length).map(i=>`<div class="strip"><b>${date(t.end)}</b><small>${i.logs.map(l=>logtext(l,i)).join(' / ')}</small></div>`)).join(''))
}
function sessionInfo(t){
  dialog(t.title,hint(date(t.end)+' · '+M.completed(t)+' de '+t.items.length+' exercícios concluídos')+
    t.items.map(i=>`<div class="strip"><b>${h(exercise(i).name)}</b>
    ${i.id!==i.original?`<small>Substituiu ${h(M.ex(s,i.original).name)}</small>`:''}
    <small>${i.done?'Concluído':'Pendente'} · Meta ${target(i)}</small>
    <small>${i.logs.length?i.logs.map(l=>logtext(l,i)).join(' / '):'Sem séries registradas'}</small></div>`).join('')+
    actions(button('Criar ficha deste treino',()=>draft([M.plan(t.title,t.items.map(M.targets))]),'primary','copy')))
}
function profiles(){
  dialog('Perfis locais',hint('Ambos editam as mesmas fichas e veem o mesmo histórico pessoal. Os perfis não têm senha.')+
    ['aluna','admin'].map((r,n)=>`<div class="row">${option(r===s.role?'circle-check':'user-round',s.names[n],n?'Administrador':'Pessoal',async()=>{s.role=r;await saveState();close();render()})}
      ${small('pencil','Editar nome',()=>rename(s.names[n],async v=>{s.names[n]=v;await redraw();profiles()}))}</div>`).join(''))
}
const received=()=>s.received?'Registros importados até '+date(s.received)+'.':'Nenhum histórico importado.'
function settings(){
  return `<div class="narrow">${head('Ajustes','Ritmo · Dados locais')}
  <div class="panel pad">${option('users-round','Perfis',name(),profiles)}
  ${option('smartphone','Instalação e uso offline',offline,offlineInfo)}
  ${option('refresh-cw','Procurar atualização','Verificar se há uma nova versão do Ritmo.',()=>{checkVersion(true)})}
  ${option('cloud','Sincronização online','Conectar aparelhos e sincronizar fichas e histórico.',syncPanel)}
  ${option('calendar-days','Lembretes de treino','Dias e horário para receber uma notificação neste aparelho.',reminderPanel)}
  ${option('sliders-horizontal','Preferências','Equipamentos, objetivos e exclusões.',()=>go('Preferências'))}
  ${option('sparkles','OpenRouter','Sugestão com IA no computador.',()=>aiDialog())}</div>
  <h2>Arquivos e backup</h2><div class="panel pad">
  ${option('download','Exportar','Levar fichas ou registros a outro aparelho.',exportsMenu)}
  ${option('upload','Importar',received(),chooseFile)}
  ${option('database','Backup completo',s.backup?'Última exportação em '+date(s.backup):'Inclui vídeos próprios e rascunho.',()=>exportFile('backup'))}</div>
  ${hint('Limpar os dados do navegador pode apagar todos os registros. Guarde o backup em um local privado. Os arquivos exportados não são criptografados.')}
  <details><summary>Créditos e versão</summary><p>Ritmo 1.8 · <a href="https://github.com/namnq/workout-free-videos">Workout Free Videos</a> (CC0), DVIDS, CDC e animações do Ritmo. Créditos dos novos vídeos junto às demonstrações. Manrope (OFL), Lucide (ISC), QR Code Generator (MIT) e jsQR (Apache 2.0). As demonstrações são referências visuais.</p></details></div>`
}

async function reminderPanel(){
  const title='Lembretes de treino'
  dialog(title,hint('Consultando este aparelho…'))
  const marker=$('#dialog-title')
  let service
  try{service=await loadReminder(db,syncConfig)}
  catch(error){if(marker.isConnected)dialog(title,hint(error.message)+actions(button('Tentar novamente',reminderPanel)));return}
  if(!marker.isConnected)return
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
  const p=service.plan||{days:[],time:'18:00',zone}
  const labels=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']
  dialog(title,hint(service.active?'Lembrete ativo neste aparelho.':'Escolha quando receber o aviso Hora do treino.')+
    '<fieldset class="reminderDays"><legend>Dias da semana</legend>'+[1,2,3,4,5,6,0].map(d=>
      `<label><input type="checkbox" name="reminderDay" value="${d}" ${p.days.includes(d)?'checked':''}>${labels[d]}</label>`).join('')+'</fieldset>'+
    `<label>Horário<input type="time" id="reminderTime" value="${h(p.time)}" required></label>`+
    hint('Fuso ao salvar: '+zone+(p.zone!==zone?' · Agendamento atual: '+p.zone:''))+
    actions(button(service.active?'Salvar alterações':'Ativar lembrete',async()=>{
      const days=[...modal.querySelectorAll('[name="reminderDay"]:checked')].map(input=>Number(input.value))
      await service.save(days,val('reminderTime'),zone)
      await reminderPanel();toast('Dias e horário salvos.')
    },'primary'),service.active?button('Enviar teste',async()=>{await service.test();toast('Teste enviado ao serviço de notificações.')}):'',
    service.plan?button('Desativar',async()=>{await service.off();close();toast('Lembrete desativado neste aparelho.')}):''))
}

function exportsMenu(){
  dialog('Exportar arquivo',hint('O arquivo pode ser lido por quem o receber. Vídeos próprios vão apenas no backup completo.')+
    option('layers','Todas as fichas','Sem histórico e preferências.',()=>exportFile('ficha'))+
    option('chart-no-axes-column','Fichas e registros','Inclui preferências para usar no PC.',()=>exportFile('registros'))+
    option('database','Backup completo','Para restaurar todos os dados em outro aparelho.',()=>exportFile('backup')))
}
const asDataURL=blob=>new Promise((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error)
  reader.readAsDataURL(blob)
})
async function exportFile(type,plans=s.plans){
  const ids=new Set(plans.flatMap(p=>p.items.map(i=>i.id)))
  const file={app:'ritmo',version:1,type}
  if(type==='backup'){
    file.data=M.clone(s);file.data.backup=Date.now();delete file.data.revision
    file.videos={}
    for(const e of s.custom.filter(e=>e.video))file.videos[e.id]=await asDataURL(await read(db,'videos',e.id))
  }else{
    file.data={plans,next:s.next,custom:s.custom.filter(e=>type==='registros'||ids.has(e.id)).map(e=>({...e,video:false})),history:[]}
    if(type==='registros')Object.assign(file.data,{history:s.history,prefs:s.prefs})
  }
  if(M.detailed(file.data))file.version=2
  M.validate(file)
  const url=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}))
  const a=document.createElement('a')
  a.download='ritmo-'+type+'-'+new Date().toISOString().slice(0,10)+'.json';a.href=url;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
  if(type==='backup'){s.backup=file.data.backup;await redraw()}
  close();toast('Exportação iniciada. Confira a pasta Downloads.')
}
function chooseFile(){const input=$('#import-file');input.value='';input.click()}
$('#import-file').onchange=e=>run(async()=>{
  const f=e.target.files[0];if(!f)return
  if(f.size>150e6)throw Error('Arquivo muito grande.')
  let file
  try{file=M.validate(JSON.parse(await f.text()))}catch{throw Error('O arquivo não é válido. Nenhum dado foi modificado.')}
  importPreview(file)
})
function importPreview(file){
  const r=file.data,isBackup=file.type==='backup'
  const collision=r.custom.some(e=>{const local=M.ex(s,e.id);return local&&(local.name!==e.name||local.group!==e.group||JSON.stringify(local.gear)!==JSON.stringify(e.gear))})
  if(collision&&!isBackup)throw Error('Há exercícios próprios diferentes com o mesmo ID. Confira o arquivo.')
  const newLogs=r.history.filter(t=>t.id!==s.active?.id&&!s.history.some(q=>q.id===t.id)).length
  const content=r.plans.map((p,n)=>{
    const local=s.plans.find(q=>q.id===p.id),same=local&&M.signature(local)===M.signature(p)
    const options=local?[['keep','Manter a local'],['use','Usar a recebida'],['both','Guardar ambas']]:[['use','Adicionar'],['keep','Ignorar']]
    return `<div class="strip"><b>${h(p.title)}</b> · ${same?'Igual':local?'Alterada':'Nova'}
      <details ${local&&!same?'open':''}><summary>Conferir exercícios e metas</summary>
      ${local?'Local · '+summarize(local):''}Recebida · ${summarize(p,r)}</details>
      ${isBackup||same?'':select('choice'+n,'Ao importar',options,local?'keep':'use')}</div>`
  }).join('')
  dialog(isBackup?'Restaurar backup':'Importar fichas',
    hint(isBackup?`Substitui TODOS os dados locais, inclusive o treino em andamento. O backup contém ${r.plans.length} fichas e ${r.history.length} sessões.`:
    `${newLogs} novos treinos no histórico. Sessões existentes e vídeos locais serão mantidos. Fichas novas entram no fim da sequência.`)+content+
    (file.type==='registros'?select('prefs','Preferências',[['keep','Manter locais'],['use','Usar recebidas']],'keep'):'')+
    (!isBackup&&r.plans.length?button('Substituir sequência inteira',()=>{
      const prefs=$('#prefs')?.value==='use'
      confirmAction('Usar toda a sequência recebida?', 'Substitui todas as fichas, a ordem e a próxima ficha pelas do arquivo. Ignora as escolhas individuais acima. Preserva o histórico e a sessão em andamento.', 'Substituir fichas', async()=>{
        s=M.merge(s,file,[],prefs)
        s.plans=r.plans
        s.next=r.plans.some(p=>p.id===r.next)?r.next:r.plans[0].id
        await saveState();go('Fichas')
      })
    },'link'):'')+
    actions(button('Cancelar',close),button(isBackup?'Restaurar':'Importar',async()=>{
      if(isBackup)return confirmAction('Substituir todos os dados?','Exporte um backup dos dados atuais se precisar guardá-los. A substituição é definitiva e desliga a sincronização deste aparelho.','Substituir tudo',()=>restore(file))
      s=M.merge(s,file,r.plans.map((_,i)=>$('#choice'+i)?.value||'keep'),$('#prefs')?.value==='use')
      await saveState();go('Fichas');toast('Importação concluída.')
    },'primary')),true)
}
async function restore(file){
  let total=0
  const blobs=[]
  for(const e of file.data.custom.filter(e=>e.video)){
    const [format,data,other]=file.videos[e.id].split(',')
    if(!/^data:video\/(mp4|webm);base64$/.test(format)||!data||other)throw Error('Formato de vídeo inválido.')
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    total+=bytes.length
    if(bytes.length>20e6||total>80e6)throw Error('Limite de vídeos excedido.')
    blobs.push([e.id,new Blob([bytes],{type:format.slice(5,-7)})])
  }
  s={...file.data,revision:s.revision}
  await saveState(blobs,true);go('Hoje');toast('Backup restaurado.')
}
// The app version and workout sync have independent lifecycles.
const sw=navigator.serviceWorker
let loadedController=sw?.controller,watched,postponed,checkingVersion,lastCheck=0
function updateTarget(){
  if(!loadedController)return null
  if(worker?.waiting?.state==='installed')return worker.waiting
  // Another tab may already have activated the update. Reload only on consent.
  if(sw.controller&&sw.controller!==loadedController)return sw.controller
  return null
}
function updateBanner(){
  return `<div id="appUpdate" hidden>
    <strong role="status">Nova versão disponível</strong>
    ${button('Atualizar',applyVersion,'primary','refresh-cw')}
    ${button('Depois',()=>{postponed=updateTarget();paintUpdate()},'plain')}
  </div>`
}
function paintUpdate(){
  const box=$('#appUpdate'),target=updateTarget()
  if(box)box.hidden=!target||target===postponed||['Treino','Editor','Preferências'].includes(page)
}
sw?.addEventListener('controllerchange',()=>{
  // Claiming a page for the first time is an installation, not an update.
  loadedController||=sw.controller
  paintUpdate()
})
function watchVersions(reg){
  if(watched===reg)return
  watched=reg
  const track=()=>{
    const installing=reg.installing
    if(!installing)return
    installing.addEventListener('statechange',()=>{
      if(installing.state==='redundant'&&reg.active&&!reg.waiting&&page==='Ajustes'){
        toast('O download não terminou. Tente procurar a atualização novamente.')
      }
      paintUpdate()
    })
  }
  reg.addEventListener('updatefound',track)
  track();paintUpdate()
  checkVersion()
}
async function checkVersion(manual=false){
  if(manual){
    postponed=null
    paintUpdate()
    if(updateTarget()){$('#appUpdate').scrollIntoView({block:'nearest'});return}
  }
  if(!navigator.onLine||!worker){
    if(manual)toast(!navigator.onLine?'Conecte-se à internet para procurar uma atualização.':'Aguarde o preparo offline e tente novamente.')
    return
  }
  if(document.hidden&&!manual)return
  if(manual)toast('Procurando atualização…')
  try{
    if(!worker.installing&&!checkingVersion){
      lastCheck=Date.now()
      checkingVersion=worker.update().finally(()=>{checkingVersion=null})
    }
    await checkingVersion
    paintUpdate()
    if(manual&&!updateTarget())toast(worker.installing?'Baixando e verificando os arquivos…':'Você já está na versão mais recente.')
  }catch{
    if(manual)toast('Não foi possível verificar a versão. Confira a conexão.')
  }
}
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden){paintUpdate();if(Date.now()-lastCheck>5000)checkVersion()}
})
setInterval(()=>{if(!document.hidden&&Date.now()-lastCheck>=120000)checkVersion()},15000)

async function applyVersion(){
  const target=updateTarget()
  if(!target){paintUpdate();return}
  if(syncing)return toast('Aguarde a sincronização terminar e toque em Atualizar de novo.')
  if(target===sw.controller){location.reload();return}
  toast('Aplicando atualização…')
  await new Promise((resolve,reject)=>{
    const finish=error=>{
      clearTimeout(timeout)
      sw.removeEventListener('controllerchange',changed)
      if(error)reject(error)
      else resolve()
    }
    const changed=()=>{if(sw.controller===target)finish()}
    const timeout=setTimeout(()=>finish(Error('A versão ainda não foi ativada. Tente novamente.')),15000)
    sw.addEventListener('controllerchange',changed)
    try{target.postMessage('apply-update');changed()}catch(e){finish(e)}
  })
  location.reload()
}
function offlineInfo(){
  dialog('Instalação e uso offline',`<h3 class="status">${status()}</h3>`+
    hint('Na primeira abertura, mantenha a conexão até a confirmação do download dos vídeos do catálogo. No Chrome para Android, abra o menu ⋮ e escolha Adicionar à tela inicial ou Instalar app.')+
    hint('Quando o download de uma nova versão terminar, escolha Atualizar ou Depois. Em Ajustes, Procurar atualização mostra o aviso novamente. O histórico é separado por endereço e navegador.')+
    actions(button('Verificar arquivos',()=>{close();setupOffline(true)},'btn','refresh-cw'),
    installEvent?button('Instalar',async()=>{await installEvent.prompt();installEvent=null;close()},'primary','download'):''))
}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e})
function offlineStatus(text,ok=false){
  offline=text;ready=ok
  document.querySelectorAll('.status').forEach(b=>{b.innerHTML=status()})
}
async function setupOffline(update=false){
  offlineStatus('Preparando offline')
  try{
    worker=await navigator.serviceWorker.register('./sw.js',{type:'module',updateViaCache:'none'})
    watchVersions(worker)
    if(update)checkVersion()
    if(!worker.active){
      const installing=worker.installing||worker.waiting
      if(!installing)throw Error()
      await new Promise((resolve,reject)=>{
        const check=()=>{if(installing.state==='activated')resolve();if(installing.state==='redundant')reject()}
        installing.addEventListener('statechange',check);check()
      })
    }
    const ch=new MessageChannel()
    ch.port1.onmessage=e=>{ch.port1.close();offlineStatus(e.data?'Pronto para usar offline':'Download incompleto',e.data)}
    worker.active.postMessage('check',[ch.port2])
    navigator.storage?.persist?.().catch(()=>{})
  }catch{offlineStatus('Verificar download')}
}
window.addEventListener('online',()=>{
  if(!ready)setupOffline(true)
  else checkVersion()
})

const aiFallback=msg=>dialog('OpenRouter',hint(msg)+actions(button('Usar sugestão local',()=>go('Preferências'),'primary')))
async function request(path,data){
  const res=await fetch('./api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(65000)})
  const result=await res.json()
  if(!res.ok)throw Error(result.error)
  return result
}
async function aiDialog(){
  if(location.hostname!=='localhost')return aiFallback('No PC, abra Iniciar.cmd e use o endereço localhost. Neste endereço, as sugestões locais funcionam sem chave.')
  dialog('OpenRouter',hint('Verificando a configuração local…'))
  try{
    const token=$('#dialog-title')
    const result=await request('models',{})
    if(!token.isConnected)return
    if(!result.configured){
      dialog('Conectar OpenRouter',hint('A chave será guardada no perfil local do Windows, fora do projeto e do backup. Use uma chave com limite de gastos.')+
      '<label>Chave da API<input type="password" id="secret" autocomplete="off"></label>'+
      actions(button('Salvar no PC',async()=>{await request('key',{key:val('secret').trim()});await aiDialog()},'primary')))
      return
    }
    const models=result.models
    dialog('Sugestão com IA',hint(received()+' O modelo pode cobrar por uso.')+
      (models.length?select('model','Modelo',models,models[0])+select('mode','Pedido',[['new','Montar nova sequência'],['adjust','Ajustar sequência atual']],'new'):hint('Nenhum modelo compatível no momento.'))+
      actions(button('Preferências',()=>go('Preferências')),models.length?button('Revisar envio',()=>aiReview(val('model'),val('mode')==='adjust'),'primary'):'')+
      (result.env?hint('Chave configurada por variável de ambiente.'):button('Remover chave do PC',()=>confirmAction('Remover chave?','Você poderá configurar outra chave depois.','Remover',async()=>{await request('key',{key:null});toast('Chave removida.')}),'link danger')))
  }catch(e){aiFallback(e.message+' Confira se o serviço local está aberto.')}
}
function aiReview(model,adjust){
  const summary=M.aiSummary(s,adjust)
  if(!summary.permitidos.length)return aiFallback('Não há exercícios compatíveis.')
  dialog('Revisar envio',hint('Modelo '+model+'. O OpenRouter e o provedor receberão preferências e até 10 treinos recentes. Nomes pessoais, títulos, exercícios próprios e vídeos ficam no aparelho.')+
    `<p>${summary.objetivo} · ${summary.nivel} · ${summary.dias} dias · ${summary.minutos} min</p>
    <details><summary>Ver todos os dados enviados</summary><pre>${h(JSON.stringify(summary,null,2))}</pre></details>`+
    actions(button('Cancelar',close),button('Enviar e gerar',async()=>{
      dialog('Gerando sugestão',hint('Aguarde até um minuto. Sua sequência continua intacta.'))
      const token=$('#dialog-title')
      try{
        const result=await request('generate',{model,summary})
        if(token.isConnected)await draft(M.aiPlans(result,summary),'replace','Sugestão da IA. Confira cada exercício e as metas antes de ativar.')
      }catch(e){aiFallback(e.message+' Nenhuma ficha foi alterada.')}
    },'primary','sparkles')))
}

// Sync state lives in a separate IndexedDB record, never in personal backups.
let syncConfig,review,decision,syncError='',syncDue=0,syncing=false,failures=0,dirty=false
const POLL=120000
function syncBadge(){
  const label=!syncConfig?'Conectar':!navigator.onLine?'Sem conexão':syncing?'Sincronizando':review?'Revisar versões':syncError?'Verificar acesso':dirty?'Pendente':'Sincronizado'
  return icon(!navigator.onLine?'cloud-off':review||syncError?'triangle-alert':syncing?'refresh-cw':'cloud')+label
}
function paintSync(){
  document.querySelectorAll('.syncBadge').forEach(el=>{
    el.innerHTML=syncBadge()
    el.classList.toggle('warn',!!(review||syncError))
  })
}
function resetSync(config){
  syncConfig=config
  syncError='';review=decision=null;failures=0;syncDue=0
  dirty=!!config;paintSync()
}
function queueSync(delay=0){
  syncDue=Date.now()+delay
  if(delay)dirty=true
  paintSync()
}
function canSync(){
  return navigator.onLine&&!document.hidden&&!busy&&!modal.open&&!['Treino','Editor','Preferências'].includes(page)&&!document.activeElement?.matches('input,select,textarea')
}
function watchSync(){
  window.addEventListener('online',()=>queueSync())
  window.addEventListener('offline',paintSync)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)queueSync()})
  const check=()=>{
    if(syncConfig&&!syncing&&Date.now()>=syncDue&&canSync())synchronize()
  }
  setInterval(check,1000)
  check()
}
async function synchronize(){
  syncing=true;paintSync()
  const cfg=syncConfig,revision=s.revision
  const current=()=>canSync()&&cfg===syncConfig&&revision===s.revision
  const fresh=async()=>{
    const stored=await read(db,'data','state')
    if(stored.revision!==revision&&current())throw Error('Dados alterados em outra aba. Reabra o aplicativo.')
    return current()&&stored.revision===revision
  }
  try{
    if(!await fresh())return
    const result=await Sync.exchange(cfg,M.clone(Sync.snapshot(s)),fresh,decision)
    if(!await fresh())return
    if(result.review){
      if(!review)toast('Duas versões diferentes. Toque em Revisar versões.')
      review=result.review
    }else{
      const {config,changed}=result
      if(changed||cfg.sha!==config.sha){
        const updated=changed?Sync.applySnapshot(s,config.base):s
        busy=true
        try{
          await save(db,updated,[],false,config)
          s=updated
          if(changed){render();toast('Atualizações recebidas.')}
        }finally{busy=false}
      }
      syncConfig=config;review=null;dirty=false
    }
    decision=null;syncError='';failures=0;syncDue=Date.now()+POLL
  }catch(e){
    if(cfg===syncConfig){
      syncError=e.message
      syncDue=Date.now()+(e instanceof Sync.Retry&&failures<3?4000:Math.min(600000,30000*2**failures))
      failures++
    }
  }finally{syncing=false;paintSync()}
}
const tokenLink='https://github.com/settings/personal-access-tokens/new?name=Ritmo&target_name=gianzortea&contents=write&expires_in=90'
function passwordField(id,label,autocomplete='new-password'){
  return `<label for="${id}">${label}</label><div class="passwordField">
    <input type="password" id="${id}" autocomplete="${autocomplete}" autocapitalize="none" spellcheck="false" maxlength="200">
    <button type="button" class="square eyeToggle" aria-label="Mostrar senha" title="Mostrar senha" aria-controls="${id}" aria-pressed="false">${icon('eye')}</button>
    </div>`
}
function revealPassword(btn,show){
  const input=btn.previousElementSibling
  const {selectionStart,selectionEnd}=input
  input.type=show?'text':'password'
  input.setSelectionRange(selectionStart,selectionEnd)
  btn.title=show?'Ocultar senha':'Mostrar senha'
  btn.setAttribute('aria-label',btn.title)
  btn.setAttribute('aria-pressed',String(show))
  btn.innerHTML=show?icon('eye').replace('</svg>','<path d="M3 3L21 21"/></svg>'):icon('eye')
}
function hidePasswords(){
  modal.querySelectorAll('.eyeToggle[aria-pressed=true]').forEach(btn=>revealPassword(btn,false))
}
modal.addEventListener('pointerdown',e=>{
  if(e.target.closest('.eyeToggle'))e.preventDefault()
})
modal.addEventListener('click',e=>{
  const btn=e.target.closest('.eyeToggle')
  if(btn)revealPassword(btn,btn.getAttribute('aria-pressed')==='false')
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)hidePasswords()})
window.addEventListener('pagehide',hidePasswords)
function syncPanel(){
  if(!syncConfig)return dialog('Conectar aparelhos',
    option('smartphone','Ler QR do PC','No celular, leia o convite e digite a senha.',startScan)+
    option('lock-keyhole','Configurar no PC','Conecte o GitHub e defina a senha do Ritmo.',syncSetup)+
    hint('A primeira conexão precisa de internet. Depois, o treino funciona offline.'))
  const last=syncConfig.at?new Date(syncConfig.at).toLocaleString('pt-BR'):'Nenhuma sincronização concluída'
  const retry=()=>{close();queueSync();if(['Treino','Editor','Preferências'].includes(page))go('Hoje')}
  dialog('Sincronização online',`<h3 class="syncBadge">${syncBadge()}</h3>`+
    hint('Última verificação · '+last)+
    (syncError?`<div class="notice">${h(syncError)}</div>`:'')+
    hint('O Ritmo verifica ao abrir, ao voltar à tela, ao reconectar e a cada 2 minutos em uso. Pausa na tela de treino, no editor, nas preferências e nas janelas abertas. A sessão é enviada ao finalizar.')+
    actions(button('Verificar agora',retry,'btn','refresh-cw'),review?button('Comparar versões',syncReview,'primary'):'')+
    (syncConfig.paired?option('smartphone','Ler novo QR do PC','Para renovar o acesso deste aparelho.',startScan):
      option('smartphone','Conectar celular','Mostrar um QR privado para entrar com a mesma senha.',pairConsent)+
      (syncConfig.base?option('lock-keyhole','Alterar senha','Corrigir a senha sem desconectar os aparelhos.',passwordChange):'')+
      option('lock-keyhole',syncConfig.base?'Atualizar token':'Corrigir acesso','Se o token vencer, renove no PC e gere outro QR.',syncSetup))+
    button('Desconectar este aparelho',()=>confirmAction('Desconectar?', 'O acesso salvo neste navegador será removido. Fichas e histórico continuam aqui e no GitHub. Uma transferência já enviada pode terminar.', 'Desconectar',async()=>{
      await save(db,s,[],false,null);resetSync(null);render()
    }),'link danger'))
}
function syncSetup(){
  const renew=!!syncConfig?.base
  dialog(renew?'Atualizar token':'Configurar no PC',
    hint('Use apenas aparelhos de confiança. O navegador guarda o acesso para sincronizar sem pedir a senha de novo.')+
    `<h3>1. Acesso ao GitHub</h3><p><a href="${tokenLink}" target="_blank" rel="noreferrer">Criar token no GitHub ↗</a></p>
    <p class="hint">Na conta gianzortea, marque <b>Only select repositories</b> e apenas <b>app-treino-dados</b>. Em <b>Contents</b>, escolha <b>Read and write</b>. Gere o token exclusivo do Ritmo e cole aqui.</p>
    <label>Token do Ritmo<input id="syncToken" type="password" autocomplete="off" placeholder="github_pat_…"></label>`+
    (renew?'':`<h3>2. Senha da sincronização</h3>
    <p class="hint">Crie uma senha exclusiva, de preferência com várias palavras aleatórias. Se já usa a sincronização, mantenha a senha atual. Guarde-a em lugar seguro. Não há recuperação pelo GitHub.</p>
    ${passwordField('syncPass','Senha · mínimo de '+Sync.minPasswordLength+' caracteres')}
    ${passwordField('syncAgain','Confirmar senha')}`)+
    hint(sharedInfo)+hint('Depois, toque em Sincronizado → Conectar celular para gerar o convite.')+
    actions(button('Cancelar',close),button(renew?'Salvar token':'Conectar e sincronizar',async()=>{
      const token=Sync.credential(val('syncToken').trim())
      if(!renew&&val('syncPass')!==val('syncAgain'))return toast('As senhas estão diferentes.')
      hidePasswords()
      const key=renew?syncConfig.key:await Sync.derive(val('syncPass'))
      const config={...(renew?syncConfig:{}),key,access:await Sync.lockToken(token,key)}
      await save(db,s,[],false,config);resetSync(config);go('Hoje')
      toast(navigator.onLine?'Conferindo a conexão…':'O Ritmo vai conectar quando a internet voltar.')
    },'primary','cloud')))
}
function passwordChange(){
  dialog('Alterar senha',
    hint('Este PC já tem acesso. Você pode corrigir a senha sem digitar a antiga. Os aparelhos conectados mantêm o acesso e as fichas.')+
    passwordField('newPass','Nova senha · mínimo de '+Sync.minPasswordLength+' caracteres')+
    passwordField('newAgain','Confirmar nova senha')+
    hint('Guarde a nova senha. Para conectar outro aparelho, gere um novo QR. A troca não revoga o token do GitHub.')+
    '<p role="status" id="changeMessage"></p>'+
    actions(button('Cancelar',close),button('Salvar nova senha',async()=>{
      const message=$('#changeMessage'),password=val('newPass')
      if(password!==val('newAgain')){message.textContent='As senhas estão diferentes.';return}
      if(!navigator.onLine||syncing){message.textContent='Aguarde a conexão e tente novamente.';return}
      hidePasswords()
      message.textContent='Salvando a nova senha…'
      const cfg=syncConfig,revision=s.revision
      try{
        const config=await Sync.changePassword(cfg,password,async()=>{
          const stored=await read(db,'data','state')
          return message.isConnected&&syncConfig===cfg&&stored.revision===revision
        })
        await save(db,s,[],false,config)
        resetSync(config)
        dialog('Senha alterada',hint('Os aparelhos conectados continuam com acesso. Se algum mostrar aviso de versão, feche e reabra o Ritmo com internet.')+
          actions(button('Concluir',close,'primary','check')))
      }catch(e){
        const msg=e instanceof Sync.Retry?'A sincronização mudou. Feche esta janela, verifique a sincronização e tente novamente.':e.message
        if(message.isConnected)message.textContent=msg
        else toast(msg)
        queueSync()
      }
    },'primary')))
}
const sharedInfo='Fichas, sequência, preferências, exercícios próprios e treinos finalizados são sincronizados com criptografia. O GitHub preserva versões anteriores. Vídeos próprios, perfis, rascunhos e treinos em andamento ficam locais.'
let scanController,inviteTimer
function endPairing(){
  scanController?.abort()
  scanController=null
  clearTimeout(inviteTimer)
  inviteTimer=null
  const canvas=$('#pairCode')
  if(canvas)canvas.width=canvas.height=0
}
const hidePairing=()=>{
  if(scanController||$('#pairCode'))close()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hidePairing()})
window.addEventListener('pagehide',hidePairing)

function pairConsent(askPassword=false){
  if(!syncConfig?.base||syncError||review){
    return toast('Conclua a sincronização no PC antes de gerar o QR.')
  }
  dialog('Conectar celular',
    hint('O celular receberá o mesmo token do PC, protegido pela senha de sincronização. Quem tiver o QR e a senha poderá obter todas as permissões desse token.')+
    '<p><a href="https://github.com/settings/personal-access-tokens" target="_blank" rel="noreferrer">Conferir permissões no GitHub ↗</a></p>'+
    '<label class="pairConsent"><input type="checkbox" id="limited">Conferi que o token só acessa app-treino-dados, com Contents em leitura e escrita. Confio neste celular.</label>'+
    hint('Mostre o QR pessoalmente. Para bloquear o acesso de um celular perdido, revogue o token no GitHub. Isso desconecta os dois aparelhos.')+
    (askPassword===true?hint('A senha foi alterada. Confirme a nova senha para emitir o convite.')+passwordField('invitePassword','Senha atual','off'):'')+
    actions(button('Cancelar',close),button('Mostrar QR privado',async()=>{
      if(!$('#limited').checked)return toast('Confira as permissões do token antes de continuar.')
      const password=$('#invitePassword')?.value
      dialog('Conectar celular',hint('Verificando o repositório privado…'))
      const marker=$('#dialog-title')
      try{
        const text=await Sync.invite(syncConfig,password)
        if(!marker.isConnected)return
        if(document.hidden){close();return}
        dialog('Leia com o Ritmo no celular',
          '<p>Abra <b>Conectar → Ler QR do PC</b> e digite a senha de sincronização.</p>'+
          '<canvas id="pairCode" aria-label="Convite privado em QR code"></canvas>'+
          hint('O Ritmo aceita este QR por 10 minutos. Não fotografe nem compartilhe. Feche esta janela assim que terminar.')+
          actions(button('Ocultar QR',close,'primary')))
        QR.draw($('#pairCode'),text)
        inviteTimer=setTimeout(()=>{close();toast('Gere outro QR para conectar.')},Sync.inviteTTL)
      }catch(e){
        if(marker.isConnected&&e instanceof Sync.PasswordNeeded)return pairConsent(true)
        if(marker.isConnected||$('#pairCode')){close();toast(e.message)}
      }
    },'primary','smartphone')))
}
function scanError(msg){
  dialog('Ler QR do PC',hint(msg)+actions(button('Voltar',syncPanel),button('Tentar novamente',startScan,'primary')))
}
function startScan(){
  if(!navigator.onLine)return toast('Conecte o celular à internet para entrar pela primeira vez.')
  dialog('Ler QR do PC',
    hint('No PC, abra Sincronizado → Conectar celular. Permita a câmera e enquadre o QR inteiro. A imagem é lida só neste aparelho.')+
    '<video id="pairCamera" playsinline muted></video>'+actions(button('Cancelar',close)))
  scanController=new AbortController()
  const {signal}=scanController
  QR.scan($('#pairCamera'),signal,text=>{
    if(signal.aborted)return
    try{Sync.checkInvite(text);pairPassword(text)}
    catch(e){scanError(e.message)}
  }).catch(()=>{
    if(!signal.aborted)scanError('Não foi possível usar a câmera. No Chrome, permita a câmera para o Ritmo, feche outros apps que a estejam usando e tente de novo.')
  })
}
function pairPassword(text){
  dialog('Entrar com a senha',
    hint('Digite a senha do Ritmo definida no PC. O celular guardará o acesso para sincronizar automaticamente.')+
    passwordField('pairPassword','Senha da sincronização','off')+
    hint(sharedInfo)+'<p role="status" id="pairMessage"></p>'+
    actions(button('Ler outro QR',startScan),button('Entrar e sincronizar',async()=>{
      const input=$('#pairPassword'),message=$('#pairMessage')
      message.textContent='Verificando o acesso…'
      hidePasswords()
      const password=input.value;input.value=''
      try{
        const access=await Sync.join(text,password)
        if(!input.isConnected)return
        const config={...syncConfig,...access}
        await save(db,s,[],false,config)
        resetSync(config);go('Hoje');toast('Celular conectado. Buscando atualizações…')
      }catch(e){
        if(input.isConnected){message.textContent=e.message;input.focus()}
      }
    },'primary','cloud')))
}
function syncReview(){
  const r=review
  const describe=(key,v,side)=>{
    const label=id=>side.plans.find(p=>p.id===id)?.title||'Sem ficha'
    const exercise=id=>M.ex(side,id)?.name||id
    if(!v)return hint('Excluída')
    if(key.startsWith('plans/'))return summarize(v,side)
    if(key==='next')return hint(label(v))
    if(key==='order')return hint(v.map(label).join(' → '))
    if(key==='prefs')return hint([v.goal,v.level,v.days+' dias',v.minutes+' min',
      ...v.gear,...v.priority,'Favoritos '+v.likes.map(exercise).join(', '),'Evitar '+v.avoid.map(exercise).join(', ')].join(' · '))
    if(key.startsWith('custom/'))return hint([v.name,v.group,gear(v),v.tip].join(' · '))
    return hint(v.title+' · '+date(v.end))+v.items.map(i=>hint(exercise(i.id)+' · '+(i.done?'Feito':'Pendente')+' · '+target(i)+' · '+i.logs.map(l=>logtext(l,i)).join(', '))).join('')
  }
  dialog('Comparar versões',hint('Escolha o que manter nos dois aparelhos. Nenhuma das versões será substituída até a confirmação. Se quiser guardar uma cópia, exporte um backup antes.')+
    r.conflicts.map((c,n)=>`<section class="strip"><h3>${h(c.title)}</h3>
      <b>Neste aparelho</b>${describe(c.key,c.l,r.local)}<br>
      <b>Online</b>${describe(c.key,c.r,r.remote)}
      ${select('resolve'+n,'Manter',[['','Escolha uma versão'],['local','Deste aparelho'],['remote','Online']],'')}</section>`).join('')+
    actions(button('Voltar',close),button('Aplicar escolhas',()=>{
      const choices={...r.choices}
      for(const [n,c] of r.conflicts.entries()){
        if(!val('resolve'+n))return toast('Escolha uma versão em cada item.')
        choices[c.key]=val('resolve'+n)
      }
      decision={...r,choices};review=null;dirty=true;go('Hoje');queueSync()
      toast('Conferindo as versões escolhidas…')
    },'primary')),true)
}

try{
  db=await database('personal',['data','videos'])
  s=await read(db,'data','state')
  if(!s){s=M.initial();await save(db,s)}
  resetSync(await read(db,'data','sync'))
  render();setupOffline();watchSync()
  navigator.serviceWorker?.addEventListener('message',event=>{if(event.data==='abrir-hoje')go('Hoje')})
  if((s.history.length||s.custom.length||s.plans.some(p=>!p.example))&&Date.now()-s.backup>7*86400000)toast('Lembrete: exporte um backup em Ajustes.')
}catch(e){root.textContent='Não foi possível abrir os dados locais. Verifique o armazenamento do navegador e reabra o app. '+e.message}
