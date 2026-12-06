import {readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
// Keep the recovery URL outside every offline bundle, even on future releases.
const files=readdirSync('docs',{recursive:true,withFileTypes:true}).filter(x=>x.isFile()&&!['.nojekyll','assets.js','sw.js','atualizar.html'].includes(x.name))
const paths=files.map(x=>(x.parentPath+'/'+x.name).replaceAll('\\','/').slice(5)).sort()
const hashes=Object.fromEntries(paths.map(p=>[p,createHash('sha256').update(readFileSync('docs/'+p)).digest('hex')]))
const content='export const assets = '+JSON.stringify(hashes,null,2)+'\n'
if(process.argv.includes('--check')){
  if(readFileSync('docs/assets.js','utf8')!==content)throw Error('Execute node release.mjs')
}else writeFileSync('docs/assets.js',content)
