const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const pathFor=p=>'/'+p.slug+'/'
const noStore={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}
const cookie='__Host-fwstudio'
const lock='<svg viewBox="0 0 24 24" aria-label="含加锁内容"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>'
function rows(posts,archive){
  let year=''
  return posts.map(p=>{
    const y=p.date.slice(0,4),header=archive&&year!==y?'<h2 class="year">'+y+'</h2>':''
    year=y
    return header+'<a class="note" href="'+pathFor(p)+'"><time datetime="'+p.date+'"><span>'+p.date.slice(5).replace('-','.')+'</span>'+y+'</time><div class="info"><div class="meta"><span>'+(p.pin?'置顶 · ':'')+escape(p.topic)+'</span>'+(p.locked||p.special?lock:'')+'</div><h3>'+escape(p.title)+'</h3><p>'+escape(p.summary)+'</p></div><span class="go" aria-hidden="true">→</span></a>'
  }).join('')||'<p>暂时没有文章。</p>'
}
function xml(posts,c,map){
  const base='https://fwblog.de5.net',url=p=>base+pathFor(p)
  const root='<?xml version="1.0" encoding="UTF-8"?>'
  if(map)return root+'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/','/posts/','/links/','/ds-clock/',...posts.map(pathFor)].map(p=>'<url><loc>'+base+p+'</loc></url>').join('')+'</urlset>'
  return root+'<feed xmlns="http://www.w3.org/2005/Atom"><id>'+base+'/</id><title>'+escape(c.site)+'</title><author><name>'+escape(c.brand)+'</name></author><link href="'+base+'/"/><link rel="self" href="'+base+'/feed.xml"/><updated>'+(posts[0]?.date||'2026-01-01')+'T00:00:00+08:00</updated>'+posts.map(p=>'<entry><id>'+url(p)+'</id><title>'+escape(p.title)+'</title><link href="'+url(p)+'"/><updated>'+p.date+'T00:00:00+08:00</updated><summary>'+escape(p.summary)+'</summary></entry>').join('')+'</feed>'
}
const links=s=>s.split('\n').map(line=>line.split('|').map(x=>x.trim()))
const lockedForm='<form id="studioReader"><label>这篇文章需要阅读密码<input required type="password" autocomplete="off" maxlength="128" placeholder="阅读密码"></label><button>解锁阅读</button><p role="status"></p></form><script src="/assets/js/unlock.js" defer></script>'
async function publicPage(req,env,path,{posts,config:c,post}){
  const url=new URL(req.url),archive=path==='/posts/',home=path==='/'
  if(path==='/sitemap.xml'||path==='/feed.xml'){
    if(!c.rss&&path==='/feed.xml')return new Response('订阅已关闭',{status:404,headers:noStore})
    return new Response(xml(posts,c,path==='/sitemap.xml'),{headers:{...noStore,'Content-Type':'application/xml;charset=utf-8'}})
  }
  // The existing article layout supplies navigation, comments and typography.
  const source=post&&!post.original&&!post.special?'/guitar-tab-share-site/':path
  const template=await env.ASSETS.fetch(new URL(source,url).href)
  if(!template.ok||!template.headers.get('Content-Type')?.includes('text/html'))return template
  const re=new HTMLRewriter()
  const on=(sel,element)=>re.on(sel,{element})
  const html=(sel,s)=>on(sel,e=>e.setInnerContent(s,{html:true}))
  const text=(sel,s)=>on(sel,e=>e.setInnerContent(escape(s),{html:true}))
  const hide=sel=>on(sel,e=>e.setAttribute('hidden',''))
  const remove=sel=>on(sel,e=>e.remove())
  const attr=(sel,k,v)=>on(sel,e=>e.setAttribute(k,v))
  if(post||home||archive){
    const title=post?.title||(archive?'文章归档':'')
    text('title',(title?title+' · ':'')+c.site)
    attr('meta[name="description"]','content',post?.summary||c.bio)
    attr('meta[property="og:title"]','content',title||c.site)
    attr('link[rel="canonical"]','href','https://fwblog.de5.net'+path)
  }
  html('.brand',escape(c.brand)+'<span>.</span>')
  attr('.brand','aria-label',c.brand+' 的博客首页')
  html('.bar nav',links(c.nav).map(([t,u])=>'<a href="'+escape(u)+'"'+(u===path?' aria-current="page"':'')+'>'+escape(t)+(u.startsWith('https:')?' ↗':'')+'</a>').join(''))
  attr('a[href^="mailto:"]','href','mailto:'+c.email)
  attr('.foot a[href^="https://github.com/"]','href',c.github)
  text('.foot > span','© 2026–'+new Date().getUTCFullYear()+' '+c.brand)
  if(!c.greeting)hide('.hello')
  if(!c.search){hide('#find');hide('#finder');attr('#find','disabled','')}
  if(!c.rss){remove('.foot a[href="/feed.xml"]');remove('link[rel="alternate"]')}
  if(!c.wall){hide('#field');hide('.viewTools')}
  if(!c.petals){hide('#petalToggle');hide('#field i')}
  on('head',e=>e.append('<style>:root{--accent:'+c.accent+'}[data-theme=dark]{--accent:'+c.night+'}.reading .prose:not(.large){font-size:'+c.fontsize+'px}.prose img{max-width:100%;height:auto}.prose table{display:block;overflow:auto}.prose td,.prose th{border:1px solid var(--line);padding:6px 12px}#studioReader{padding:24px;border:1px solid var(--line);border-radius:18px}#studioReader input,#studioReader button{margin:8px;padding:9px;border:1px solid var(--line);border-radius:9px;background:var(--paper);color:var(--ink)}.bulletin{padding:10px 18px;border-radius:12px;background:var(--bar);margin-bottom:16px;overflow-wrap:anywhere}'+(!c.petals?'#field i{display:none!important}':'')+(!c.wall?'.opening,.opening .dateline{color:var(--ink)}.opening:before{display:none}':'')+'</style>',{html:true}))
  if(home){
    html('.opening h1',escape(c.heading)+'<span>。</span>')
    if(c.bio!=='你好，我是 fw。这里记着我写的代码、折腾过的工具，还有偶尔弹的吉他。')text('.opening p',c.bio)
    if(c.notice)on('.columns',e=>e.before('<div class="bulletin">'+escape(c.notice)+'</div>',{html:true}))
    text('.section-title h2',c.latest);text('aside h2.section-title',c.sidebar)
    if(!c.mascot)remove('.postWitch')
    if(c.links!=='吉他谱站 | https://fwjita.de5.net/ | 找谱、调音、跟练\n网站导航 | /links/ | 常用工具与资源\nDeepSeek 时钟 | /ds-clock/ | 查看峰谷时段\nRSS 订阅 | /feed.xml | 用阅读器订阅新文章'||!c.rss){
      remove('aside .shortcut')
      on('aside h2.section-title',e=>e.after(links(c.links).filter(([,u])=>c.rss||u!=='/feed.xml').map(([t,u,d])=>'<a class="shortcut" href="'+escape(u)+'"><i>✦</i><div>'+escape(t)+'<p>'+escape(d)+'</p></div>↗</a>').join(''),{html:true}))
    }
    html('#postRows',rows([...posts].sort((a,b)=>Number(b.pin)-Number(a.pin)).slice(0,c.limit),false))
  }
  if(archive){
    text('.heading small','ARCHIVE / '+posts.length+' 篇')
    html('#postRows',rows(posts,true))
  }
  if(post){
    text('article h1',post.title)
    text('article .meta time',post.date.replaceAll('-','.'))
    text('article .meta span',post.topic)
    if(!post.original)html('.prose',post.locked?lockedForm:post.html)
    const i=posts.findIndex(p=>p.slug===post.slug),older=posts[i+1],newer=posts[i-1]
    html('.neighbors',(older?'<a href="'+pathFor(older)+'">← '+escape(older.title)+'</a>':'')+(newer?'<a href="'+pathFor(newer)+'">'+escape(newer.title)+' →</a>':''))
    if(!post.comments||!c.comments)remove('#giscus-comments')
  }
  const response=re.transform(template)
  const headers=new Headers(response.headers)
  for(const h of ['etag','last-modified','content-length','content-encoding'])headers.delete(h)
  headers.set('cache-control','no-store')
  return new Response(response.body,{headers})
}
export async function serveBlog(req,env){
  const u=new URL(req.url),path=u.pathname
  if(path==='/admin')return Response.redirect(u.origin+'/admin/',302)
  if(/^\/(?:assets|admin)\//.test(path))return env.ASSETS.fetch(req)
  const db=env.STUDIO.getByName('journal')
  const session=req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-fwstudio=([a-f0-9]{48})(?:;|$)/)?.[1]||''
  if(path.startsWith('/api/')){
    if(!path.startsWith('/api/studio/')||req.method!=='POST'||req.headers.get('Origin')!==u.origin||!req.headers.get('content-type')?.startsWith('application/json'))return Response.json({error:'无效请求'},{status:403,headers:noStore})
    const action=path.slice(12)
    if(Number(req.headers.get('content-length'))>2000000)return new Response(null,{status:413})
    const input=await req.json().catch(()=>null)
    if(!input||typeof input!=='object')return Response.json({error:'格式错误'},{status:400,headers:noStore})
    const result=await db.action(action,input,session,req.headers.get('cf-connecting-ip')||'local')
    const headers=new Headers(noStore)
    if(result.token||(!result.error&&['logout','password'].includes(action))){
      headers.set('Set-Cookie',cookie+'='+(result.token||'')+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+(result.token?43200:0))
      delete result.token
    }
    return Response.json(result,{status:result.status||200,headers})
  }
  if(path.startsWith('/media/')){
    const img=/^\/media\/[a-f0-9]{48}$/.test(path)&&await db.image(path.slice(7),session)
    return img?new Response(img.data,{headers:{...noStore,'Content-Type':img.mime}}):new Response(null,{status:404,headers:noStore})
  }
  if(path==='/notes.json')return Response.json(await db.page('',true),{headers:noStore})
  const normalized=path.replace(/\/index\.html$/,'/').replace(/^\/([a-z0-9-]+)(?:\.html)?$/,'/$1/')
  if(!/^\/(?:[a-z0-9-]+\/|sitemap\.xml|feed\.xml)?$/.test(normalized))return env.ASSETS.fetch(req)
  const state=await db.page(normalized.split('/')[1])
  if(state.missing)return new Response('文章已下线',{status:404,headers:noStore})
  if(state.post&&path!==normalized)return Response.redirect(u.origin+normalized,302)
  return publicPage(req,env,normalized,state)
}
