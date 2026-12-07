import {spawnSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const cwd=fileURLToPath(new URL('.',import.meta.url))
const repo='gianzortea/app-treino-dados'
function run(cmd,args,{input,capture=false,allowFailure=false}={}){
  // Windows npm's JS entry point is resolved below. No secret enters a shell or argv.
  const r=spawnSync(cmd,args,{cwd,input,encoding:'utf8',windowsHide:true,
    stdio:[input!==undefined?'pipe':'inherit',capture?'pipe':'inherit','pipe']})
  if(r.status!==0&&!allowFailure)throw Error('Falha ao executar '+cmd+' '+args[0]+'. '+(r.error?.message||'Confira a autenticação e tente novamente.'))
  return r
}
const npx=(args,options)=>process.platform==='win32'
  ?run('cmd.exe',['/d','/c','npx.cmd','--yes','wrangler@4.171.0',...args],options)
  :run('npx',['--yes','wrangler@4.171.0',...args],options)
const gh=(args,opts={})=>run('gh',args,{capture:true,...opts})

try{
  const meta=JSON.parse(gh(['api','repos/'+repo]).stdout)
  if(meta.private!==true||meta.id!==1486176855||meta.default_branch!=='main')throw Error('Confira o repositório privado de dados.')
  const target='repos/'+repo+'/contents/ritmo-lembretes.json'
  const prev=gh(['api',target],{allowFailure:true})
  if(prev.status!==0&&!prev.stderr.includes('404'))throw Error('Falha ao consultar a configuração privada.')
  const old=prev.status===0?JSON.parse(prev.stdout):null
  const cfg=old?JSON.parse(Buffer.from(old.content,'base64').toString()):{}
  const secret=cfg.secret||randomBytes(32).toString('hex')
  if(!/^[a-f0-9]{64}$/.test(secret))throw Error('Configuração existente inválida.')
  if(!npx(['whoami'],{capture:true}).stdout.includes('logged in')){
    npx(['login','--scopes','account:read','user:read','workers_scripts:write'])
  }
  const deploy=npx(['deploy'],{capture:true})
  const url=deploy.stdout.match(/https:\/\/ritmo-lembretes\.[a-z0-9-]+\.workers\.dev\b/i)?.[0]
  if(!url)throw Error('Confira o subdomínio workers.dev da conta e repita a configuração.')
  npx(['secret','put','FAMILY_SECRET'],{input:secret,capture:true})
  let ready=false
  for(let attempt=0;attempt<15&&!ready;attempt++){
    if(attempt)await new Promise(resolve=>setTimeout(resolve,2000))
    try{
      const r=await fetch(url+'/key',{method:'POST',headers:{Origin:'https://gianzortea.github.io',Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(5000)})
      ready=r.ok&&/^[\w-]{87}$/.test((await r.json()).key)
    }catch{}
  }
  if(!ready)throw Error('O serviço ainda não respondeu. Repita a ativação para verificar a publicação.')
  if(cfg.url!==url||cfg.secret!==secret){
    const content=Buffer.from(JSON.stringify({url,secret})).toString('base64')
    gh(['api','--method','PUT',target,'--input','-'],{input:JSON.stringify({message:'Ativa serviço privado de lembretes',branch:'main',content,...(old?{sha:old.sha}:{})})})
  }
  console.log('Serviço ativo. No Ritmo do celular, abra Ajustes → Lembretes de treino.')
}catch(e){console.error(e.message);process.exitCode=1}
