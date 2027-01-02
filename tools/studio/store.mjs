import {DurableObject} from 'cloudflare:workers'
import original from './original.json'
import initial from './bootstrap.json'
import {render} from './renderer.mjs'

const encode=s=>new TextEncoder().encode(s)
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('')
const random=()=>hex(crypto.getRandomValues(new Uint8Array(24)))
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',encode(s)))
const kdf=async (text,salt=random())=>{
  const key=await crypto.subtle.importKey('raw',encode(text),'PBKDF2',false,['deriveBits'])
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encode(salt),iterations:100000,hash:'SHA-256'},key,256)
  return {salt,hash:hex(bits)}
}
const matches=async (secret,ref)=>!!ref && typeof secret==='string' && secret.length<=256 &&
 crypto.subtle.timingSafeEqual(encode((await kdf(secret,ref.salt)).hash),encode(ref.hash))
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})}
const clean=(v,n)=>String(v??'').trim().slice(0,n)
const parse=JSON.parse,str=JSON.stringify
const slugRE=/^[a-z0-9][a-z0-9-]{0,68}$/
const reserved=new Set(['admin','api','assets','links','posts','ds-clock','media','404','index','zxy','feed','robots','notes','sitemap'])
const defaults={site:"fw's Blog",brand:'fw',heading:'写点东西',bio:'你好，我是 fw。这里记着我写的代码、折腾过的工具，还有偶尔弹的吉他。',
 email:'439109032@qq.com',github:'https://github.com/cleanwrite',latest:'近来写的',sidebar:'常去的地方',notice:'',limit:12,accent:'#244fa3',night:'#9bbcff',
 greeting:true,petals:true,wall:true,mascot:true,comments:true,search:true,rss:true,fontsize:17,
 nav:'首页 | /\n导航 | /links/\n归档 | /posts/\n吉他谱 | https://fwjita.de5.net/',
 links:'吉他谱站 | https://fwjita.de5.net/ | 找谱、调音、跟练\n网站导航 | /links/ | 常用工具与资源\nDeepSeek 时钟 | /ds-clock/ | 查看峰谷时段\nRSS 订阅 | /feed.xml | 用阅读器订阅新文章'}
