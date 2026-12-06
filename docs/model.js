import {catalog} from './catalog.js'
export const uid=()=>crypto.randomUUID()
export const clone=structuredClone.bind(globalThis)
export const equipment=[...new Set(catalog.flatMap(e=>e.gear))].sort()
export const groups=[...new Set(catalog.map(e=>e.group))].sort()
export const goals=['Condicionamento','Ganho muscular','Força']
export const levels=['Iniciante','Intermediário','Avançado']
export const defaults=()=>({goal:goals[1],level:levels[1],days:3,minutes:45,gear:[...equipment],priority:[],likes:[],avoid:[]})
export function item(id,sets=3,min=10,max=12,rest=75,unit='reps'){
  return {id,sets,min,max,rest,unit}
}
export const plan=(title='Minha ficha',items=[])=>({id:uid(),title,items})
export function initial(){
  const templates=[
    ['Pernas e glúteos','barbell-back-squat leg-press barbell-hip-thrust stiff-leg-deadlift seated-leg-curl seated-calf-raise'],
    ['Costas e bíceps','lat-pull-down seated-cable-row straight-arm-lat-pull-down standing-barbell-curl incline-dumbbell-curl'],
    ['Peito e ombros','dumbbell-bench-press incline-bench-press dumbbell-lateral-raise bent-over-low-pulley-rear-delt-fly ez-bar-skullcrusher']]
  const plans=templates.map(([title,list],i)=>({id:'demo-'+i,title,example:true,items:list.split(' ').map((id,k)=>item(id,k?3:4,k?10:8,k?12:10,k?75:90))}))
  return {plans,next:plans[0].id,history:[],active:null,draft:null,custom:[],prefs:defaults(),role:'aluna',names:['Meu perfil','Admin'],backup:0,received:0}
}
export const library=s=>[...catalog,...s.custom]
export const ex=(s,id)=>catalog.find(e=>e.id===id)||s.custom.find(e=>e.id===id)
export const completed=t=>t.items.filter(i=>i.done).length
export const estimate=p=>Math.max(5,5*Math.round(p.items.reduce((m,i)=>m+1.8+(i.sets*(i.unit==='s'?i.max:4*i.max)+(i.sets-1)*i.rest+(i.pyramid?4*i.pyramid.reps*i.pyramid.kg.length:0))/60,0)/5))
export function start(s,p,extra){
  if(s.active)throw Error('Já existe um treino em andamento.')
  s.active={id:uid(),source:p.id,extra,title:p.title,start:Date.now(),timer:0,items:p.items.map((i,slot)=>({...targets(i),slot,original:i.id,done:false,logs:[]}))}
}
export function finish(s){
  const a=s.active
  s.history.unshift({...a,end:Math.max(a.start,Date.now()),timer:0})
  const k=s.plans.findIndex(p=>p.id===a.source)
  if(!a.extra&&k>=0)s.next=s.plans[(k+1)%s.plans.length].id
  s.active=null
}
const basic=i=>item(i.id,i.sets,i.min,i.max,i.rest,i.unit)
export const targets=i=>({
  ...basic(i),
  ...(i.weight?{weight:{min:i.weight.min,max:i.weight.max,side:i.weight.side}}:{}),
  ...(i.pyramid?{pyramid:{reps:i.pyramid.reps,kg:[...i.pyramid.kg]}}:{}),
  ...(i.ref?{ref:i.ref}:{})
})
export const detailed=s=>[...s.plans,...s.history,...(s.draft?.plans||[]),...(s.active?[s.active]:[])].some(p=>p.items.some(i=>i.weight||i.pyramid||i.ref))
export const allowed=(p,e)=>!p.avoid.includes(e.id)&&e.gear.every(g=>p.gear.includes(g))
export function score(s,e){
  const p=s.prefs
  let n=(e.video?8:0)+(p.likes.includes(e.id)?16:0)+(p.priority.includes(e.group)?10:0)
  for(const [index,t] of s.history.slice(0,12).entries()){
    for(const i of t.items){
      const w=1/(index+1)
      if(i.id===e.id && (i.done||i.logs.length)) n+=w*(i.done?3:1)+(i.logs.length?w:0)
      if(i.original===e.id&&i.original!==i.id)n-=3*w
    }
  }
  return n
}
const lower=['Quadríceps','Glúteos','Posteriores','Panturrilhas','Adutores']
const upper=['Costas','Peito','Ombros','Bíceps','Tríceps','Abdômen']
export function suggest(s){
  const p=s.prefs, pool=library(s).filter(e=>allowed(p,e)&&(!e.advanced||p.level!=='Iniciante')&&(!e.accessory||p.likes.includes(e.id)||p.priority.includes(e.group)))
  const used=new Map(), plans=[], gaps=new Set()
  const strength=p.goal==='Força', endurance=p.goal==='Condicionamento'
  const sets=p.level==='Iniciante'?2:p.level==='Avançado'?4:3
  const priority=[...new Set([...p.priority,...pool.filter(e=>p.likes.includes(e.id)).map(e=>e.group)])]
  for(let d=0;d<p.days;d++){
    const whole=p.days<3||p.days%2&&d===p.days-1
    const base=whole?['Quadríceps','Costas','Peito','Posteriores','Glúteos','Ombros','Abdômen']:d%2?upper:lower
    const order=[...new Set([...priority.filter(g=>whole||((d%2===0)===lower.includes(g))),...base])]
    const a=plan(whole?'Corpo inteiro':d%2?'Superiores':'Inferiores')
    const rank=e=>score(s,e)-(used.get(e.id)||0)*8
    for(const g of [...order,...order]){
      const candidates=pool.filter(e=>e.group===g&&!a.items.some(x=>x.id===e.id))
      const x=candidates.sort((a,b)=>rank(b)-rank(a))[0]
      if(!x){if(!pool.some(e=>e.group===g))gaps.add(g);continue}
      const i=x.timed?item(x.id,sets,20,30,60,'s'):item(x.id,sets,strength?6:endurance?12:8,strength?8:endurance?15:12,strength?120:endurance?45:75)
      if(estimate({items:[...a.items,i]})>p.minutes||a.items.length>=8)break
      a.items.push(i); used.set(i.id,(used.get(i.id)||0)+1)
    }
    if(a.items.length)plans.push(a)
  }
  return {plans,gaps:[...gaps]}
}
export function aiSummary(s,adjust){
  // Custom names, personal names, titles, dates and video never leave the device.
  const p=s.prefs
  const pool=catalog.filter(e=>allowed(p,e)&&(!e.advanced||p.level!=='Iniciante')&&(!e.accessory||p.likes.includes(e.id)||p.priority.includes(e.group)))
  const ids=new Set(pool.map(e=>e.id))
  return {
    modo:adjust?'ajustar':'novo',objetivo:p.goal,nivel:p.level,dias:p.days,minutos:p.minutes,prioridades:p.priority,
    permitidos:pool.map(e=>({id:e.id,grupo:e.group,favorito:p.likes.includes(e.id),video:!!e.video})),
    fichas:adjust?s.plans.map(t=>t.items.filter(i=>ids.has(i.id)).map(basic)):[],
    recentes:s.history.slice(0,10).map(t=>t.items.filter(i=>ids.has(i.id)).map(i=>({
      id:i.id,feito:i.done,trocou:i.id!==i.original,series:i.logs.map(l=>({kg:l.kg,valor:l.value,unidade:i.unit}))})))
  }
}
export function aiPlans(result,summary){
  const ids=new Set(summary.permitidos.map(e=>e.id))
  if(!Array.isArray(result?.plans)||result.plans.length!==summary.dias)throw Error('Quantidade de fichas inválida.')
  return result.plans.map(p=>{
    if(!Array.isArray(p.items)||!p.items.length||p.items.length>10||new Set(p.items.map(i=>i.id)).size!==p.items.length)throw Error('Ficha inválida.')
    for(const i of p.items){
      if(!validItem(i,ids)||i.sets>5||i.min<4||i.max>(i.unit==='s'?120:25)||i.rest<15||i.rest>180)throw Error('Exercício ou meta incompatível.')
    }
    const t=plan([...new Set(p.items.map(i=>catalog.find(e=>e.id===i.id).group))].slice(0,2).join(' e '),p.items.map(basic))
    if(estimate(t)>summary.minutos+5)throw Error('A sugestão ultrapassa o tempo disponível.')
    return t
  })
}

