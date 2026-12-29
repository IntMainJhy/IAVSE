import {DocumentReader} from './DocumentReader';
import {documentOutline} from '@/lib/document-outline.mjs';
import {SiteOwnerBadge} from './SiteOwnerBadge';
import Link from 'next/link';
import {catalogCategoryLabel} from '@/lib/catalog-presentation.mjs';
import {headers} from 'next/headers';
const catalogRequest=async()=>new Request(process.env.PUBLIC_URL||'http://localhost:3008',{headers:await headers()});
import {skillAiTools,skillFilters} from '@/lib/skill-catalog.mjs';
import {notFound} from 'next/navigation';
import {serverI18n} from '@/lib/server-i18n';
import {publicCatalog,publicCatalogItem} from '@/lib/catalog.mjs';
import {publicContent} from '@/lib/db.mjs';
import {localizeContent} from '@/lib/content-locales.mjs';
import {resourceWebsites} from '@/lib/resource-websites.mjs';
import {legalConsultationResource} from '@/lib/legal-consultation.mjs';
import {SkillCopyBlock} from './SkillInstallation';
import {CatalogHeading,CatalogResults} from './CatalogLayout';
import {CatalogNavigation} from './CatalogNavigation';
import {ArrowRight,ArrowUpRight,Globe,BookOpen,Sparkles} from 'lucide-react';
import {websitePicks} from '@/lib/creator-picks.mjs';
import {DirectoryFacet} from './DirectoryFacet';
import {CatalogArtwork} from './CatalogArtwork';
import {catalogCardIdentity} from '@/lib/catalog-card-presentation.mjs';
import '@/app/catalog-collection.css';
const referenceIds=new Set(resourceWebsites.map(item=>item.id));
export type CatalogQuery=Record<string,string|string[]|undefined>;
export const catalogNames:Record<string,string>={docs:'文档',skills:'Skill',resources:'其他资源'};
export async function CatalogFilter({kind,q,category,categories}:{kind:'docs'|'resources';q:string;category:string;categories:string[]}){
 const {t}=await serverI18n(),base='/'+kind;
 const href=(value:string)=>{const params=new URLSearchParams();if(kind==='resources')params.set('type','resources');if(q)params.set('q',q);if(value)params.set('category',value);return base+(params.size?'?'+params:'')};
 return <div className="catalog-filters">
  <DirectoryFacet label={t('分类')}><CatalogNavigation expandable active={category} className="catalog-filter-options" label={t('分类')}>
   <Link prefetch={false} href={href('')} scroll={false} aria-current={!category?'page':undefined}>{t('全部分类')}</Link>
   {categories.map(value=><Link prefetch={false} key={value} href={href(value)} scroll={false} aria-current={category===value?'page':undefined}>{t(catalogCategoryLabel(value))}</Link>)}
  </CatalogNavigation></DirectoryFacet>
 </div>;
}
export async function CatalogCards({items,kind='docs'}:{items:any[];kind?:string}){
 const {t}=await serverI18n();
 const Glyph=kind==='docs'?BookOpen:kind==='skills'?Sparkles:Globe;
 return <div className={'catalog-shelf catalog-shelf--'+kind}>{items.map((item,index)=>{
  const identity=catalogCardIdentity(item),reference=kind==='resources'&&referenceIds.has(item.id);
  const Arrow=identity.external?ArrowUpRight:ArrowRight;
  return <article className="catalog-resource-card" key={item.id||item.url} data-catalog-kind={kind} data-category={item.category}>
   <Link className="collection-file" prefetch={false} href={item.url} target={identity.external?'_blank':undefined} rel={identity.external?'noopener noreferrer':undefined}>
    <span className="collection-tab"><Glyph size={16} aria-hidden="true"/>{kind==='docs'?String(index+1).padStart(2,'0'):t(catalogCategoryLabel(item.category||catalogNames[kind]))}</span>
    <div className="collection-sheet">
     <div className="library-card-heading">
      <CatalogArtwork id={item.id} category={item.category} mark={kind==='resources'?identity.mark:undefined} coverId={item.coverId}/>
      <div className="library-card-identity">
       <h3>{reference?t(item.title):item.title}</h3>
       <div className="library-card-source"><span>{identity.hostname||item.authorName||'IAVSE'}</span>
        {kind==='docs'&&item.sectionCount>0&&<span className="library-sections">{t('{0} 节',[item.sectionCount])}</span>}
        <SiteOwnerBadge siteOwner={item.authorSiteOwner} compact/></div>
      </div>
      <Arrow className="collection-arrow" size={20} aria-hidden="true"/>
     </div>
     <p>{reference?t(item.summary):item.summary}</p>
     {item.supportedTools?.length>0&&<ul className="shared-tools">{item.supportedTools.map((tool:string)=><li key={tool}>{tool}</li>)}</ul>}
    </div>
   </Link>
  </article>
 })}</div>;
}
export async function MemberCatalog({kind,query={}}:{kind:string;query?:CatalogQuery}){const {t}=await serverI18n();const filters=skillFilters(query);const {items}=publicCatalog({summary:true,kind,q:String(query.q||''),category:kind==='skills'&&filters.category!=='all'?filters.category:String(query.category||''),tool:kind==='skills'&&filters.tool!=='all'?skillAiTools.find((item:any)=>item.id===filters.tool)?.label||'':''},await catalogRequest());return <section className="member-catalog"><div className="learning-section-heading"><h2>{t('成员分享')}</h2><Link className="space-link" href={'/'+kind+'?compose=1'}>{t('分享到这里')}</Link></div>{items.length?<CatalogCards items={items} kind={kind}/>:<div className="catalog-empty"><p>{t('这里等待你的第一份分享。')}</p><p>{t('发布后会同时出现在这个栏目和社区。')}</p></div>}</section>}
export async function ResourcesPage({query={}}:{query?:CatalogQuery}){const {t,locale}=await serverI18n(),q=String(query.q||''),category=String(query.category||'');const legacy=publicContent('resources').map((row:any)=>({...localizeContent(row,locale),url:'/resources/'+encodeURIComponent(row.slug),authorName:'IAVSE'}));const members=publicCatalog({summary:true,kind:'resources'},await catalogRequest()).items;const all=[...resourceWebsites,legalConsultationResource(locale),...members,...legacy];const categories=[...new Set(all.map((x:any)=>x.category).filter(Boolean))] as string[];const items=all.filter((x:any)=>(!category||x.category===category)&&(!q||[x.title,x.summary,x.category].join(' ').toLowerCase().includes(q.toLowerCase())));
 return <div className="catalog-library-page">
  <CatalogHeading title={t('网站与工具')} description={t('值得收藏的网站、工具与灵感，由每个人一起发现。')} action={t('分享资源')} href="/resources?compose=1"/>
  <CatalogFilter kind="resources" q={q} category={category} categories={categories}/>
  <CatalogResults title={t('常逛的网站')} items={!q&&!category?websitePicks([...legacy,...resourceWebsites]):[]}>
   <p role="status">{items.length} {t('项资源')}</p>
   {(q||category)&&<Link prefetch={false} href="/resources?type=resources">{t('清除筛选')}</Link>}
  </CatalogResults>
  {items.length?<CatalogCards items={items} kind="resources"/>:<div className="catalog-empty"><p>{t('没有匹配的资源。')}</p></div>}
 </div>
}
export async function SharedDetail({kind,id}:{kind:string;id:string}){let item;try{item=publicCatalogItem(id,await catalogRequest())}catch{notFound()}if(item.kind!==kind)notFound();const {t}=await serverI18n(),{body,headings}=documentOutline(item.bodyHtml||'');if(kind==='docs')return <DocumentReader title={item.title} summary={item.summary} path={'/docs/shared/'+id} headings={headings} coverId={item.coverId} author={<Link prefetch={false} href={'/community/members/'+item.authorId}>{item.authorName}<SiteOwnerBadge siteOwner={item.authorSiteOwner} compact/></Link>}><div dangerouslySetInnerHTML={{__html:body}}/>{item.communityPostId&&<p><Link prefetch={false} href={'/community/'+item.communityPostId}>{t('参与讨论')}</Link></p>}<details className="document-source"><summary>{t('来源与许可')}</summary><p>{item.license}</p>{item.sourceUrl&&<a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{item.sourceName||t('访问原始来源')}</a>}</details></DocumentReader>;return <div className="catalog-page shared-detail"><Link className="learning-back" href={'/'+kind}>{t(catalogNames[kind])}</Link><header className="learning-heading"><h1>{item.title}</h1><p>{item.summary}</p><div className="shared-detail-meta"><Link prefetch={false} href={'/community/members/'+item.authorId}>{item.authorName}<SiteOwnerBadge siteOwner={item.authorSiteOwner} compact/></Link><span>{t(catalogCategoryLabel(item.category))}</span>{item.communityPostId&&<Link prefetch={false} href={'/community/'+item.communityPostId}>{t('参与讨论')}</Link>}</div></header><div className="shared-reading-layout"><aside><nav aria-label={t('详情页目录')}><a href="#overview">{t('详细内容')}</a>{headings.map(h=><a key={h.id} href={'#'+h.id}>{h.text}</a>)}{item.installCommand&&<a href="#installation">{t('安装方法')}</a>}{item.prompts?.length>0&&<a href="#prompts">{t('推荐提示词')}</a>}<a href="#source">{t('来源与许可')}</a></nav></aside><article>{item.coverId&&<img className="shared-detail-cover" src={'/media/'+item.coverId} alt={item.coverAlt||''} width={800} height={450}/>}<div id="overview" className="prose" dangerouslySetInnerHTML={{__html:body}}/>{item.supportedTools?.length>0&&<section><h2>{t('支持的 AI 工具')}</h2><ul className="shared-tools">{item.supportedTools.map((tool:string)=><li key={tool}>{tool}</li>)}</ul></section>}{item.installCommand&&<section id="installation"><h2>{t('安装方法')}</h2><SkillCopyBlock text={item.installCommand} title={t('安装命令')} copyLabel={t('复制命令')} copyAriaLabel={t('复制安装命令')}/><p>{t('执行前请核对来源和命令内容。')}</p></section>}{item.prompts?.length>0&&<section id="prompts"><h2>{t('推荐提示词')}</h2>{item.prompts.map((p:any,i:number)=><SkillCopyBlock key={i} kind="prompt" text={p.text} title={p.title} copyLabel={t('复制提示词')} copyAriaLabel={t('复制提示词')}/>)}</section>}<section id="source"><h2>{t('来源与许可')}</h2><p>{item.license}</p>{item.sourceUrl&&<a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">{item.sourceName||t('访问原始来源')}</a>}</section><div className="shared-detail-actions"><Link className="space-link" href={'/report?post='+(item.communityPostId||'')}>{t('举报与投诉')}</Link>{item.communityPostId&&<Link className="space-btn" href={'/community/'+item.communityPostId}>{t('在社区分享与讨论')}</Link>}</div></article></div></div>}
