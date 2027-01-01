(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const form=$('keyForm'), input=$('guideInput'), note=$('lockNote'), article=$('articleBody');
  const links=[];
  let pending;
  function resource(encoded,type){
    const bytes=Uint8Array.from(atob(encoded),letter=>letter.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([bytes],{type}));
    links.push(url);
    return url;
  }
  function lock(){
    pending?.abort();pending=null;
    for(const url of links)URL.revokeObjectURL(url);
    links.length=0;
    article.replaceChildren();
    input.value=note.textContent='';
    form.hidden=false;
    form.querySelector('button').disabled=false;
    $('lockAgain').hidden=true;
    $('toc').hidden=true;
    $('toc').querySelectorAll('a').forEach(a=>a.remove());
  }
  $('lockAgain').onclick=()=>{lock();input.focus()};
  window.addEventListener('pagehide',lock);
  form.onsubmit=async e=>{
    e.preventDefault();
    if(pending)return;
    const request=pending=new AbortController();
    const timeout=setTimeout(()=>request.abort(),25000);
    const submit=form.querySelector('button');
    submit.disabled=true;
    note.textContent='正在验证…';
    try{
      const res=await fetch('https://fw-handbook-public.pages.dev/api/read',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:input.value}),cache:'no-store',signal:request.signal});
      if(pending!==request)return;
      if(res.status===403){note.textContent='密码不正确，请重新输入。';input.value='';input.focus();return}
      if(!res.ok)throw Error();
      const data=await res.json();
      if(pending!==request)return;
      if(!data.body||data.photos.length!==4||data.urls.length!==2)throw Error();
      const template=document.createElement('template');
      template.innerHTML=data.body;
      const content=template.content;
      const lookup=selector=>content.querySelector(selector);
      const box=lookup('#guide-items');
      box.replaceChildren();
      data.urls.forEach((url,i)=>{
        if(new URL(url).protocol!=='https:')throw Error();
        const row=document.createElement('div'),a=document.createElement('a'),button=document.createElement('button');
        row.className='address';a.href=url;a.rel='noreferrer';a.textContent=url;button.type='button';button.textContent='复制';
        const label=i?'订阅二 · CFnew 备用':'订阅一 · 主订阅';
        button.setAttribute('aria-label','复制'+label);
        row.append(a,button);box.append(label,row);
      });
      const pdf=lookup('#handbook');
      pdf.href=resource(data.pdf,'application/pdf');pdf.download='V2rayN-help.pdf';
      content.querySelectorAll('.phone-steps img').forEach((img,i)=>{
        const url=resource(data.photos[i],i===0?'image/png':'image/jpeg');
        img.src=url;img.parentElement.href=url;img.parentElement.target='_blank';img.parentElement.rel='noopener';
      });
      const downloads=document.createElement('nav');
      downloads.className='quick-downloads';
      downloads.setAttribute('aria-label','客户端下载');
      for(const [platform,repo,key] of [['Android','v2rayNG','android'],['Windows','v2rayN','windows']]){
        const source=lookup('a[href="https://github.com/2dust/'+repo+'/releases/latest"]');
        if(!source)continue;
        const link=document.createElement('a');
        link.href=source.href;
        link.rel='noopener noreferrer';
        link.target='_blank';
        let provider='官方发布页';
        if(data.mirrors?.[key]){
          try{
            const url=new URL(data.mirrors[key]);
            if(url.protocol==='https:'&&!url.username&&!url.password){
              link.href=url.href;
              provider='蓝奏云下载';
            }
          }catch{}
        }
        link.textContent=platform+' · '+provider+' ↗';
        downloads.append(link);
      }
      if(downloads.childElementCount)content.prepend(downloads);
      article.replaceChildren(content);
      input.value=note.textContent='';
      form.hidden=true;$('lockAgain').hidden=false;
      article.querySelectorAll('h2,h3').forEach((h,i)=>{
        if(!h.id)h.id='reading-'+i;
        const a=document.createElement('a');a.href='#'+encodeURIComponent(h.id);a.textContent=h.textContent;$('toc').append(a);
      });
      $('toc').hidden=false;
      window.dispatchEvent(new Event('resize'));
    }catch{
      if(pending===request){lock();note.textContent='暂时无法打开文章，请稍后再试。'}
    }finally{
      clearTimeout(timeout);
      if(pending===request){pending=null;submit.disabled=false}
    }
  };
  article.onclick=async e=>{
    const b=e.target.closest('.address button');
    if(!b)return;
    const a=b.previousElementSibling;
    try{await navigator.clipboard.writeText(a.textContent);b.textContent='已复制'}
    catch{const r=document.createRange();r.selectNodeContents(a);getSelection().removeAllRanges();getSelection().addRange(r);b.textContent='请手动复制'}
    setTimeout(()=>b.textContent='复制',2200);
  };
})();
