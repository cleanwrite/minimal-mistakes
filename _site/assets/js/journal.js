'use strict';
const $ = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const save = (k,v) => {try {localStorage.setItem(k,v)}catch{}};
// Follow the visitor's calendar day, including after sleep or a midnight rollover.
// ChineseLunisolarCalendar, years 1999–2099. Bits 0–12 mark 30-day months,
// 13–16 give the leap month's index and 17+ the new year offset from Jan 1.
const lunarYears=[
  0x5c0749,0x460693,0x2eb52b,0x54052b,0x3e0a5b,0x2a755a,0x4e056a,0x391b55,0x600ba4,0x4a0b49,
  0x32da93,0x580a95,0x42052d,0x2caaad,0x500ab5,0x3d55aa,0x6205d2,0x4c0da5,0x36fd4a,0x5c0d4a,
  0x460c95,0x30b52e,0x540556,0x3e0ab5,0x2a75b2,0x5006d2,0x38eea5,0x5e0725,0x48064b,0x32cc97,
  0x560cab,0x42055a,0x2c8ad6,0x520b69,0x3d9752,0x620b52,0x4c0b25,0x36fa4b,0x5a0a4b,0x4404ab,
  0x2ec55b,0x5405ad,0x3e0b6a,0x2a7b52,0x500d92,0x3b1d25,0x5e0d25,0x480a55,0x32d4ad,0x5804b6,
  0x4005b5,0x2c8daa,0x520ec9,0x3f3e92,0x620e92,0x4c0d26,0x36ea56,0x5a0a57,0x4404d6,0x2ea6d5,
  0x540755,0x400749,0x288e93,0x4e0693,0x39152b,0x5e052b,0x460a5b,0x32d55a,0x58056a,0x420b65,
  0x2cb74a,0x520b4a,0x3d3a95,0x620a95,0x4a052d,0x34eaad,0x5a0ab5,0x4605aa,0x2eaba5,0x540da5,
  0x400d4a,0x2a9c95,0x4e0c96,0x39194e,0x5e0556,0x480ab5,0x32d5b2,0x5806d2,0x420ea5,0x2eae4a,
  0x50064b,0x3b2c97,0x6004ab,0x4a055b,0x34ead6,0x5a0b6a,0x460752,0x30b725,0x540b25,0x3e0a8b,
  0x28749b
];
function lunarKey(date){
  let year=date.getFullYear();
  const localDay=Date.UTC(year,date.getMonth(),date.getDate());
  for(;year>=1999&&year<=2099;year--){
    const code=lunarYears[year-1999],leap=(code>>13)&15;
    let days=(localDay-Date.UTC(year,0,1))/86400000-(code>>17);
    if(days===-1)return 'eve';
    if(days<0)continue;
    for(let i=1;i<=(leap?13:12);i++){
      const length=29+((code>>(i-1))&1);
      if(days<length){
        if(i===leap)return '';
        return (leap&&i>leap?i-1:i)+'-'+(days+1);
      }
      days-=length;
    }
    break;
  }
  return '';
}
function greetingFor(date){
  const month=date.getMonth()+1,day=date.getDate(),week=date.getDay();
  const fixed={
    '1-1':'元旦快乐，愿新岁顺意！','2-14':'情人节快乐！','3-8':'妇女节快乐！',
    '4-1':'愚人节快乐！','5-1':'劳动节快乐！','5-4':'青年节快乐！','6-1':'儿童节快乐！',
    '7-1':'建党节快乐！','8-1':'建军节快乐！','9-10':'教师节快乐！',
    '10-31':'万圣节快乐！','12-24':'平安夜，愿你平安。','12-25':'圣诞快乐！','12-31':'岁末愉快，明年见！'
  };
  const lunar={
    '1-1':'春节快乐，万事顺意！','1-15':'元宵快乐，阖家团圆！','5-5':'端午安康！',
    '7-7':'七夕快乐！','8-15':'中秋快乐，花好月圆！','9-9':'重阳安康！','12-8':'腊八快乐！'
  };
  const today=lunarKey(date);
  if(lunar[today])return lunar[today];
  if(today==='eve')return '除夕快乐，团圆美满！';
  if(/^1-[2-7]$/.test(today))return '新春快乐，万事顺意！';
  const y=date.getFullYear()%100;
  if(month===4&&date.getFullYear()>=2001&&date.getFullYear()<=2099&&day===Math.floor(y*.2422+4.81)-Math.floor(y/4))return '清明，愿你平安顺遂。';
  if(month===10&&day<=7)return '祝你国庆快乐！';
  if(fixed[month+'-'+day])return fixed[month+'-'+day];
  return week===0||week===6?'祝你周末愉快！':['','新的一周，工作顺利！','周二，愿你事事顺心。','周三，记得歇一歇。','周四，祝你今天顺利！','周五，祝你有个好心情！'][week];
}
function updateGreeting(){
  const now=new Date();
  $('#holidayGreeting').textContent=greetingFor(now);
  const date=$('#journalDate');
  if(date)date.textContent=(now.getMonth()+1)+' 月 '+now.getDate()+' 日　星期'+'日一二三四五六'[now.getDay()];
}
updateGreeting();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateGreeting()});
window.addEventListener('pageshow',updateGreeting);
function nextGreeting(){
  const now=new Date();
  setTimeout(()=>{updateGreeting();nextGreeting()},new Date(now.getFullYear(),now.getMonth(),now.getDate()+1)-now+100);
}
nextGreeting();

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

if($('#seeField')){
  const full=$('#landscape');
  $('#seeField').onclick=()=>{
    const img=full.querySelector('img');
    if(!img.hasAttribute('src'))img.src='/assets/images/wall.webp';
    full.showModal();
  };
  full.querySelector('button').onclick=()=>full.close();
  const toggle=$('#petalToggle');
  function wind(off){
    document.documentElement.classList.toggle('still',off);
    toggle.setAttribute('aria-pressed',String(!off));
    toggle.querySelector('span').textContent=off?'花瓣关':'花瓣开';
  }
  let off=false;
  try{off=localStorage.getItem('fw-still')==='1'}catch{}
  wind(off);
  toggle.onclick=()=>{off=!off;wind(off);save('fw-still',off?'1':'0')};
  [6,17,30,41,59,69,78,89,98,105].forEach((x,i)=>{
    const petal=document.createElement('i');
    petal.style.cssText='--left:'+x+'%;--delay:-'+(i*7%19)+'s;--time:'+(14+i*3%8)+'s';
    $('#field').append(petal);
  });
}
