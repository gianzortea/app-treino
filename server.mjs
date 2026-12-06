import {createServer} from 'node:http'
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises'
import {join,extname} from 'node:path'
import {homedir} from 'node:os'
import {spawn} from 'node:child_process'
import {assets} from './docs/assets.js'
import {aiPlans} from './docs/model.js'
import {catalog} from './docs/catalog.js'

const port=Number(process.env.PORT||8787)
const origin='http://localhost:'+port
const dir=join(process.env.LOCALAPPDATA||join(homedir(),'.config'),'Ritmo')
const keyPath=join(dir,'openrouter.key')
const root=new URL('./docs/',import.meta.url)
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.mp4':'video/mp4','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain'}
let running=false,models=[]

class PublicError extends Error{}
async function getKey(){
  if(process.env.OPENROUTER_API_KEY)return process.env.OPENROUTER_API_KEY
  try{return (await readFile(keyPath,'utf8')).trim()}catch(e){if(e.code==='ENOENT')return '';throw e}
}
async function api(path,body){
  if(path==='key'){
    if(process.env.OPENROUTER_API_KEY)throw new PublicError('A chave está configurada por variável de ambiente.')
    if(body.key===null){await rm(keyPath,{force:true});return {}}
    if(typeof body.key!=='string'||!/^sk-or-[\w-]{16,240}$/.test(body.key))throw new PublicError('Confira o formato da chave OpenRouter.')
    await mkdir(dir,{recursive:true,mode:0o700})
    await writeFile(keyPath,body.key,{mode:0o600})
    return {}
  }
  const key=await getKey()
  if(path==='models'){
    if(!key)return {configured:false}
    try{
      const r=await fetch('https://openrouter.ai/api/v1/models',{signal:AbortSignal.timeout(12000)})
      if(!r.ok)throw Error()
      models=(await r.json()).data.filter(x=>x.supported_parameters?.includes('structured_outputs')).map(x=>x.id).sort()
    }catch{models=[]}
    return {configured:true,env:!!process.env.OPENROUTER_API_KEY,models}
  }
  if(path!=='generate'||!key||!models.includes(body.model))throw new PublicError('Confira a chave e selecione um modelo compatível.')
  if(running)throw new PublicError('Já existe uma solicitação em andamento.')
  running=true
  try{
    const {summary,model}=body
    const ids=summary.permitidos.map(e=>e.id)
    if(!ids.length||ids.some(id=>!catalog.some(e=>e.id===id)))throw new PublicError('Catálogo inválido.')
    const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
    const arr=items=>({type:'array',items})
    const int={type:'integer'}
    const schema=obj({plans:arr(obj({items:arr(obj({id:{type:'string',enum:ids},sets:int,min:int,max:int,rest:int,unit:{type:'string',enum:['reps','s']}}))}))})
    const r=await fetch('https://openrouter.ai/api/v1/chat/completions',{
      method:'POST',signal:AbortSignal.timeout(58000),redirect:'error',
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({model,provider:{require_parameters:true,data_collection:'deny'},max_tokens:4800,
        response_format:{type:'json_schema',json_schema:{name:'treinos',strict:true,schema}},
        messages:[
          {role:'system',content:'Sugira fichas gerais de musculação, uma por dia solicitado, respeitando objetivo e experiência. Use apenas IDs permitidos, sem repetir na ficha. Priorize vídeos e favoritos. Ao ajustar preserve movimentos existentes. Use o histórico. Sem prescrições médicas ou cargas. 1 a 5 séries, 4 a 25 repetições ou 4 a 120 segundos, descanso 15 a 180 segundos. Estime 2 minutos de preparo por exercício + 4 segundos por repetição + descanso entre séries. Respeite minutos e limite de 10 exercícios por ficha.'},
          {role:'user',content:JSON.stringify(summary)}
        ]})
    })
    if(!r.ok)throw new PublicError(({401:'Chave inválida.',402:'Saldo insuficiente.',429:'Limite de uso atingido.'})[r.status]||'Provedor indisponível ou incompatível. Experimente outro modelo.')
    try{
      const data=JSON.parse((await r.json()).choices[0].message.content)
      return {plans:aiPlans(data,summary)}
    }catch{throw new PublicError('A resposta da IA não passou na validação.')}
  }finally{running=false}
}
const server=createServer(async(req,res)=>{
  const reply=(code,body,type='application/json')=>{
    res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'})
    res.end(Buffer.isBuffer(body)?body:JSON.stringify(body))
  }
  try{
    if(req.headers.host!=='localhost:'+port||req.headers.origin&&req.headers.origin!==origin)return reply(403,{})
    const path=new URL(req.url,origin).pathname.slice(1)||'index.html'
    if(path.startsWith('api/')){
      if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return reply(403,{})
      let data=''
      req.setEncoding('utf8')
      for await(const part of req){data+=part;if(data.length>75000)return reply(413,{error:'Resumo grande demais.'})}
      return reply(200,await api(path.slice(4),JSON.parse(data)))
    }
    if(!['GET','HEAD'].includes(req.method)||!(Object.hasOwn(assets,path)||path==='sw.js'||path==='assets.js'))return reply(404,{})
    reply(200,await readFile(new URL(path,root)),types[extname(path)])
  }catch(e){reply(400,{error:e instanceof PublicError?e.message:'Não foi possível concluir. Confira a conexão e a configuração local.'})}
})
function open(){
  if(process.argv.includes('--open')&&process.platform==='win32')spawn('explorer.exe',[origin],{detached:true,stdio:'ignore'}).unref()
}
server.on('error',e=>{
  console.error(e.code==='EADDRINUSE'?'Porta ocupada. Verifique se o Ritmo já está aberto em '+origin:e.message)
  process.exitCode=1
})
server.listen(port,'127.0.0.1',()=>{console.log('Ritmo em '+origin+' · Ctrl+C para encerrar');open()})
