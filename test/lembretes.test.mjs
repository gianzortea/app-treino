import test from 'node:test'
import assert from 'node:assert/strict'
import {Agenda,validPlan,dueDate} from '../lembretes/worker.mjs'

test('Agenda considera o fuso, os dias, a tolerância e uma entrega por data',()=>{
  const plan={time:'18:07',days:[1,3],zone:'America/Bahia',changed:0}
  const stamp=Date.parse('2026-12-07T21:07:00Z')
  assert.ok(validPlan(plan))
  assert.equal(dueDate(plan,stamp),'2026-12-07')
  assert.equal(dueDate(plan,stamp+300000),'2026-12-07')
  assert.equal(dueDate(plan,stamp+660000),null)
  assert.equal(dueDate({...plan,sent:'2026-12-07'},stamp),null)
  assert.equal(dueDate({...plan,days:[2]},stamp),null)
  assert.equal(validPlan({...plan,zone:'inexistente'}),false)
  assert.equal(validPlan({...plan,time:'24:00'}),false)
})

test('Envio autenticado, edição, cancelamento e endpoint expirado',async t=>{
  const db=new Map()
  const agenda=new Agenda({storage:{get:k=>db.get(k),put:(k,v)=>db.set(k,v),delete:k=>db.delete(k),list:({prefix})=>new Map([...db].filter(([k])=>k.startsWith(prefix)))},blockConcurrencyWhile:fn=>fn()})
  const id=crypto.randomUUID()
  const call=(path,data={})=>agenda.fetch(new Request('https://teste/'+path,{method:'POST',body:JSON.stringify({id,...data})}))
  assert.equal((await (await call('key')).json()).key.length,87)
  const now=new Date('2026-12-07T21:07:12Z').valueOf()
  t.mock.method(Date,'now',()=>now)
  const p={time:'18:07',days:[1],zone:'America/Bahia',endpoint:'https://fcm.googleapis.com/fcm/send/ficticio'}
  assert.equal((await call('save',{...p,endpoint:'https://example.org/'})).status,400)
  assert.equal((await call('save',p)).status,200)
  let count=0,status=503
  t.mock.method(globalThis,'fetch',async(u,o)=>{
    count++;assert.equal(u,p.endpoint);assert.match(o.headers.Authorization,/^vapid t=/);assert.equal(o.redirect,'manual')
    return new Response(null,{status})
  })
  await call('tick');status=201;await call('tick');await call('tick')
  assert.equal(count,2)
  status=411
  const refused=await call('test')
  assert.equal(refused.status,502)
  assert.match((await refused.json()).error,/HTTP 411/)
  assert.equal((await (await call('status')).json()).plan.time,'18:07')
  await call('save',{...p,time:'19:00'});await call('tick')
  assert.equal(count,3)
  await call('off');assert.equal((await (await call('status')).json()).plan,null)
  await call('save',p);status=410;await call('tick')
  assert.equal((await (await call('status')).json()).plan,null)
})
