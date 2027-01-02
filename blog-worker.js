// Only public site files are served by the asset binding. Keep extra resources in Worker secrets.
import { serveBlog } from './tools/studio/pages.mjs';
export { BlogStudio } from './tools/studio/store.mjs';
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path !== '/api/reader') return serveBlog(request, env);
    const json = (result, status=200) => Response.json(result, {
      status, headers: {'Cache-Control':'private, no-store'}
    });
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
