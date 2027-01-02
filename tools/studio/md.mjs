import MarkdownIt from 'markdown-it'
import footnote from 'markdown-it-footnote'
import deflist from 'markdown-it-deflist'
import sup from 'markdown-it-sup'
import sub from 'markdown-it-sub'
import mark from 'markdown-it-mark'
import tasks from 'markdown-it-task-lists'
const parser=new MarkdownIt({html:false,linkify:true,breaks:true})
  .use(footnote).use(deflist).use(sup).use(sub).use(mark).use(tasks,{enabled:false})
const validate=parser.validateLink
parser.validateLink=url=>validate(url)&&!/^(?:data|file):/i.test(url)
parser.renderer.rules.image=((fallback)=>(tokens,i,options,env,self)=>{
  tokens[i].attrSet('loading','lazy')
  tokens[i].attrSet('referrerpolicy','no-referrer')
  return fallback(tokens,i,options,env,self)
})(parser.renderer.rules.image)
export const render=source=>parser.render(source)
