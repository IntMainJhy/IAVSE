import '@/app/resource-frame.css';
import Link from 'next/link';
import {BookOpen,Globe,PanelsTopLeft,Scale,Sparkles} from 'lucide-react';
import {serverI18n} from '@/lib/server-i18n';
import {LEGAL_CONSULTATION_PATH} from '@/lib/legal-consultation.mjs';
import type {CatalogQuery} from './SharedCatalog';
import {CatalogNavigation} from './CatalogNavigation';
import {NavigationLinkFeedback} from './NavigationLinkFeedback';

export async function ResourceTabs({active='designs',query={}}:{active?:string;query?:CatalogQuery}){
 const {t}=await serverI18n(),q=String(query.q||'').trim();
 const tabHref=(id:string)=>{if(id==='legal')return LEGAL_CONSULTATION_PATH;const search=new URLSearchParams({type:id,...q?{q}:{}}).toString();return '/resources?'+search};
 const selected=active==='all'?'designs':active;
 const items=[
  {id:'designs',label:'UI 设计',icon:PanelsTopLeft},
  {id:'skills',label:'AI Skills',icon:Sparkles},
  {id:'docs',label:'文档',icon:BookOpen},
  {id:'resources',label:'网站与工具',icon:Globe},
  {id:'legal',label:'法律咨询',icon:Scale},
 ];
 return <CatalogNavigation active={selected} label={t('资源类型')} className="resource-hub-tabs">
  <div className="resource-tab-links">{items.map(({id,label,icon:Glyph})=>
   <Link key={id} className="resource-tab-link" href={tabHref(id)} prefetch={false} scroll={false} aria-current={selected===id?'page':undefined}>
    {selected==='designs'&&<Glyph size={18} strokeWidth={1.8} aria-hidden="true"/>}{t(label)}<NavigationLinkFeedback/>
   </Link>)}
  </div>
 </CatalogNavigation>;
}
