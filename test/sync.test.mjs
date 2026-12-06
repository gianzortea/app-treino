import test from 'node:test'
import assert from 'node:assert/strict'
import * as M from '../docs/model.js'
import * as S from '../docs/sync.js'

const fresh=()=>S.snapshot(M.initial())
test('Primeiro acesso: as fichas de exemplo não reaparecem',()=>{
  const r=fresh()
  r.plans=[M.plan('Nova',[M.item('leg-press')])];r.next=r.plans[0].id
  r.prefs.days=2
  const {data,conflicts}=S.reconcile(null,fresh(),r)
  assert.deepEqual(data,S.snapshot(r))
  assert.deepEqual(conflicts,[])
})
test('Duas edições independentes, ordem, exclusão e próxima ficha',()=>{
  const b=fresh(),l=fresh(),r=fresh()
  l.plans[0].title='Local'
  l.plans.reverse()
  r.plans.splice(2)
  r.next=r.plans[1].id
  const {data,conflicts}=S.reconcile(b,l,r)
  assert.equal(data.plans.length,2)
  assert.equal(data.plans[1].title,'Local')
  assert.equal(data.next,r.next)
  assert.deepEqual(conflicts,[])
})
test('Modificar e excluir a mesma ficha exige escolha',()=>{
  const b=fresh(),l=fresh(),r=fresh()
  l.plans[2].title='Alterada'
  r.plans.pop()
  const {conflicts}=S.reconcile(b,l,r)
  assert.equal(conflicts.length,1)
  const decide=which=>S.reconcile(b,l,r,{[conflicts[0].key]:which}).data
  assert.equal(decide('local').plans[2].title,'Alterada')
  assert.equal(decide('remote').plans.length,2)
})
test('Históricos se unem. Sessão aberta, rascunho e vídeos são locais',()=>{
  const l=M.initial(),r=M.initial()
  for(const s of [l,r]){
    M.start(s,s.plans[0],false);s.active.items[0].done=true;M.finish(s)
  }
  l.custom.push({id:'custom-test',group:'Costas',name:'Meu exercício',tip:'',gear:[],video:true})
  l.draft={private:true}
  M.start(l,l.plans[1],false)
  const {data}=S.reconcile(fresh(),S.snapshot(l),S.snapshot(r))
  assert.equal(data.history.length,2)
  assert.equal(data.custom[0].video,false)
  for(const field of ['names','active','draft','role','revision'])assert(!(field in data))
  const updated=S.applySnapshot(l,data)
  assert.deepEqual(updated.active,l.active)
  assert.deepEqual(updated.draft,l.draft)
  assert(updated.custom[0].video)
  updated.plans[0].title='Outro'
  assert.notEqual(data.plans[0].title,'Outro')
  assert.deepEqual(S.reconcile(data,data,data).data,data)
})
const key=await S.derive('senha longa para testes')
test('Senha de 8 caracteres funciona nos dois aparelhos. Sete são rejeitados',async()=>{
  await assert.rejects(S.derive('abcdefg'),/8 a 200/)
  const pc=await S.derive('8m!fP#7z')
  const phone=await S.derive('8m!fP#7z')
  assert.deepEqual(await S.unseal(await S.seal(fresh(),pc),phone),fresh())
})
const cfg={key,access:await S.lockToken('github_pat_'+'0'.repeat(30),key)}
async function onlineStore(t){
  let revision=1,content=btoa(await S.seal(fresh(),key))
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(!url.includes('/contents/'))return Response.json({private:true,id:1486176855,default_branch:'main'})
    if(options.method==='PUT'){
      const body=JSON.parse(options.body)
      if(body.sha!==String(revision))return new Response('',{status:409})
      content=body.content
      return Response.json({content:{sha:String(++revision)}})
    }
    return Response.json({type:'file',encoding:'base64',size:atob(content).length,sha:String(revision),content})
  })
  return {pc:{...cfg,sha:'1',base:fresh()},get version(){return revision},get packed(){return atob(content)}}
}
test('Metas detalhadas sobrevivem à sincronização e à troca de senha',async t=>{
  const store=await onlineStore(t),data=fresh()
  const i=data.plans[0].items[0]
  i.weight={min:2,max:4,side:true}
  i.pyramid={reps:5,kg:[1,2,1]}
  i.ref='https://www.instagram.com/p/example/'
  const {config}=await S.exchange(store.pc,data,()=>true)
  assert.equal(JSON.parse(store.packed).version,3)
  assert.deepEqual((await S.remote(store.pc)).data,data)
  await S.changePassword(config,'novaSenha123',()=>true)
  assert.deepEqual((await S.remote(store.pc)).data,data)
  i.ref='javascript:alert(1)'
  await assert.rejects(S.seal(data,key))
})
test('Troca sem senha antiga. Aparelhos antigos e novos sobrevivem a múltiplas trocas',async t=>{
  const store=await onlineStore(t),original=store.pc
  const oldInvite=await S.invite(original)
  const pass='oito0001'
  let pc=await S.changePassword(original,pass,()=>true)
  assert(!store.packed.includes(pass))
  assert(!store.packed.includes('github_pat_'))
  await assert.rejects(S.join(oldInvite,'senha longa para testes'))
  await assert.rejects(S.remote(cfg)) // First-time enrollment cannot use the old key.
  const invite=await S.invite(pc)
  await assert.rejects(S.join(invite,'senha longa para testes'))
  const phone=await S.join(invite,pass)
  await assert.rejects(S.changePassword({...phone,base:fresh()},'oito0002',()=>true))
  pc=await S.changePassword(pc,'oito0002',()=>true)
  await assert.rejects(S.join(invite,pass))
  const updates=fresh()
  updates.plans[0].title='Mudança offline'
  const v1=await S.exchange({...original,paired:true},updates,()=>true)
  assert(v1.config.slot)
  assert.equal((await S.remote(phone)).data.plans[0].title,'Mudança offline')
  assert.equal((await S.remote(pc)).data.plans[0].title,'Mudança offline')
  // Lost acknowledgment: the original PC still syncs and can issue a new QR.
  await assert.rejects(S.invite(original),S.PasswordNeeded)
  const newest=await S.join(await S.invite(original,'oito0002'),'oito0002')
  assert.equal((await S.remote(newest)).data.plans[0].title,'Mudança offline')
})
test('Troca preserva o arquivo se a senha é curta, há alterações pendentes ou escrita concorrente',async t=>{
  const store=await onlineStore(t),{pc}=store
  await assert.rejects(S.changePassword(pc,'curta',()=>true))
  await assert.rejects(S.changePassword(pc,'oito0001',()=>false),S.Retry)
  assert.equal(store.version,1)
  await assert.rejects(S.changePassword(pc,'oito0001',async()=>{
    const local=fresh()
    local.next='demo-2'
    await S.exchange(pc,local,()=>true)
    return true
  }),S.Retry)
  await assert.rejects(S.changePassword(pc,'oito0001',()=>true),S.Retry)
  assert.equal(store.version,2)
  assert.equal((await S.remote(pc)).data.next,'demo-2')
})
test('Convite privado entrega o mesmo acesso com a senha, sem publicar o QR',async t=>{
  const base=fresh(),packed=await S.seal(base,key),pc={...cfg,base,sha:'saved'}
  const token='github_pat_'+'0'.repeat(30)
  const stub=t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert.equal(opts.method,'GET')
    assert(!url.includes(token))
    assert.equal(opts.headers.Authorization,'Bearer '+token)
    return Response.json(url.includes('/contents/')?
      {type:'file',size:packed.length,encoding:'base64',content:btoa(packed),sha:'saved'}:
      {id:1486176855,private:true,default_branch:'main'})
  })
  const code=await S.invite(pc)
  assert(!code.includes(token)&&!code.includes('https:'))
  assert.notEqual(code,await S.invite(pc))
  const count=stub.mock.callCount()
  await assert.rejects(S.join(code,'senha totalmente errada'),/incorreta/)
  const altered=code.split(':');altered[3]=String(Number(altered[3])-1000)
  await assert.rejects(S.join(altered.join(':'),'senha longa para testes'),/danificado/)
  assert.equal(stub.mock.callCount(),count)
  const phone=await S.join(code,'senha longa para testes')
  assert(phone.paired&&!phone.key.extractable)
  assert.deepEqual((await S.remote(phone)).data,base)
  await assert.rejects(S.invite({...phone,base}))
  stub.mock.restore()
  t.mock.method(globalThis,'fetch',async()=>Response.json({id:1486176855,private:false}))
  await assert.rejects(S.join(code,'senha longa para testes'),/bloqueada/)
})
test('Convites expirados, desconhecidos, inválidos ou de outro repositório falham',()=>{
  const pack=time=>'RITMO:1:1486176855:'+time+':'+'A'.repeat(80)
  for(const code of [pack(Date.now()-S.inviteTTL-1),pack(Date.now()+120000),
    pack(Date.now()).replace('1486176855','42'),'https://example.com','x'.repeat(600),null]){
    assert.throws(()=>S.checkInvite(code))
  }
})
test('Criptografia íntegra. Senha errada e arquivo adulterado falham',async()=>{
  const packed=await S.seal(fresh(),key)
  assert(!packed.includes('leg-press'))
  assert.deepEqual(await S.unseal(packed,key),fresh())
  const bad=await S.derive('outra senha para testes')
  await assert.rejects(S.unseal(packed,bad))
  const edit=JSON.parse(packed)
  edit.cipher=edit.cipher.slice(4)
  await assert.rejects(S.unseal(JSON.stringify(edit),key))
})
test('Nunca envia a repositório público, substituído ou com erro de acesso',async t=>{
  for(const res of [Response.json({private:false,id:1486176855}),Response.json({private:true,id:1}),new Response('',{status:401})]){
    const stub=t.mock.method(globalThis,'fetch',async()=>res)
    await assert.rejects(S.exchange(cfg,fresh(),()=>true))
    assert.equal(stub.mock.callCount(),1)
    stub.mock.restore()
  }
})
test('Nenhuma gravação se o estado local mudar ou o arquivo remoto sumir',async t=>{
  const stub=t.mock.method(globalThis,'fetch',async url=>url.includes('/contents/')?new Response('',{status:404}):Response.json({id:1486176855,private:true,default_branch:'main'}))
  await assert.rejects(S.exchange(cfg,fresh(),()=>false),S.Retry)
  await assert.rejects(S.exchange({...cfg,base:fresh()},fresh(),()=>true),/desapareceu/)
  assert(stub.mock.calls.every(c=>c.arguments[1].method==='GET'))
})
test('Gravação concorrente exige nova leitura e decisão antiga não sobrescreve',async t=>{
  const base=fresh(),local=fresh(),remote=fresh()
  local.plans[0].title='Local'
  remote.plans[0].title='Online'
  const packed=await S.seal(remote,key)
  const cfg2={...cfg,base,sha:'base'}
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(opts.method==='PUT'){
      assert.equal(JSON.parse(opts.body).sha,'new')
      return new Response('',{status:409})
    }
    return Response.json(url.includes('/contents/')?
      {type:'file',size:packed.length,encoding:'base64',content:btoa(packed),sha:'new'}:
      {id:1486176855,private:true,default_branch:'main'})
  })
  const decision={sha:'old',local,choices:{'plans/demo-0':'local'}}
  const result=await S.exchange(cfg2,local,()=>true,decision)
  assert.equal(result.review.conflicts.length,1)
  await assert.rejects(S.exchange(cfg2,local,()=>true,{...decision,sha:'new'}),S.Retry)
})