const linkOK=url=>/^(?:https:\/\/[^/]|\/(?!\/))/.test(url)&&!/[\\\s<>"']/.test(url)
function settings(data){
  const result={}
  for(const [k,v] of Object.entries(defaults)){
    let x=data[k]??v
    if(typeof v==='boolean')x=!!x
    if(typeof v==='string')x=clean(x,['links','nav'].includes(k)?2000:k==='bio'?300:120)
    if(typeof v==='number')x=Math.min(k==='limit'?100:22,Math.max(k==='limit'?1:15,parseInt(x)||v))
    result[k]=x
  }
  if(!result.site||!result.brand||!result.heading)fail('站名、标识和主标题不能为空')
  if(!/^[^@\s]+@[^@\s]+$/.test(result.email)||!linkOK(result.github))fail('请检查邮箱和 GitHub 地址')
  for(const k of ['accent','night'])if(!/^#[\da-f]{6}$/i.test(result[k]))fail('颜色格式有误')
  for(const k of ['nav','links']){
    const lines=result[k].split('\n')
    if(lines.length>(k==='nav'?6:12))fail('最多 6 个导航和 12 个快捷链接')
    for(const line of lines){
      const [title,url]=line.split('|').map(x=>x.trim())
      if(!title||!linkOK(url||''))fail('每个链接请填写「名称 | /路径/ 或 https://地址」')
    }
  }
  return result
}
const meta=({slug,title,topic,date,tags,summary,special,comments,pin,lock})=>({slug,title,topic,date,tags,summary,special,comments,pin,locked:!!lock})
const safeDraft=doc=>({...meta(doc),body:doc.body})
export class BlogStudio extends DurableObject {
  constructor(ctx,env){
    super(ctx,env)
    this.q=(sql,...args)=>ctx.storage.sql.exec(sql,...args).toArray()
    this.one=(...args)=>this.q(...args)[0]
    this.q('CREATE TABLE IF NOT EXISTS config(k TEXT PRIMARY KEY,v TEXT NOT NULL)')
    this.q('CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,expiry INTEGER)')
    this.q('CREATE TABLE IF NOT EXISTS limits(id TEXT PRIMARY KEY,n INTEGER,until INTEGER)')
    this.q('CREATE TABLE IF NOT EXISTS posts(slug TEXT PRIMARY KEY,rev INTEGER,draft TEXT,live TEXT,trash INTEGER,updated INTEGER)')
    this.q('CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY,slug TEXT,doc TEXT,created INTEGER,action TEXT)')
    this.q('CREATE TABLE IF NOT EXISTS pictures(id TEXT PRIMARY KEY,mime TEXT,data BLOB,created INTEGER)')
    this.q('CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,created INTEGER,action TEXT,target TEXT)')
    if(!this.get('ready'))ctx.storage.transactionSync(()=>{
      for(const post of original){
        const doc=str({...post,comments:true,pin:false,original:true})
        this.q('INSERT INTO posts VALUES(?,1,?,?,0,?)',post.slug,doc,doc,Date.parse(post.date))
      }
      this.set('ready',true)
    })
  }
  get(k){return parse(this.one('SELECT v FROM config WHERE k=?',k)?.v||'null')}
  set(k,v){this.q('INSERT OR REPLACE INTO config VALUES(?,?)',k,str(v))}
  log(action,target=''){
    this.q('INSERT INTO audit(created,action,target) VALUES(?,?,?)',Date.now(),action,target)
    this.q('DELETE FROM audit WHERE id <= (SELECT max(id)-200 FROM audit)')
  }
  attempt(id){
    this.q('DELETE FROM limits WHERE until<?',Date.now())
    this.q('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET n=n+1',id,Date.now()+600000)
    if(this.one('SELECT n FROM limits WHERE id=?',id).n>10)fail('操作过于频繁，请十分钟后再试',429)
  }
  config(){return {...defaults,...this.get('settings')}}
  index(){
    return this.q("SELECT json_remove(live,'$.body','$.lock') AS item, json_type(live,'$.lock')='object' AS locked FROM posts WHERE live IS NOT NULL AND trash=0 ORDER BY json_extract(live,'$.date') DESC,updated DESC")
      .map(x=>({...meta(parse(x.item)),locked:!!x.locked}))
  }
  async page(slug,search=false){
    const config=this.config(),posts=this.index()
    if(search){
      if(!config.search)return []
      const texts=this.q("SELECT slug,json_extract(live,'$.body') AS body FROM posts WHERE trash=0 AND live IS NOT NULL AND json_extract(live,'$.lock') IS NULL AND json_extract(live,'$.special')=''")
      const index=new Map(texts.map(t=>[t.slug,t.body]))
      return posts.map(p=>({url:'/'+p.slug+'/',title:p.title,topic:p.topic,tags:p.tags,text:index.get(p.slug)||p.summary}))
    }
    const row=this.one('SELECT live,trash FROM posts WHERE slug=?',slug)
    if(!row)return {posts,config}
    if(!row.live||row.trash)return {missing:true}
    const doc=parse(row.live)
    const html=doc.lock||doc.original||doc.special==='guide'?'':render(doc.body)
    return {posts,config,post:{...meta(doc),original:!!doc.original,html}}
  }
  async image(id,session){
    if(!this.valid(await digest(session))&&!this.one("SELECT 1 FROM posts WHERE trash=0 AND live IS NOT NULL AND json_extract(live,'$.lock') IS NULL AND instr(json_extract(live,'$.body'),?)>0 LIMIT 1",'/media/'+id))return null
    return this.one('SELECT mime,data FROM pictures WHERE id=?',id)||null
  }
  valid(key){return !!this.one('SELECT 1 FROM sessions WHERE id=? AND expiry>?',key,Date.now())}
  listing(){
    return this.q("SELECT rev,updated,trash,live IS NOT NULL AS published,live IS NOT draft AS dirty,json_remove(draft,'$.body','$.lock') AS doc,json_type(draft,'$.lock')='object' AS locked FROM posts ORDER BY updated DESC")
      .map(({doc,locked,...row})=>({...meta(parse(doc)),...row,locked:!!locked}))
  }
  async action(name,input,session,ip){
    try{
      const key=await digest(session)
      const now=Date.now(),slug=clean(input.slug,69)
      if(name==='login'){
        this.attempt(ip)
        const auth=this.get('auth')||initial
        if(!await matches(input.password,auth)||auth.hash!==(this.get('auth')||initial).hash)fail('管理密码不正确',401)
        this.q('DELETE FROM limits WHERE id=?',ip)
        this.q('DELETE FROM sessions WHERE expiry<=?',now)
        const token=random(),id=await digest(token)
        if(auth.hash!==(this.get('auth')||initial).hash)fail('请重新登录',401)
        this.q('INSERT INTO sessions VALUES(?,?)',id,now+43200000)
        this.log('登录')
        return {token}
      }
      if(name==='unlock'){
        this.attempt('read:'+ip)
        const row=this.one('SELECT live FROM posts WHERE slug=? AND trash=0',slug)
        const doc=parse(row?.live||'null')
        if(!await matches(input.password,doc?.lock)||row.live!==this.one('SELECT live FROM posts WHERE slug=? AND trash=0',slug)?.live)fail('阅读密码不正确',403)
        this.q('DELETE FROM limits WHERE id=?','read:'+ip)
        return {html:render(doc.body)}
      }
      if(!this.valid(key))fail('请登录写作台',401)
      if(name==='logout'){this.q('DELETE FROM sessions WHERE id=?',key);return {ok:true}}
      if(name==='password'){
        this.attempt(ip)
        if(!await matches(input.password,this.get('auth')||initial))fail('当前密码不正确')
        if(typeof input.next!=='string'||input.next.trim().length<10||input.next.length>128||input.next===input.password)fail('新密码须为 10–128 位，且与当前密码不同')
        const auth=await kdf(input.next)
        if(!this.valid(key))fail('请重新登录',401)
        this.set('auth',auth);this.q('DELETE FROM sessions');this.q('DELETE FROM limits WHERE id=?',ip)
        this.log('修改密码，退出全部设备')
        return {ok:true}
      }
      if(name==='bookmark'){
        const url=clean(input.url,1024),code=clean(input.code,80)
        if(url&&(!url.startsWith('https://')||!linkOK(url)))fail('请填写完整的 HTTPS 链接')
        if(url)new URL(url)
        this.set('bookmark',{url,code:url?code:''});this.log('修改网盘快捷入口')
        return {bookmark:this.get('bookmark')}
      }
      if(name==='state')return {bookmark:this.get('bookmark'),posts:this.listing(),settings:this.config(),version:this.get('version')||0,initial:!this.get('auth'),logs:this.q('SELECT * FROM audit ORDER BY id DESC LIMIT 40')}
      if(name==='settings'){
        if(input.version!==(this.get('version')||0))fail('其他窗口已修改站点设置，请刷新后重试',409)
        const next=settings(input.settings);this.set('settings',next);this.set('version',now);this.log('站点设置')
        return {settings:next,version:now}
      }
      if(name==='upload'){
        const {data,mime}=input
        if(typeof data!=='string'||data.length>1900000||!['image/webp','image/png','image/jpeg','image/gif'].includes(mime))fail('仅支持小于 1.35 MB 的图片')
        const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
        const sig=hex(bytes.slice(0,12))
        if(!/^(89504e470d0a1a0a|ffd8ff|47494638|52494646.{8}57454250)/.test(sig))fail('图片格式不正确')
        const id=random()
        this.q('INSERT INTO pictures VALUES(?,?,?,?)',id,mime,bytes.buffer,now)
        return {url:'/media/'+id}
      }
      if(name==='export')return {settings:this.config(),posts:this.q('SELECT draft,live,trash FROM posts').map(r=>({draft:safeDraft(parse(r.draft)),live:r.live?safeDraft(parse(r.live)):null,trash:r.trash}))}
      if(input.slug!==slug||!slugRE.test(slug)||reserved.has(slug))fail('网址标识不可用，请用小写字母、数字、短横线')
      const row=this.one('SELECT * FROM posts WHERE slug=?',slug)
      const doc=row?parse(row.draft):null
      if(name==='get'&&row)return {doc:safeDraft(doc),rev:row.rev,history:this.q('SELECT id,created,action FROM history WHERE slug=? ORDER BY id DESC LIMIT 25',slug)}
      if(name==='history'&&row){
        const h=this.one('SELECT doc FROM history WHERE slug=? AND id=?',slug,input.id)
        if(!h)fail('版本不存在')
        return {doc:safeDraft(parse(h.doc))}
      }
      if(input.rev!==(row?.rev||0))fail('文章已更新或网址已使用，请先导出当前 Markdown，再重新打开文章',409)
      const rev=input.rev+1
      if(['unpublish','trash','restore'].includes(name)&&row){
        this.q('UPDATE posts SET rev=?,trash=?,live=NULL,updated=? WHERE slug=?',rev,Number(name==='trash'),now,slug)
        this.log(({trash:'移入回收站',restore:'恢复到草稿',unpublish:'撤回'})[name],slug)
        return {rev,posts:this.listing()}
      }
      if(!['save','publish'].includes(name)||row?.trash)fail('文章或操作不存在',404)
      const data=input.doc
      const draft={slug,title:clean(data.title,160),summary:clean(data.summary,360),topic:clean(data.topic,36)||'手记',tags:data.tags.slice(0,18).map(t=>clean(t,30)).filter(Boolean),
        body:String(data.body),date:clean(data.date,10),special:doc?.special||'',comments:!!data.comments,pin:!!data.pin}
      if(!/^\d{4}-\d\d-\d\d$/.test(draft.date)||!Number.isFinite(Date.parse(draft.date)))fail('日期格式不正确')
      if(encode(draft.body).length>450000)fail('单篇正文请控制在 450 KB 内')
      if(name==='publish'&&(!draft.title||(!draft.body.trim()&&!draft.special)))fail('发布前请填写标题和正文')
      if(doc?.original&&draft.body===doc.body&&!data.locked)draft.original=true
      if(draft.special==='guide'){draft.body=doc.body;draft.original=true}
      if(data.locked){
        if(draft.special)fail('本篇使用独立阅读服务，保留原有验证方式')
        if(input.readPassword&&input.readPassword!==clean(input.readPassword,128))fail('阅读密码请勿使用首尾空格，最多 128 位')
        draft.lock=input.readPassword?await kdf(input.readPassword):doc?.lock
        if(!draft.lock||input.readPassword&&!clean(input.readPassword,128))fail('请设置阅读密码')
        if(draft.body.includes('/media/'))fail('加锁文章请使用独立受保护的图片地址，本地上传图片仅用于公开文章')
      }
      if(!this.valid(key))fail('请重新登录',401)
      const next=str(draft),live=name==='publish'?next:row?.live||null
      if(next.length+ (live?.length||0)>1600000)fail('正文过长')
      this.ctx.storage.transactionSync(()=>{
        if((this.one('SELECT rev FROM posts WHERE slug=?',slug)?.rev||0)!==input.rev)fail('存在更新版本，请重新打开',409)
        if(row&&(name==='publish'||now-row.updated>120000||row.live===row.draft||input.manual)){
          this.q('INSERT INTO history(slug,doc,created,action) VALUES(?,?,?,?)',slug,row.draft,now,name==='publish'?'发布前':'保存前')
          this.q('DELETE FROM history WHERE slug=? AND id NOT IN (SELECT id FROM history WHERE slug=? ORDER BY id DESC LIMIT 25)',slug,slug)
        }
        this.q('INSERT OR REPLACE INTO posts VALUES(?,?,?,?,0,?)',slug,rev,next,live,now)
        if(name==='publish'||!row||input.manual)this.log(name==='publish'?'发布':'保存草稿',slug)
      })
      return {rev,posts:this.listing()}
    }catch(e){
      return e.status?{error:e.message,status:e.status}:{error:'操作未完成，请检查输入或稍后重试',status:400}
    }
  }
}
