import type {ReactNode} from 'react';
import Link from 'next/link';
import {headers} from 'next/headers';
import {serverI18n} from '@/lib/server-i18n';
import {publicContent} from '@/lib/db.mjs';
import {localizeContent} from '@/lib/content-locales.mjs';
import {guides} from '@/lib/learning.mjs';
import {iavseDesignGuides} from '@/lib/iavse-design-guides.mjs';
import {publicCatalog} from '@/lib/catalog.mjs';
import {DocumentOutline,DocumentShare} from './DocumentOutline';
import '@/app/resource-frame.css';
import {CatalogArtwork} from './CatalogArtwork';
import {Icon} from './Icons';
import '@/app/resource-detail.css';
import '@/app/design-guide-reader.css';
export async function DocumentReader({title,summary='',path,headings,children,author,coverId=''}:{title:string;summary?:string;path:string;headings:{id:string;text:string;level?:number}[];children:ReactNode;author?:ReactNode;coverId?:string}){
 const{t,locale}=await serverI18n();let members:any[]=[];try{members=[...publicCatalog({summary:true,kind:'docs'},new Request(process.env.PUBLIC_URL||'http://localhost:3008',{headers:await headers()})).items,...publicContent('articles').map((item:any)=>({...localizeContent(item,locale),url:'/docs/articles/'+encodeURIComponent(item.slug)}))]}catch{}
 const isDesignGuide=iavseDesignGuides.some(guide=>path==='/docs/'+guide.slug);
 const reader=<div className="document-reader" data-resource-detail="document">
  <aside className="document-library">
   <Link href="/docs" className="document-library-home"><Icon name="folder"/>{t('文档')}</Link>
   <Link className="document-new" href="/docs?compose=1"><Icon name="plus"/>{t('新建文档')}</Link>
   <nav aria-label={t('文档导航')}>
    <strong>{t('使用指南')}</strong>
    {guides.map(guide=><Link key={guide.slug} href={'/docs/'+guide.slug} aria-current={path==='/docs/'+guide.slug?'page':undefined}>{t(guide.title)}</Link>)}
    <strong>{t('设计方法')}</strong>
    {iavseDesignGuides.map(guide=><Link key={guide.slug} href={'/docs/'+guide.slug} aria-current={path==='/docs/'+guide.slug?'page':undefined}>{guide.title}</Link>)}
    {members.length>0&&<strong>{t('共享文档')}</strong>}
    {members.map(item=><Link key={item.id} href={item.url} aria-current={path===item.url?'page':undefined}>{item.title}</Link>)}
   </nav>
  </aside>
  <div className="document-breadcrumb">
   <Link href="/docs">{t('文档')}</Link><span aria-hidden="true">/</span><span>{title}</span>
   <DocumentShare key={path} path={path}/>
  </div>
  <aside className="document-outline-column"><DocumentOutline key={path} headings={headings}/></aside>
  <div className="doc-reading-main">
   <article>
    <header>
     <h1><CatalogArtwork id={path.slice('/docs/'.length)} category="knowledge"/><span>{title}</span></h1>
     {summary&&<p className="document-summary">{summary}</p>}
     {author&&<div className="document-author">{author}</div>}
    </header>
    {coverId&&<img className="document-banner" src={'/media/'+coverId} alt=""/>}
    <div className="document-prose prose">{children}</div>
   </article>
  </div>
 </div>;
 return isDesignGuide?<div className="resource-page-frame design-guide-frame">{reader}</div>:reader;
}
