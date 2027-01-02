const reader=document.querySelector('#studioReader')
reader.onsubmit=async event=>{
  event.preventDefault()
  const button=reader.querySelector('button'),status=reader.querySelector('p')
  button.disabled=true
  try{
    const res=await fetch('/api/studio/unlock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:location.pathname.split('/')[1],password:reader.querySelector('input').value})})
    const data=await res.json()
    if(!res.ok){status.textContent=data.error;return}
    const body=document.createElement('div')
    body.innerHTML=data.html
    const close=document.createElement('button')
    close.textContent='重新上锁'
    close.onclick=()=>location.reload()
    reader.replaceWith(close,body)
    addEventListener('pagehide',()=>{body.replaceChildren();close.remove()},{once:true})
    addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
  }catch{status.textContent='网络连接失败，请重试'}
  finally{button.disabled=false}
}
