// Local editor. The HTTP service binds only to this computer and uses a fresh launch token.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {execFileSync}=require('node:child_process'),{randomBytes,createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'_posts');
const token=randomBytes(32).toString('hex');
const slug=/^[a-z0-9][a-z0-9-]{0,68}$/;
const sha=t=>createHash('sha256').update(t).digest('hex');
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
const read=file=>fs.readFileSync(file,'utf8').replace(/\r/g,'');
const postNames=()=>fs.readdirSync(dir).filter(f=>/^\d{4}-\d\d-\d\d-[\w-]+\.md$/.test(f)).sort().reverse();
const safeText=t=>!/(?:[?&](?:token|key|uuid|pwd|auth|access_token)=|(?:vless|ss|vmess|trojan|hysteria2):\/\/|\/sub(?:\/|\?|$)|github_pat_|gh[pousr]_|-----BEGIN|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|https?:\/\/[^\s/]+\/admin|(?:密码|口令|secret|api[_-]?key|password|bearer)\s*[:=： ]\s*\S+|(?:^|\s)[A-Za-z0-9_-]{40,}(?:$|\s))/im.test(t);
function git(...args){
 return execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:90000,
 env:{...process.env,GCM_CREDENTIAL_STORE:'wincredman',GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'}}).trim();
}
function load(file){
 if(!postNames().includes(file))throw Error('文章不存在');
 const raw=read(path.join(dir,file));
 const [,header,body]=raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)||[];
 if(!header)throw Error('文章格式有误');
 const get=key=>{
  const text=header.match(new RegExp('^'+key+': *(.*)$','m'))?.[1]||'';
  try{return String(JSON.parse(text))}catch{return text}
 };
 return {file,title:get('title'),topic:get('topic'),summary:get('summary'),body:body.trim(),revision:sha(raw),header};
}
function check(input){
 const {title,topic,summary,body}=input;
 if(![title,topic,summary,body].every(t=>typeof t==='string')||!title.trim()||!body.trim())throw Error('标题和正文不能为空');
 if([title,topic,summary].some(t=>/[\n\r]/.test(t)))throw Error('标题、栏目和摘要需要写在一行');
 if(!safeText([title,topic,summary,body].join('\n')))throw Error('发现疑似私密地址、密钥或密码，请先删去再发布。');
 if(/<script\b|javascript:|on(?:load|error|click)\s*=|{[{%]/i.test([title,topic,summary,body].join('\n'))){
  const old=input.file?load(input.file).body:'';
  const tags=t=>t.match(/<script\b|javascript:|on(?:load|error|click)\s*=|{[{%][\s\S]*?[%}]}/gi)||[];
  if(tags([title,topic,summary,body].join('\n')).some(t=>!tags(old).includes(t)))throw Error('正文请用 Markdown，不能新增脚本或模板指令。');
 }
}
function publish(input){
 check(input);
 if(git('branch','--show-current')!=='master'||git('status','--porcelain','--untracked-files=no'))throw Error('工作区已有未提交的更改，请先保存或提交，草稿仍在本机。');
 try{git('fetch','origin','master');git('merge','--ff-only','origin/master')}catch{throw Error('同步失败，检查 GitHub 网络与登录。')}
 const date=today();
 let file=input.file,header;
 if(file){
   const old=load(file);
   if(old.revision!==input.revision)throw Error('文章已被其他人更新，请重新打开文章并合并修改。');
   header=old.header;
 }else{
   if(!slug.test(input.slug))throw Error('网址请使用小写字母、数字和短横线');
   if(postNames().some(f=>f.slice(11,-3)===input.slug)||fs.existsSync(path.join(root,'_site',input.slug)))throw Error('网址已使用，请换一个');
   file=date+'-'+input.slug+'.md';
   header='layout: entry\ndate: '+date+'\ncomments: true';
 }
 for(const key of ['title','topic','summary']){
   const line=key+': '+JSON.stringify(input[key].trim()||(key==='topic'?'随笔':''));
   const re=new RegExp('^'+key+':.*$','m');
   header=re.test(header)?header.replace(re,()=>line):header+'\n'+line;
 }
 const data='---\n'+header.trim()+'\n---\n\n'+input.body.trim()+'\n';
 const full=path.join(dir,file);
 if(input.file&&read(full)===data)throw Error('文章没有改动');
 fs.writeFileSync(full,data,{flag:input.file?'w':'wx'});
 try{
   git('add','--','_posts/'+file);
   git('commit','--only','-m',(input.file?'Edit ':'Publish ')+file,'--','_posts/'+file);
 }catch{throw Error('文章已保存到本地，Git 提交失败，请检查仓库。')}
 try{git('push','origin','HEAD:master')}catch{throw Error('文章已本地提交，请检查网络后重试推送。')}
 return {file};
}
const server=http.createServer(async(req,res)=>{
 const send=(data,code=200)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
 const host='127.0.0.1:'+server.address().port;
 if(req.headers.host!==host)return send({},403);
 if(req.url==='/'&&req.method==='GET'){
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
  'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'"});
  return res.end(read(path.join(__dirname,'writer.html')));
 }
 if(req.method!=='POST'||req.headers['x-studio']!==token||req.headers.origin!=='http://'+host)return send({},403);
 try{
  let text='';req.setEncoding('utf8');
  for await(const chunk of req){text+=chunk;if(text.length>500000)throw Error('请将文章控制在 50 万字以内')}
  const arg=JSON.parse(text);
  if(req.url==='/list')return send(postNames().map(f=>{const {title,file}=load(f);return {title,file}}));
  if(req.url==='/load'){const {header,...publicFields}=load(arg.file);return send(publicFields)}
  if(req.url==='/publish')return send(publish(arg));
  if(req.url==='/draft'){
    const privateDir=path.join(root,'.git','writer-drafts');fs.mkdirSync(privateDir,{recursive:true});
    const file=path.join(privateDir,sha(arg.file||'new')+'.json');
    if(arg.action==='read')return send(fs.existsSync(file)?JSON.parse(read(file)):null);
    if(arg.action==='clear'){if(fs.existsSync(file))fs.unlinkSync(file)}
    else fs.writeFileSync(file,JSON.stringify(arg));
    return send({ok:true});
  }
  return send({},404);
 }catch(e){return send({error:/[\u4e00-\u9fa5]/.test(e.message)?e.message:'操作失败，请检查项目文件。'},400)}
});
if(require.main===module)server.listen(0,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+server.address().port+'/#'+token;
 console.log('写作台已启动。关闭此窗口即可结束。');
 require('child_process').spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true});
});
module.exports={server,token,load,check,publish,postNames};
