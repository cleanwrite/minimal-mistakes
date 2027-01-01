// Only public site files are served by the asset binding. Keep extra resources in Worker secrets.
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
    const json = (result, status=200) => Response.json(result, {
      status, headers: {'Cache-Control':'private, no-store'}
    });
    if (path === '/api/guide') {
      if (request.method !== 'POST') return json({},405);
      if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({},415);
      if (Number(request.headers.get('Content-Length'))>512) return json({},413);
      const data=await request.json().catch(()=>null);
      if (typeof data?.password!=='string'||!data.password||data.password.length>100) return json({},403);
      try {
        const result=await fetch('https://fw-handbook-public.pages.dev/api/read',{
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({password:data.password}), redirect:'error'
        });
        if(result.status===403) return json({},403);
        if(!result.ok||!result.headers.get('Content-Type')?.startsWith('application/json')) return json({},503);
        return new Response(result.body,{headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
      }catch{return json({},503)}
    }
    if (path !== '/api/reader' || request.method !== 'POST') return json({},404);
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) return json({},415);
    const {password, slug} = await request.json().catch(()=>({})) || {};
    if (!env.READER_PASSWORD || password !== env.READER_PASSWORD) return json({error:'邀请码不正确。'},403);
    if (slug === '/jingmo/' && env.AUDIO_RESOURCE)
      return json({text:'静默音频播放程序',url:env.AUDIO_RESOURCE});
    if (slug === '/hpn/') return json({text:'已归档。请联系站长获取适用于你的配置。'});
    return json({text:'邀请码验证成功。'});
  }
};
