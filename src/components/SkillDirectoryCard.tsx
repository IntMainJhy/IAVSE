import Link from 'next/link';
import {ArrowRight, Github, Sparkles} from 'lucide-react';

import {CatalogArtwork,SkillCategoryIcon} from './CatalogArtwork';

export function SkillDirectoryCard({skill,href,categoryLabel,selectedTool,t}:{skill:any;href:string;categoryLabel:string;selectedTool:string;t:(value:string)=>string}){
 const tools=[...skill.tools].sort((a,b)=>Number(b.id===selectedTool)-Number(a.id===selectedTool));
 return <li className="skill-tool-card collection-file" data-skill-category={skill.category}>
  <div className="collection-tab"><SkillCategoryIcon category={skill.category}/>{categoryLabel}</div>
  {skill.featured&&<span className="skill-card-featured"><Sparkles size={14} aria-hidden="true"/>{t('精选')}</span>}
  <div className="collection-sheet">
   <h2 className="skill-card-title"><Link prefetch={false} href={href}><CatalogArtwork id={skill.slug} category={skill.category}/><span>{skill.name}</span><ArrowRight className="collection-arrow" size={20} aria-hidden="true"/></Link></h2>
   <p className="skill-card-summary">{t(skill.summary)}</p>
   <div className="skill-card-tags" aria-label={t('支持的 AI 工具')}>{tools.slice(0,3).map((tool:any)=><span key={tool.id} data-selected={tool.id===selectedTool||undefined}>{tool.label}</span>)}{tools.length>3&&<span title={tools.slice(3).map((tool:any)=>tool.label).join(', ')}>+{tools.length-3}</span>}</div>
   <div className="skill-card-bottom">
    <a href={'https://github.com/'+skill.repo} target="_blank" rel="noopener noreferrer" aria-label={'GitHub · '+skill.name} title={skill.repo}><Github size={15} aria-hidden="true"/><span>{skill.repo}</span></a>
    {skill.licenseUrl?<a href={skill.licenseUrl} target="_blank" rel="noopener noreferrer">{t(skill.license)}</a>:<span>{t(skill.license)}</span>}
    <Link prefetch={false} href={href+(skill.origin==='imported'?'#source':'#installation')}>{t(skill.origin==='imported'?'来源与许可':'安装方法')}</Link>
   </div>
  </div>
 </li>;
}
