'use strict';
const $ = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const save = (k,v) => {try {localStorage.setItem(k,v)}catch{}};
const root=document.documentElement;
$('#theme').onclick=()=>{
  root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';
  save('journal-theme',root.dataset.theme);
};
let posts;
const dialog=$('#finder');
async function find(){
  dialog.showModal();
  $('#query').focus();
  if(!posts){
    $('#results').textContent='正在载入文章…';
    try{
      const response=await fetch('/notes.json');
      if(!response.ok)throw Error();
      posts=await response.json();
    }catch{
      $('#results').textContent='文章索引未能载入，请稍后重试。';
      return;
    }
  }
  search();
}
function search(){
  if(!posts)return;
  const words=$('#query').value.toLowerCase().trim().split(/\s+/);
  const found=posts.filter(p=>words.every(w=>[p.title,p.topic,p.tags,p.text].join(' ').toLowerCase().includes(w)));
  $('#results').replaceChildren(...found.map(p=>{
    const a=document.createElement('a');
    a.href=p.url;
    a.textContent=p.title;
    return a;
  }));
  if(!found.length)$('#results').textContent='没有相关内容，换个关键词试试。';
}
$('#find').onclick=find;
$('#dismiss').onclick=()=>dialog.close();
$('#query').oninput=search;
dialog.onclick=e=>{
  const r=dialog.getBoundingClientRect();
  if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)dialog.close();
};
document.addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();find()}
});
if($('#filter')){
  const filter=()=>{
    let total=0;
    const term=$('#filter').value.trim().toLowerCase();
    for(const section of all('.cat-section')){
      let count=0;
      const category=section.querySelector('h2').textContent;
      for(const item of section.querySelectorAll('.link-card')){
        item.hidden=!(category+item.textContent+item.hostname).toLowerCase().includes(term);
        if(!item.hidden)count++;
      }
      section.hidden=!count;
      section.querySelector('.cat-section__count').textContent=count+' 个';
      const link=$('a[href="#'+section.id+'"]');
      if(link)link.hidden=!count;
      total+=count;
    }
    $('#matches').textContent=total?'共 '+total+' 个网站':'没有匹配的网站';
  };
  $('#filter').oninput=filter;
  filter();
}
if($('.prose')){
  const toc=$('#toc');
  for(const h of all('.prose h2,.prose h3')){
    if(!h.id)h.id='section-'+toc.childElementCount;
    const a=document.createElement('a');
    a.href='#'+encodeURIComponent(h.id);
    a.textContent=h.textContent;
    toc.append(a);
  }
  toc.hidden=toc.childElementCount<3;
  const progress=()=>$('#progress').value=scrollY/Math.max(1,$('.prose').getBoundingClientRect().bottom+scrollY-innerHeight);
  addEventListener('scroll',progress,{passive:true});
  addEventListener('resize',progress);
  progress();
  try{$('.prose').classList.toggle('large',localStorage.getItem('large')==='true')}catch{}
  $('#fontsize').onclick=()=>save('large',$('.prose').classList.toggle('large'));
  async function copy(btn,text){
    const label=btn.textContent;
    try{await navigator.clipboard.writeText(text);btn.textContent='已复制'}catch{btn.textContent='请手动复制'}
    setTimeout(()=>btn.textContent=label,1600);
  }
  $('#copy').onclick=()=>copy($('#copy'),location.href);
  all('.prose pre').forEach(pre=>{
    const btn=document.createElement('button');
    btn.className='copy-code';
    btn.textContent='复制代码';
    btn.onclick=()=>copy(btn,pre.innerText);
    pre.before(btn);
  });
}
