import test from 'node:test'
import assert from 'node:assert/strict'
import * as m from '../docs/model.js'
import {catalog} from '../docs/catalog.js'
import {assets} from '../docs/assets.js'
import {videoCredit} from '../docs/credits.js'

const backup=s=>({app:'ritmo',version:1,type:'backup',data:s})
test('Fichas e catálogo têm referências válidas',()=>{
  assert.equal(catalog.length,64)
  for(const e of catalog){
    assert(e.video&&assets['thumb/'+e.id+'.webp']&&assets['video/'+e.id+'.mp4'])
  }
  assert.equal(new Set(catalog.map(e=>e.id)).size,catalog.length)
  m.validate(backup(m.initial()))
})
test('As sete demonstrações usam os IDs das fichas e sessões antigas',()=>{
  const s=m.initial(),ids=['leg-extension','abductor','lying-curl','squat','push-up','bridge','plank']
  s.plans[0].items=ids.map(id=>m.item(id))
  m.start(s,s.plans[0],false)
  m.finish(s)
  const before=JSON.stringify(s)
  for(const i of s.history[0].items){
    assert(m.ex(s,i.id).video)
    assert(videoCredit(i.id))
  }
  assert.equal(JSON.stringify(s),before)
})
test('Concluir não inventa valores. Parcial avança e avulso não avança',()=>{
  const s=m.initial()
  m.start(s,s.plans[0],false)
  s.active.items[0].done=true
  s.plans[0].items[0].sets=1
  m.finish(s)
  assert.equal(s.next,'demo-1')
  const i=s.history[0].items[0]
  assert.deepEqual(i.logs,[])
  assert.equal(i.sets,4)
  m.start(s,s.plans[2],true);m.finish(s)
  assert.equal(s.next,'demo-1')
  m.validate(backup(s))
})
test('Importar cópias e histórico repetidamente sem alterar a sessão',()=>{
  const a=m.initial(),b=m.initial()
  m.start(a,a.plans[0],false)
  m.start(b,b.plans[0],false);m.finish(b)
  b.plans[0].items[0].min=6
  const file=m.validate({...backup(b),type:'registros'})
  let x=m.merge(a,file,['both'],false)
  x=m.merge(x,file,['both'],false)
  assert.equal(x.plans.length,4)
  assert.equal(x.history.length,1)
  assert.deepEqual(x.active,a.active)
  x=m.merge(x,file,['use'],false)
  assert.equal(x.plans[0].items[0].min,6)
  assert.equal(x.active.items[0].min,8)
})
test('Sugestões respeitam tempo, exclusões e equipamentos',()=>{
  const s=m.initial()
  for(const level of m.levels)for(const goal of m.goals)for(const days of [1,3,6]){
    Object.assign(s.prefs,{level,goal,days,minutes:20,gear:['Máquinas'],avoid:['leg-press']})
    const {plans}=m.suggest(s)
    assert.equal(plans.length,days)
    for(const p of plans){
      assert(m.estimate(p)<=20)
      assert(p.items.every(i=>m.allowed(s.prefs,m.ex(s,i.id))))
    }
  }
  s.prefs.avoid=catalog.map(e=>e.id)
  assert.equal(m.suggest(s).plans.length,0)
})
test('Resumo anônimo e rejeição de respostas inválidas',()=>{
  const s=m.initial()
  s.names[0]=s.plans[0].title='privado'
  s.prefs.days=1;s.prefs.avoid=['leg-press']
  const x=m.aiSummary(s,true)
  assert(!JSON.stringify(x).includes('privado'))
  const plans=[m.plan('teste',[m.item('barbell-hip-thrust')])]
  assert.equal(m.aiPlans({plans},x).length,1)
  plans[0].items[0].id='leg-press'
  assert.throws(()=>m.aiPlans({plans},x))
  assert.throws(()=>m.aiPlans({},x))
})
test('Arquivo de outra versão e dados inválidos são rejeitados',()=>{
  const f=backup(m.initial())
  assert.throws(()=>m.validate({...f,version:3}))
  f.data.plans[1].items[0].id='missing'
  assert.throws(()=>m.validate(f))
})
