import {EditorView,basicSetup} from 'codemirror'
import {EditorState} from '@codemirror/state'
import {keymap} from '@codemirror/view'
import {markdown} from '@codemirror/lang-markdown'
import {oneDark} from '@codemirror/theme-one-dark'
import {undo,redo,indentWithTab} from '@codemirror/commands'
import {openSearchPanel} from '@codemirror/search'
import {render} from './md.mjs'

const $=id=>document.getElementById(id)
const make=(tag,value,cls='')=>{const el=document.createElement(tag);el.textContent=value;el.className=cls;return el}
const click=(id,fn)=>$(id).onclick=fn
const time=t=>new Date(t).toLocaleString('zh-CN',{hour12:false})
let state,current,editor,active='library',tab='全部',flashTimer,autosave,previewTimer,busy=false,modified=false,settingDirty=false,serial=0
const say=text=>{clearTimeout(flashTimer);$('toast').hidden=false;$('toast').textContent=text;flashTimer=setTimeout(()=>$('toast').hidden=true,4300)}
async function api(name,input={}){
  const response=await fetch('/api/studio/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})
  const result=await response.json().catch(()=>({error:'服务器未响应，请重试'}))
  if(!response.ok){
    if(response.status===401){$('gate').hidden=false;$('studio').hidden=true}
    throw Error(result.error||'操作失败')
  }
  return result
}
window.addEventListener('unhandledrejection',e=>{e.preventDefault();say(e.reason.message||'操作失败')})
const fields=['title','date','topic','tags','summary','comments','pin','locked']
const read=el=>el.type==='checkbox'?el.checked:el.value
const write=(el,v)=>{if(el.type==='checkbox')el.checked=!!v;else el.value=v??''}
const mode=()=>{
  $('preview').hidden=$('mode').value==='write';$('editor').hidden=$('mode').value==='preview'
  if(editor)editor.requestMeasure()
}
function showDrive(){
  const {url='',code=''}=state.bookmark||{}
  $('drive').hidden=!url;$('driveOpen').href=url
  $('copyDrive').hidden=!code;$('copyDrive').textContent='复制提取码 · '+code
  $('driveUrl').value=url;$('driveCode').value=code
}
click('copyDrive',async()=>{
  try{await navigator.clipboard.writeText(state.bookmark.code);say('已复制提取码')}
  catch{say('提取码为 '+state.bookmark.code)}
})
$('driveForm').onsubmit=async e=>{
  e.preventDefault()
  const data=await api('bookmark',{url:$('driveUrl').value,code:$('driveCode').value})
  state.bookmark=data.bookmark;showDrive();say('网盘入口已更新')
}
function fillSettings(){
  showDrive()
  for(const [k,v] of Object.entries(state.settings)){
    let el=$('config').elements.namedItem(k)
    if(el)write(el,v)
  }
  $('initial').hidden=!state.initial
  settingDirty=false
}
function loggedIn(){
  $('gate').hidden=true;$('studio').hidden=false;$('password').value=''
  fillSettings();show(active)
}
$('login').onsubmit=async e=>{
  e.preventDefault()
  const btn=e.target.querySelector('button');btn.disabled=true
  try{await api('login',{password:$('password').value});state=await api('state');loggedIn()}
  finally{btn.disabled=false}
}
const controls={greeting:'日期祝福',petals:'花瓣动效',wall:'花田背景',mascot:'魔理沙信箱',comments:'评论',search:'站内搜索',rss:'RSS 订阅'}
for(const [key,name] of Object.entries(controls)){
  const label=make('label',''),el=document.createElement('input')
  el.type='checkbox';el.name=key;label.append(el,' '+name);$('toggles').append(label)
}
$('config').oninput=()=>settingDirty=true
$('config').onsubmit=async e=>{
  e.preventDefault()
  const settings=Object.fromEntries([...e.target.elements].filter(x=>x.name).map(x=>[x.name,read(x)]))
  const res=await api('settings',{settings,version:state.version})
  Object.assign(state,res);fillSettings();say('站点设置已生效')
}
$('security').onsubmit=async e=>{
  e.preventDefault()
  if(settingDirty)return say('请先保存站点设置')
  if($('next').value!==$('confirm').value)return say('两次密码不一致')
  await api('password',{password:$('old').value,next:$('next').value})
  location.reload()
}
const download=(name,text)=>{
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
  const a=make('a','');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
click('backup',async()=>{if(confirm('导出文件含未公开内容，请只保存到自己的设备。继续吗？'))download('fw-backup.json',JSON.stringify(await api('export'),null,2))})
const filters={'全部':p=>!p.trash,'已发布':p=>!p.trash&&p.published,'草稿':p=>!p.trash&&p.dirty,'回收站':p=>p.trash}
function listing(){
  const posts=state.posts,topic=$('topicFilter').value
  $('tabs').replaceChildren()
  for(const [label,test] of Object.entries(filters)){
    const btn=make('button',label+' '+posts.filter(test).length,tab===label?'active':'')
    btn.onclick=()=>{tab=label;listing()};$('tabs').append(btn)
  }
  const topics=[...new Set(posts.map(p=>p.topic))]
  $('topicFilter').replaceChildren(new Option('全部栏目',''),...topics.map(t=>new Option(t,t)))
  $('topics').replaceChildren(...topics.map(t=>new Option(t,t)))
  if(topics.includes(topic))$('topicFilter').value=topic
  $('list').replaceChildren()
  const q=$('query').value.toLowerCase()
  for(const p of posts.filter(filters[tab]).filter(p=>[p.title,p.slug,p.tags,p.topic].join(' ').toLowerCase().includes(q)&&(!$('topicFilter').value||$('topicFilter').value===p.topic))){
    const item=make('div','','entry'),desc=make('div','','caption'),actions=make('div','','actions')
    desc.append(make('b',p.title||'未命名草稿'),make('p',[p.date,p.topic,'/'+p.slug+'/',p.pin?'置顶':'',p.locked||p.special?'含加锁内容':''].filter(Boolean).join('　')))
    const add=(label,fn)=>{const b=make('button',label);b.onclick=fn;actions.append(b)}
    if(!p.trash)add('编辑',()=>edit(p.slug))
    if(p.published){
      const a=make('a','查看 ↗');a.href='/'+p.slug+'/';a.target='_blank';a.rel='noopener';actions.append(a)
      add('撤回',()=>change(p,'unpublish','撤回后，文章将从博客下线。保留草稿并继续吗？'))
    }
    if(p.trash)add('恢复为草稿',()=>change(p,'restore','确认恢复到草稿箱？'))
    else add('删除',()=>change(p,'trash','将这篇文章移到回收站？可稍后恢复。'))
    item.append(desc,make('span',p.trash?'回收站':p.published?(p.dirty?'已发布 · 有修改':'已发布'):'草稿','chip'),actions)
    $('list').append(item)
  }
  if(!$('list').childElementCount)$('list').append(make('div','这里还没有匹配的文章。','entry'))
}
async function change(p,action,msg){
  if(!confirm(msg))return
  state.posts=(await api(action,{slug:p.slug,rev:p.rev})).posts;listing();say('文章状态已更新')
}
function show(page){
  active=page
  for(const id of ['library','writer','settings','logs'])$(id).hidden=id!==page
  for(const [name,id] of Object.entries({home:'library',options:'settings',activity:'logs'}))$(name).classList.toggle('active',page===id)
  if(page==='library')listing()
  if(page==='logs')$('logRows').replaceChildren(...state.logs.map(log=>make('div',time(log.created)+'　'+log.action+'　'+log.target,'entry')))
  window.scrollTo(0,0)
}
async function leave(){
  if(busy){say('正在保存，请稍候');return false}
  if(modified&&!await save(false,true))return false
  if(settingDirty&&!confirm('离开将放弃尚未保存的设置，继续吗？'))return false
  if(settingDirty)fillSettings()
  if(document.fullscreenElement)await document.exitFullscreen()
  return true
}
for(const [name,id] of Object.entries({home:'library',back:'library',options:'settings',activity:'logs'})){
  click(name,async()=>{if(await leave()){state=await api('state');fillSettings();show(id)}})
}
click('logout',async()=>{if(await leave()){await api('logout');location.reload()}})
$('query').oninput=listing;$('topicFilter').onchange=listing
window.onbeforeunload=e=>{if(modified||busy||settingDirty){e.preventDefault();e.returnValue=''}}
function preview(){
  const body=editor.state.doc.toString()
  $('preview').innerHTML=render(body)
  $('preview').prepend(make('h1',$('title').value||'未命名文章'))
  $('count').textContent=body.replace(/\s/g,'').length+' 字 · '+Math.max(1,Math.ceil(body.length/400))+' 分钟'
}
function mark(){
  modified=true;serial++;$('saveState').textContent=current.rev?'尚未保存':'20 秒后自动保存 · 网址可在首次保存前设置'
  clearTimeout(autosave);clearTimeout(previewTimer);previewTimer=setTimeout(preview,180)
  autosave=setTimeout(()=>save(),current.rev?3000:20000)
}
function setDoc(doc){
  for(const k of fields)write($(k),k==='tags'?doc.tags.join('，'):doc[k])
  $('readBox').hidden=!doc.locked;$('readPassword').value=''
  $('locked').disabled=!!doc.special
  $('special').textContent=doc.special==='guide'?'这篇指南由独立阅读服务提供。可修改列表信息，正文和密码保留原有设置。':doc.special?'保留原有附加内容和邀请码验证。':doc.locked?'标题和摘要仍会公开。':''
  editor.setState(EditorState.create({doc:doc.body,extensions:[basicSetup,markdown(),EditorView.lineWrapping,
    keymap.of([indentWithTab,{key:'Mod-b',run:()=>wrap('**','**')},{key:'Mod-i',run:()=>wrap('*','*')}]),
    EditorState.readOnly.of(doc.special==='guide'),EditorView.editable.of(doc.special!=='guide'),
    EditorView.updateListener.of(update=>{if(update.docChanged)mark()}),
    ...(matchMedia('(prefers-color-scheme: dark)').matches?[oneDark]:[])]}))
  preview()
}
async function edit(slug){
  current=slug?await api('get',{slug}):{rev:0,history:[],doc:{title:'',topic:'',summary:'',date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()),body:'',tags:[],comments:true}}
  modified=false;clearTimeout(autosave)
  $('slug').value=slug||'';$('slug').disabled=!!slug
  $('versions').replaceChildren(...current.history.map(h=>new Option(time(h.created)+' · '+h.action,h.id)))
  $('revert').disabled=!current.history.length
  $('saveState').textContent=slug?'已载入 · 版本 '+current.rev:'新草稿'
  $('props').hidden=innerWidth<=1000;$('mode').value=innerWidth<830?'write':'split'
  show('writer');mode()
  if(!editor){
    editor=new EditorView({parent:$('editor')})
    editor.scrollDOM.addEventListener('scroll',()=>{
      const a=editor.scrollDOM,b=$('preview')
      b.scrollTop=a.scrollTop*(b.scrollHeight-b.clientHeight)/Math.max(1,a.scrollHeight-a.clientHeight)
    })
  }
  setDoc(current.doc);$('title').focus()
}
click('new',()=>edit())
click('details',()=>{$('props').hidden=!$('props').hidden})
click('closeProps',()=>$('props').hidden=true)
$('mode').onchange=mode
for(const k of [...fields,'readPassword','slug'])$(k).oninput=()=>{
  $('readBox').hidden=!$('locked').checked
  if(k==='locked')$('special').textContent=$('locked').checked?'标题和摘要仍会公开。请勿上传私密图片。':''
  mark()
}
click('revert',async()=>{
  if(busy||!confirm('把此版本载入为草稿？当前未保存的编辑将被替换，线上文章保持原样。'))return
  const {doc}=await api('history',{slug:$('slug').value,id:Number($('versions').value)})
  setDoc(doc);mark()
})
async function save(publish=false,manual=false){
  if(busy)return false
  if(!manual&&(!modified||$('locked').checked&&!current.doc.locked&&!$('readPassword').value)){
    if(modified)$('saveState').textContent='请先在发布设置里输入阅读密码'
    return false
  }
  clearTimeout(autosave)
  let slug=$('slug').value.trim()
  if(!slug)slug='note-'+Date.now().toString(36)
  if(!/^[a-z0-9][a-z0-9-]{0,68}$/.test(slug)){$('props').hidden=false;say('请检查网址标识');return false}
  const doc=Object.fromEntries(fields.map(k=>[k,read($(k))]))
  doc.tags=doc.tags.split(/[,，]/).map(t=>t.trim()).filter(Boolean);doc.body=editor.state.doc.toString()
  if(publish&&!confirm('发布到 /'+slug+'/ ？'+(doc.locked?'标题和摘要公开，正文需要密码。':'确认正文和附件可以公开。')))return false
  const snapshot=serial
  busy=true;$('saveState').textContent='保存中…';$('save').disabled=$('publish').disabled=$('slug').disabled=true
  try{
    const r=await api(publish?'publish':'save',{slug,rev:current.rev,doc,manual,readPassword:$('readPassword').value})
    $('slug').value=slug;state.posts=r.posts;current.rev=r.rev;current.doc=doc
    if(snapshot===serial){
      modified=false;$('readPassword').value=''
      $('saveState').textContent=(publish?'已发布 · ':'草稿已保存 · ')+new Date().toLocaleTimeString()
    }else{clearTimeout(autosave);autosave=setTimeout(()=>save(),2500)}
    if(publish)say('已发布到 /'+slug+'/')
    if(manual){const latest=await api('get',{slug});$('versions').replaceChildren(...latest.history.map(h=>new Option(time(h.created)+' · '+h.action,h.id)));$('revert').disabled=!latest.history.length}
    return !modified
  }catch(e){say(e.message);$('saveState').textContent='保存失败，请重试';return false}
  finally{busy=false;$('save').disabled=$('publish').disabled=false;$('slug').disabled=!!current.rev}
}
click('save',()=>save(false,true));click('publish',()=>save(true,true))
document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'&&!$('studio').hidden){
    e.preventDefault()
    if(active==='writer')save(false,true)
    if(active==='settings')$('config').requestSubmit()
  }
})
function wrap(before,after='',hint='文字'){
  if(editor.state.readOnly)return true
  if($('editor').hidden){$('mode').value='write';mode()}
  const {from,to}=editor.state.selection.main
  const selected=editor.state.sliceDoc(from,to)||hint
  editor.dispatch({changes:{from,to,insert:before+selected+after},selection:{anchor:from+before.length,head:from+before.length+selected.length},scrollIntoView:true})
  editor.focus();return true
}
function tool(title,fn,desc=title){
  const b=make('button',title);b.title=desc;b.setAttribute('aria-label',desc);b.onclick=fn;$('tools').append(b)
}
tool('↶',()=>undo(editor),'撤销');tool('↷',()=>redo(editor),'重做')
const code=String.fromCharCode(96)
for(const [label,left,right='',hint='文字',desc] of [
  ['H1','# ','','一级标题'],['H2','## ','','二级标题'],['H3','### ','','三级标题'],['B','**','**','粗体','粗体 Ctrl+B'],['I','*','*','斜体','斜体 Ctrl+I'],
  ['删除线','~~','~~'],['高亮','==','=='],['引用','\n> '],['列表','\n- '],['编号','\n1. '],['任务','\n- [ ] '],
  ['链接','[','](https://)','链接名称'],['图片','![','](https://)','图片说明'],['行内代码',code,code,'代码'],
  ['代码块','\n'+code.repeat(3)+'js\n','\n'+code.repeat(3)+'\n','代码'],['表格','\n| 标题 | 标题 |\n| --- | --- |\n| ',' | 内容 |\n','内容'],
  ['脚注','[^1]\n\n[^1]: '],['分隔线','\n\n---\n\n','',''],['上标','^','^'],['下标','~','~']
])tool(label,()=>wrap(left,right,hint),desc)
tool('上传图片',()=>$('picture').click());tool('查找替换',()=>openSearchPanel(editor))
click('import',()=>$('mdFile').click())
$('mdFile').onchange=async e=>{
  const f=e.target.files[0];e.target.value=''
  if(!f||editor.state.readOnly)return
  if(f.size>450000)return say('Markdown 文件请控制在 450 KB 内')
  if(editor.state.doc.length&&!confirm('用导入的文件替换当前正文？'))return
  editor.dispatch({changes:{from:0,to:editor.state.doc.length,insert:await f.text()}})
  if(!$('title').value)$('title').value=f.name.replace(/\.[^.]*$/,'')
}
click('download',()=>download(($('slug').value||'draft')+'.md',editor.state.doc.toString()))
click('full',async()=>{if(document.fullscreenElement)await document.exitFullscreen();else if($('writer').requestFullscreen)await $('writer').requestFullscreen();else say('此设备请使用专注写作')})
async function upload(f){
  if(!f||editor.state.readOnly)return
  if($('locked').checked)return say('本机上传仅用于公开文章')
  if(f.size>20000000)return say('请选择小于 20 MB 的图片')
  const target=current
  const im=await createImageBitmap(f),ratio=Math.min(1,1920/Math.max(im.width,im.height))
  const canvas=document.createElement('canvas');canvas.width=im.width*ratio;canvas.height=im.height*ratio
  canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);im.close()
  const data=canvas.toDataURL('image/webp',.84).split(',')[1]
  if(data.length>1900000)return say('压缩后仍超过 1.35 MB，请缩小图片')
  const {url}=await api('upload',{mime:'image/webp',data})
  if(current===target&&active==='writer')wrap('![',']('+url+')','图片说明')
}
$('picture').onchange=e=>{const file=e.target.files[0];e.target.value='';return upload(file)}
for(const event of ['paste','drop'])$('editor').addEventListener(event,e=>{
  const f=(e.clipboardData||e.dataTransfer).files[0]
  if(f?.type.startsWith('image/')){e.preventDefault();e.stopPropagation();upload(f)}
},true)
api('state').then(data=>{state=data;loggedIn()}).catch(e=>{if(e.message!=='请登录写作台')say(e.message)})
