(() => {
 const gate = document.getElementById('vip-gate');
 const form = gate.querySelector('form'), status = gate.querySelector('p');
 form.onsubmit = async e => {
   e.preventDefault();
   const input = form.querySelector('input');
   status.textContent = '验证中…';
   try {
     const response = await fetch('/api/reader',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({password:input.value,slug:location.pathname})});
     const result = await response.json();
     if(!response.ok){status.textContent=result.error||'请稍后再试。';return}
     form.hidden=true;
     status.textContent = result.text;
     if(result.url && new URL(result.url).protocol==='https:'){
       const a=document.createElement('a');
       a.href=result.url;
       a.rel='noopener noreferrer';
       a.textContent='打开下载页 ↗';
       gate.append(a);
     }
   } catch{status.textContent='验证服务暂时不可用，请稍后重试。'}
   finally{input.value=''}
 };
})();