const num=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
const str=(v,max=80)=>typeof v==='string'&&v.trim().length>0&&v.length<=max
const key=v=>str(v)&&/^[a-z0-9-]+$/.test(v)
const date=v=>num(v,0,8640000000000000)
const unique=a=>new Set(a.map(e=>e.id)).size===a.length
export function validItem(i,ids){
  const kg=x=>Number.isFinite(x)&&x>=0&&x<=500&&Number.isInteger(x*4)
  const {weight:w,pyramid:p,ref}=i
  if(w!==undefined&&(!w||!kg(w.min)||!kg(w.max)||w.max<w.min||typeof w.side!=='boolean'))return false
  if(p!==undefined&&(!p||i.unit!=='reps'||!num(p.reps,1,100)||!Array.isArray(p.kg)||p.kg.length<2||p.kg.length>15||!p.kg.every(kg)))return false
  if(ref!==undefined&&(typeof ref!=='string'||!/^https:\/\/www\.instagram\.com\/(p|reel)\/[\w-]{1,32}\/$/.test(ref)))return false
  return ids.has(i.id)&&num(i.sets,1,12)&&['reps','s'].includes(i.unit)&&num(i.min,1,600)&&num(i.max,i.min,600)&&num(i.rest,0,600)
}
export function validate(file){
  const check=(ok)=>{if(!ok)throw Error('Arquivo inválido ou versão incompatível.')}
  function plain(value,depth=0){
    if(!value||typeof value!=='object')return
    check(depth<12)
    for(const [k,v] of Object.entries(value)){
      check(!['__proto__','prototype','constructor','toString','valueOf'].includes(k))
      plain(v,depth+1)
    }
  }
  plain(file)
  check(file?.app==='ritmo'&&[1,2].includes(file.version)&&['ficha','registros','backup'].includes(file.type))
  const s=file.data
  check(Array.isArray(s.custom)&&unique(s.custom))
  for(const e of s.custom)check(key(e.id)&&e.id.startsWith('custom-')&&str(e.name)&&groups.includes(e.group)&&Array.isArray(e.gear)&&e.gear.every(g=>equipment.includes(g))&&typeof e.tip==='string'&&e.tip.length<=500&&typeof e.video==='boolean')
  const ids=new Set(library(s).map(e=>e.id))
  const list=(items,empty=false)=>Array.isArray(items)&&(items.length||empty)&&items.every(i=>validItem(i,ids))
  const plans=(ps,empty=false)=>Array.isArray(ps)&&unique(ps)&&ps.every(p=>key(p.id)&&str(p.title)&&list(p.items,empty))
  check(plans(s.plans))
  const session=t=>key(t.id)&&key(t.source)&&typeof t.extra==='boolean'&&date(t.start)&&date(t.timer)&&str(t.title)&&list(t.items)&&t.items.every(i=>
    (i.slot===undefined||num(i.slot,0,100000))&&ids.has(i.original)&&typeof i.done==='boolean'&&Array.isArray(i.logs)&&i.logs.every(l=>num(l.value,1,600)&&(l.kg===null||Number.isFinite(l.kg)&&l.kg>=0&&l.kg<=1000)))
  check(Array.isArray(s.history)&&unique(s.history)&&s.history.every(t=>session(t)&&date(t.end)&&t.end>=t.start))
  check(file.type!=='ficha'||!s.history.length)
  if(file.type!=='ficha'){
    const p=s.prefs
    const subset=(a,b)=>Array.isArray(a)&&a.every(k=>b.includes(k))
    check(goals.includes(p.goal)&&levels.includes(p.level)&&num(p.days,1,6)&&num(p.minutes,15,120)&&subset(p.gear,equipment)&&subset(p.priority,groups)&&subset(p.likes,[...ids])&&subset(p.avoid,[...ids]))
  }
  if(file.type==='backup'){
    check(['aluna','admin'].includes(s.role)&&Array.isArray(s.names)&&s.names.length===2&&s.names.every(n=>str(n))&&date(s.backup)&&date(s.received))
    check(!s.plans.length||s.plans.some(p=>p.id===s.next))
    check(!s.active||session(s.active)&&!s.history.some(t=>t.id===s.active.id))
    const d=s.draft
    check(!d||plans(d.plans,true)&&num(d.index,0,d.plans.length-1)&&['edit','append','replace'].includes(d.mode)&&typeof d.note==='string')
    check(s.custom.every(e=>!e.video||typeof file.videos?.[e.id]==='string'))
  }
  return file
}
export const signature=p=>JSON.stringify([p.title,p.items.map(targets)])
export function merge(state,file,choices,usePrefs){
  const s=clone(state),r=file.data
  for(const e of r.custom)if(!ex(s,e.id))s.custom.push({...e,video:false})
  for(const [k,p] of r.plans.entries()){
    const i=s.plans.findIndex(x=>x.id===p.id)
    if(choices[k]==='keep')continue
    if(i<0)s.plans.push(p)
    else if(choices[k]==='both'){
      if(!s.plans.some(x=>signature(x)===signature(p)))s.plans.push({...p,id:uid()})
    }else s.plans[i]=p
  }
  for(const t of r.history)if(t.id!==s.active?.id&&!s.history.some(x=>x.id===t.id))s.history.push(t)
  s.history.sort((a,b)=>b.end-a.end)
  if(usePrefs)s.prefs=r.prefs
  s.received=r.history.reduce((m,t)=>Math.max(m,t.end),s.received)
  if(!s.plans.some(p=>p.id===s.next))s.next=s.plans[0]?.id||null
  return s
}
