import Link from 'next/link';
import Form from 'next/form';
import type {ReactNode} from 'react';
import {Blocks,BookOpen,ChevronDown,Globe,Plus,Search} from 'lucide-react';
import {FeaturedPicks,type FeaturedPick} from './FeaturedPicks';
import {ResourceTabs} from './ResourceTabs';
import {serverI18n} from '@/lib/server-i18n';
import type {CatalogQuery} from './SharedCatalog';

export async function CatalogHeading({kind,title,action,categoryCount,query}:{kind:'docs'|'resources'|'skills';title:string;action:string;categoryCount:number;query:CatalogQuery}){
 const {t,locale}=await serverI18n();
 const Glyph={docs:BookOpen,resources:Globe,skills:Blocks}[kind];
 const label=t({docs:'搜索文档',resources:'搜索资源',skills:'搜索 Skill 名称、用途或技术'}[kind]);
 // The Skill route uses "type" for its category. Its resource-hub alias uses it for the tab.
 const fields=kind==='skills'?['type','tool','collection']:['category'];
 const q=String(query.q||'').slice(0,120);
 return <>
  <header className="resource-heading">
   <span className="resource-mark" aria-hidden="true"><Glyph size={29}/></span>
   <div className="resource-title"><h1>{title}</h1><p>{categoryCount} {locale==='zh'?'个分类':locale==='ja'?'カテゴリー':'categories'}</p></div>
   <Link className="collection-share" href={'/'+kind+'?compose=1'}><Plus size={17} aria-hidden="true"/>{action}</Link>
   <ResourceTabs active={kind} query={query}/>
  </header>
  <Form key={q} className="resource-search" role="search" action={'/'+kind} prefetch={false}>
   {kind==='resources'&&<input type="hidden" name="type" value="resources"/>}
   {fields.map(key=>typeof query[key]==='string'&&query[key]&&!(key==='type'&&query[key]==='skills')&&<input key={key} type="hidden" name={key} value={query[key]}/>)}
   <button type="submit" aria-label={label}><Search size={19} aria-hidden="true"/></button>
   <input type="search" name="q" defaultValue={q} aria-label={label} placeholder={label} maxLength={120}/>
  </Form>
 </>;
}

export function CatalogResults({children,title,items}:{children:ReactNode;title:string;items:FeaturedPick[]}){
 return <div className="collection-results">
  <div className="catalog-result-info">{children}</div>
  {items.length>0&&<details className="collection-picks">
   <summary>{title}<ChevronDown size={16} aria-hidden="true"/></summary>
   <FeaturedPicks title={title} groups={[{id:'recommended',label:title,items}]}/>
  </details>}
 </div>;
}
