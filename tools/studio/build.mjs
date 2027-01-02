import {build} from 'esbuild'
import fs from 'node:fs'
import {parse} from 'yaml'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const dir='../../_posts/'
const seed=fs.readdirSync(dir).filter(f=>f.endsWith('.md')).map(f=>{
  const [,header,md]=fs.readFileSync(dir+f,'utf8').replaceAll('\r','').trimStart().match(/^---\n([\s\S]+?)\n---\s*([\s\S]*)$/)
  const {title,summary,topic,tags=[],protected_note,locked_guide}=parse(header)
  return {slug:f.slice(11,-3),title,summary,topic,tags,date:f.slice(0,10),special:locked_guide?'guide':protected_note?'extra':'',
    body:md.trim().replace(/{% highlight ([\w-]+) %}/g,'```$1').replaceAll('{% endhighlight %}','```')}
})
fs.writeFileSync('original.json',JSON.stringify(seed,null,2)+'\n')
for(const [src,dest] of [['md.mjs','renderer.mjs'],['client.mjs','../../admin/studio.js']]){
 if(!fs.existsSync(src))throw Error('Missing '+src)
 await build({absWorkingDir:process.cwd(),entryPoints:[src],outfile:dest,bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'linked'})
}
