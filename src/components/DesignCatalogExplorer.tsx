'use client';
import Link from 'next/link';
import {preload} from 'react-dom';
import {templateCoverSrcSet} from '@/lib/template-cover.mjs';
import {followChoices,reducedMotion,selectedIndex,showResults} from '@/lib/catalog-motion';
import {memo,useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {useSearchParams} from 'next/navigation';
import {ArrowDownUp,ArrowUpRight,ChevronDown,CodeXml,PanelsTopLeft,SlidersHorizontal,SwatchBook} from 'lucide-react';
import {Icon} from './Icons';
import {DirectoryFacet} from './DirectoryFacet';
import {SearchOrbit} from './SearchOrbit';
import {useLocale} from './LocaleProvider';
import {DesignPreviewCard,DesignPreviewDialog,type DesignPreviewItem} from './DesignQuickPreview';
import {SCENARIOS,REFERENCE_INDUSTRIES,VISUAL_STYLES} from '@/lib/design-taxonomy.mjs';
import {CATALOG_FILTER_DEFAULTS,readCatalogFilters,catalogQuery,catalogPreviewItems,parseCatalogFavorites} from '@/lib/design-catalog-state.mjs';
import '@/app/design-catalog-explorer.css';

export type CatalogDesign=DesignPreviewItem&{id:string;summary:string;category:string;tags:string[]};
type Filters={collection:string;q:string;scenario:string;industry:string;visual:string;favorites:string;sort:string};
const empty:Filters=CATALOG_FILTER_DEFAULTS;
const groups=[['all','全部资源','全部'],['project','完整网站模板','网站模板'],['design-system','品牌设计规范','品牌规范']];
const favoriteKey='iavse-design-favorites-v1';

// Use a template's primary colour or the first accent in a design guide.
// Near-neutral inks and whites would leave the cover grey or invisible.
function folderTint(palette:string[],guide:boolean) {
 if(!palette.length)return 'var(--folder-mint)';
 const candidates=guide?palette:palette.slice(0,1);
 return candidates.find(color=>{
  if(!/^#[\da-f]{6}$/i.test(color))return false;
  const rgb=[1,3,5].map(start=>parseInt(color.slice(start,start+2),16));
  return Math.max(...rgb)-Math.min(...rgb)>48;
 });
}

type CatalogPage={filters:Filters;revision:string;items:CatalogDesign[];total:number;favoriteCount:number;validFavorites:string[];nextCursor:string|null;nextCovers:string[];facets:{counts:Record<string,number>;scenarios:Record<string,number>;industries:Record<string,number>;visualStyles:Record<string,number>}};
const requestKey=(filters:Filters,favorites:string[])=>catalogQuery(filters).toString()+(filters.favorites==='1'?'|'+JSON.stringify([...favorites].sort()):'');

// Keep keyed covers mounted while the next filter is being checked by the server.
const CatalogCards = memo(function CatalogCards({items, batchStart, query, favorites, favorite, onPreview}: {
 items: CatalogDesign[];
 batchStart: number;
 query: string;
 favorites: string[];
 favorite: (slug: string) => void;
 onPreview: (entry: CatalogDesign, trigger: HTMLButtonElement) => void;
}) {
 const {t} = useLocale();
 const suffix = '?' + new URLSearchParams({directory: query});
 const detailHref = (slug: string) => '/resources/designs/' + slug + suffix;
 return items.map((entry,index)=>{
  const origin=entry.creator||entry.source;
  const saved=favorites.includes(entry.slug);
  const isGuide=entry.template?.kind==='design-system';
  const standalone=entry.previewUrl?.startsWith('/examples/')&&entry.websiteUrl;
  const credit=' · '+origin.name;
  // If the license includes the same byline, show the credit once as the source link.
  const license=entry.license?.name;
  const licenseLabel=license?.endsWith(credit)?license.slice(0,-credit.length):license;
  const KindIcon=isGuide?SwatchBook:PanelsTopLeft;
  const title=isGuide?entry.title.replace(/ · 设计规范$/,''):entry.title;
  return <article className="design-card design-gallery-card" key={entry.slug} data-template-slug={entry.slug}>
   <div className="design-card-folder" data-kind={entry.template?.kind} style={{'--folder-tint':folderTint(entry.palette,isGuide)} as CSSProperties}>
    <div className="design-card-tab">
     <KindIcon aria-hidden="true" size={15}/>
     {t(isGuide?'品牌设计规范':standalone?'完整示例':'网站模板')}
    </div>
    {isGuide?<div className="design-card-palette" aria-hidden="true">
     {entry.palette.slice(0,4).map((color,index)=><i key={index} style={{backgroundColor:color}}/>)}
    </div>:<span className="design-card-stack">{entry.template?.stack?.[0]?.replace(/ \d+(\.\d+)*$/,'')}</span>}
    <DesignPreviewCard entry={entry} eager={batchStart>=0&&index>=batchStart&&index<batchStart+4} onPreview={element=>onPreview(entry,element)}/>
   </div>
   <div className="design-gallery-caption">
    <h2><Link prefetch={false} href={detailHref(entry.slug)}>{title}</Link></h2>
    <button className="design-gallery-favorite" type="button" onClick={()=>favorite(entry.slug)} aria-pressed={saved} aria-label={(saved?t('取消收藏'):t('收藏'))+' · '+entry.title}><Icon name="heart"/></button>
    <div className="design-card-credit" data-standalone={standalone?true:undefined}>
     {standalone&&<a className="design-launch" href={standalone} target="_blank" rel="noopener noreferrer" aria-label={t('打开网站')+' · '+entry.title}>
      {t('打开网站')}<ArrowUpRight size={15} aria-hidden="true"/>
     </a>}
     {licenseLabel&&<span>{licenseLabel}</span>}
     <a className="design-card-source" href={isGuide||standalone?entry.source.url:entry.template?.repository||entry.source.url} target="_blank" rel="noopener noreferrer" aria-label={origin.name+' · GitHub · '+entry.title} title={t('原作者')+' · '+origin.name}>
      {standalone&&<CodeXml size={17} aria-hidden="true"/>}<span>{origin.name}<span aria-hidden="true">&nbsp;↗</span></span>
     </a>
    </div>
   </div>
  </article>;
 });
});

export function DesignCatalogExplorer({initial,navigation,recommendations}:{initial:CatalogPage;navigation?:ReactNode;recommendations?:ReactNode}){
 const {t,locale}=useLocale(),params=useSearchParams(),[filters,setFilters]=useState<Filters>(()=>initial.filters),[searchQuery,setSearchQuery]=useState(initial.filters.q),[filtersOpen,setFiltersOpen]=useState(false),[favorites,setFavorites]=useState<string[]>([]),[storageMessage,setStorageMessage]=useState(''),[favoritesReady,setFavoritesReady]=useState(false),[preview,setPreview]=useState<CatalogDesign|null>(null),previewTrigger=useRef<HTMLButtonElement|null>(null),sentinel=useRef<HTMLDivElement>(null);
 const [toolkitOpen,setToolkitOpen]=useState(false);
 const filterToggle=useRef<HTMLButtonElement>(null);
 const key=requestKey(filters,favorites),queryString=params.toString();
 const [page,setPage]=useState(()=>({...initial,batchStart:-1,key:requestKey(initial.filters,[])})),[busy,setBusy]=useState<'idle'|'first'|'more'>('idle'),[error,setError]=useState(''),[manualLoad,setManualLoad]=useState(false);
 const criteria=useRef({filters,favorites,key}),request=useRef<AbortController|null>(null),sequence=useRef(0),failedCursor=useRef<string|null>(null);criteria.current={filters,favorites,key};
 useEffect(() => {
  // Ignore a delayed router echo if another click already changed the URL.
  if (queryString !== new URLSearchParams(window.location.search).toString()) return;
  const next = readCatalogFilters(new URLSearchParams(queryString));
  setFilters(previous => catalogQuery(previous).toString() === catalogQuery(next).toString() ? previous : next);
 }, [queryString]);
 useEffect(()=>{setSearchQuery(filters.q)},[filters.q]);
 useEffect(()=>{
  try{setFavorites(parseCatalogFavorites(localStorage.getItem(favoriteKey)||'[]'))}catch{setStorageMessage(t('浏览器未允许保存，收藏仅在本次访问中保留。'))}setFavoritesReady(true);
  const sync=(event:StorageEvent)=>{if(event.key===favoriteKey||event.key===null)setFavorites(parseCatalogFavorites(event.newValue||'[]'))};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);
 },[t]);
 const run=useCallback(async function load(cursor:string|null=null,more=false,covers:string[]=[],target=criteria.current){
  const {filters,favorites,key}=target,controller=new AbortController(),token=++sequence.current;request.current?.abort();request.current=controller;
  setBusy(more?'more':'first');setError('');failedCursor.current=cursor;
  try{
   for (const src of covers) {
    const imageSrcSet = templateCoverSrcSet(src);
    if (imageSrcSet) preload(src, {as:'image', imageSrcSet, fetchPriority:'high'});
   }
   const response=await fetch('/api/design-catalog',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({filters,favorites,cursor}),signal:controller.signal});
   const data=await response.json();if(controller.signal.aborted||sequence.current!==token)return;
   if(response.status===409&&cursor){request.current=null;return load();}
   if(!response.ok)throw new Error(data.error||t('加载失败，请重试。'));
   if(JSON.stringify(criteria.current.favorites)===JSON.stringify(favorites)&&JSON.stringify(data.validFavorites)!==JSON.stringify(favorites)){setFavorites(data.validFavorites);try{localStorage.setItem(favoriteKey,JSON.stringify(data.validFavorites))}catch{setStorageMessage(t('浏览器未允许保存，收藏仅在本次访问中保留。'))}}
   setPage(previous=>{
    if(more&&previous.key===key&&previous.revision===data.revision){const seen=new Set(previous.items.map(item=>item.slug));return{...data,key,batchStart:previous.items.length,items:[...previous.items,...data.items.filter((item:CatalogDesign)=>!seen.has(item.slug))]};}
    // A favorite-count refresh must not collapse an already browsed directory.
    if(!more&&previous.key===key&&previous.revision===data.revision)return{...data,key,batchStart:previous.batchStart,items:previous.items,nextCursor:previous.nextCursor,nextCovers:previous.nextCovers};
    return{...data,key,batchStart:0};
   });setBusy('idle');
  }catch(reason){if(!controller.signal.aborted&&sequence.current===token){setError(reason instanceof Error?reason.message:t('加载失败，请重试。'));setBusy('idle');}}
  finally{if(request.current===controller)request.current=null;}
 },[t]);
 // Start direct clicks before rendering. History and storage updates use the same
 // path, without replaying a click when Next reflects it in useSearchParams.
 const lastQuery = useRef({revision: initial.revision, key: requestKey(initial.filters, []), favorites: '[]'});
 const refresh = useCallback((next: Filters) => {
  if (!favoritesReady) return;
  const nextKey = requestKey(next, favorites);
  const signature = JSON.stringify(favorites);
  const previous = lastQuery.current;
  if (previous.key === nextKey && previous.favorites === signature && previous.revision === initial.revision) return;
  lastQuery.current = {revision: initial.revision, key: nextKey, favorites: signature};
  void run(null, false, [], {filters: next, favorites, key: nextKey});
 }, [initial.revision, favoritesReady, favorites, run]);
 useEffect(() => () => {
  if (request.current) {
   request.current.abort();
   request.current = null;
   lastQuery.current.key = '';
  }
 }, []);
 useEffect(() => { refresh(filters); }, [filters, refresh]);

 const update = (changes: Partial<Filters>) => {
  const next = {...filters, ...changes};
  const query = catalogQuery(next).toString();
  if (query === catalogQuery(filters).toString()) return;
  refresh(next);
  setFilters(next);
  const method = Object.hasOwn(changes, 'q') ? 'replaceState' : 'pushState';
  window.history[method](null, '', '/resources?' + query);
 };
 const current = page.key === key;
 const switching = !current && !error;
 const items = current ? page.items : [];
 const hasMore = current && !!page.nextCursor;
 const counts = page.facets.counts;
 const favoriteCount = page.favoriteCount;
 const waitingForFavorites = filters.favorites === '1' && !favoritesReady;
 const loading = busy === 'first' || switching;
 // Keep short responses from flashing a transient message in the live region.
 // This delay applies to the label alone, never to the request or its results.
 const [slow,setSlow]=useState(false);
 useEffect(()=>{
  if(!switching){setSlow(false);return;}
  const timer=setTimeout(()=>setSlow(true),140);
  return ()=>clearTimeout(timer);
 },[switching]);
 const collectionChange=(id:string)=>({collection:id,...(id==='project'?{industry:''}:{}),...(id==='design-system'?{scenario:''}:{})});
 const warmCollection=(id:string)=>{
  if(filters.collection===id||(navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData)return;
  // The same four local covers rendered eagerly by CatalogCards. This also
  // covers the second visible row on phones without fetching an extra page.
  const prefix=catalogPreviewItems(initial,page.revision,{...filters,...collectionChange(id)},favorites);
  for(const {image} of prefix.slice(0,4)){
   const imageSrcSet=templateCoverSrcSet(image);
   if(image&&imageSrcSet)preload(image,{as:'image',imageSrcSet,fetchPriority:'high'});
  }
 };
 const visibleItems = useMemo(() => {
  if (current) return page.items;
  return switching ? catalogPreviewItems(initial, page.revision, filters, favorites) : [];
 }, [current, switching, page.items, page.revision, initial, filters, favorites]);
 // Controls respond to local state. Only a committed, different page key
 // animates results, so preview reuse and infinite scroll never replay a row.
 const grid=useRef<HTMLDivElement>(null),lastPage=useRef(page.key),choices=useRef<number[]>([]);
 useLayoutEffect(()=>{
  const root=grid.current?.parentElement;
  if(!root)return;
  const selected=Array.from(root.querySelectorAll<HTMLElement>('.design-browse .directory-facet-options button[aria-pressed=true],.directory-quick-filters button[aria-pressed=true]'));
  if(matchMedia(reducedMotion).matches||document.hidden){choices.current=selected.map(selectedIndex);return;}
  const motion=followChoices(selected,choices.current);
  choices.current=motion.next;
  return motion.stop;
 },[filters.collection,filters.visual,filtersOpen]);
 useLayoutEffect(()=>{
  if(lastPage.current===page.key)return;
  lastPage.current=page.key;
  if(document.hidden||matchMedia(reducedMotion).matches)return;
  return showResults(grid.current);
 },[page.key]);
 const availableScenarios=SCENARIOS.filter(({id}:{id:string})=>page.facets.scenarios[id]);
 const industryChoices=REFERENCE_INDUSTRIES.map(option=>({...option,count:page.facets.industries[option.id]||0})).filter(option=>option.count);
 const visualChoices=VISUAL_STYLES.map(option=>({...option,count:page.facets.visualStyles[option.id]||0})).filter(option=>option.count);
 useEffect(()=>{
  const element=sentinel.current;if(!element||!hasMore||waitingForFavorites||busy!=='idle'||error)return;
  if(!('IntersectionObserver'in window)){setManualLoad(true);return;}
  const observer=new IntersectionObserver(observations=>{if(observations.some(observation=>observation.isIntersecting)&&criteria.current.key===key&&!request.current){observer.disconnect();void run(page.nextCursor,true,page.nextCovers)}},{rootMargin:'700px 0px'});observer.observe(element);return()=>observer.disconnect();
 },[hasMore,items.length,waitingForFavorites,busy,error,key,run,page.nextCursor,page.nextCovers]);
 const favorite=useCallback((slug:string)=>{if(!favorites.includes(slug)&&favorites.length>=1000){setStorageMessage(t('收藏已达 1000 项，请先移除部分收藏。'));return;}const next=favorites.includes(slug)?favorites.filter(item=>item!==slug):[...favorites,slug];setFavorites(next);try{localStorage.setItem(favoriteKey,JSON.stringify(next));setStorageMessage('')}catch{setStorageMessage(t('浏览器未允许保存，收藏仅在本次访问中保留。'))}},[favorites,t]);
 const selectedFacetCount=[filters.scenario,filters.industry,filters.visual].filter(Boolean).length;
 const active=filters.q||selectedFacetCount||filters.favorites;
 const quickStyles=visualChoices.filter((style,index)=>index<6||style.id===filters.visual);
 const appliedFacets=[
  ...availableScenarios.filter(({id}:{id:string})=>id===filters.scenario),
  ...industryChoices.filter(item=>item.id===filters.industry),
  ...visualChoices.filter(item=>item.id===filters.visual),
 ];
 const directoryQuery=catalogQuery(filters).toString();
 const openPreview = useCallback((entry: CatalogDesign, trigger: HTMLButtonElement) => {
  previewTrigger.current = trigger;
  setPreview(entry);
 }, []);
 return <section className="design-studio design-directory design-explorer" id="design-directory">
  <header className="design-library-heading">
   <div className="directory-title">
    <h1>
     <span className="directory-headline">{locale==='en'?<><em>Good design</em> starts here.</>:locale==='ja'?<><em>よいデザイン</em>は、ここから。</>:<><em>好设计</em>，从这里开始。</>}</span>
     <span className="directory-mobile-title">{t('资源目录')}</span>
    </h1>
    <p>{t('网站模板、设计规范与源码。')}</p>
   </div>
   {recommendations&&<button type="button" className="directory-toolkit-toggle" aria-expanded={toolkitOpen} aria-controls="directory-toolkit" onClick={()=>setToolkitOpen(value=>!value)}>
    <svg width="40" height="34" viewBox="0 0 40 34" aria-hidden="true" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
     <rect x="5" y="6" width="21" height="23" rx="4" fill="#ddd7ff" transform="rotate(-12 15 18)"/>
     <g transform="rotate(10 23 18)">
      <rect x="12" y="5" width="22" height="25" rx="4" fill="var(--platform-lime)"/>
      <path d="M23 9Q24 16 31 17Q24 18 23 26Q22 18 15 17Q22 16 23 9Z" fill="currentColor" stroke="none"/>
     </g>
    </svg>
    {t('创作工具箱')}<ChevronDown size={15} aria-hidden="true"/>
   </button>}
   <SearchOrbit>
    <form className="directory-search" role="search" onSubmit={event=>{event.preventDefault();update({q:searchQuery.trim()})}}>
     <Icon name="search"/>
     <label className="community-sr" htmlFor="design-directory-query">{t('搜索设计资源')}</label>
     <input id="design-directory-query" type="search" name="q" maxLength={120} value={searchQuery} onChange={event=>setSearchQuery(event.target.value)} placeholder={t('搜索设计资源')} autoComplete="off"/>
     {searchQuery&&<button className="directory-search-clear" type="button" aria-label={t('清空搜索')} onClick={()=>{setSearchQuery('');update({q:''})}}><Icon name="close"/></button>}
     <button type="submit" className="directory-search-submit">{t('搜索')}</button>
    </form>
   </SearchOrbit>
  </header>
  {recommendations&&<div id="directory-toolkit" data-expanded={toolkitOpen}>{recommendations}</div>}
  <div className="design-browse">
   {navigation}
   <div className="design-actions">
    <button type="button" className="dir-action dir-favorites" aria-pressed={filters.favorites==='1'} onClick={()=>update({favorites:filters.favorites?'':'1'})}>
     <Icon name="heart"/><span className="favorite-label">{t('收藏')}</span> <small>{favoriteCount}</small>
    </button>
    <label className="directory-sort" data-sorted={filters.sort==='name'}>
     <ArrowDownUp size={16} aria-hidden="true"/>
     <select aria-label={t('排序')} title={t(filters.sort==='name'?'名称 A–Z':'推荐顺序')} value={filters.sort} onChange={event=>update({sort:event.target.value})}>
      <option value="recommended">{t('推荐顺序')}</option>
      <option value="name">{t('名称 A–Z')}</option>
     </select>
    </label>
    <button type="button" ref={filterToggle} className="dir-action directory-filter-toggle" aria-expanded={filtersOpen} aria-controls="design-directory-filters" onClick={()=>setFiltersOpen(value=>!value)}>
     <SlidersHorizontal size={16} aria-hidden="true"/><span className="filter-label">{t('筛选')}</span>{selectedFacetCount>0&&<span>{selectedFacetCount}</span>}
    </button>
   </div>
   <DirectoryFacet label={t('内容类型')}>
    {groups.map(([id,label,short])=><button key={id} type="button" aria-pressed={filters.collection===id}
     onPointerDown={event=>{if(event.isPrimary&&event.button===0)warmCollection(id)}}
     onKeyDown={event=>{if(!event.repeat&&['Enter',' '].includes(event.key))warmCollection(id)}}
     onClick={()=>update(collectionChange(id))}>
     {locale==='zh'?<><span className="collection-full">{label}</span><span className="collection-short">{short}</span></>:t(label)}
     <span className="collection-count">{counts[id]}</span>
    </button>)}
   </DirectoryFacet>
   <div className="design-directory-meta">
    <p className="design-result" role="status" aria-busy={switching&&!slow}>{waitingForFavorites?t('正在读取收藏…'):loading&&!items.length&&slow?t('加载中…'):<>{page.total} {t('项资源')}{page.nextCursor&&<span> · {t('已显示')} {page.items.length}</span>}</>}</p>
    {active&&<button className="dir-reset" type="button" onClick={()=>update({...empty,collection:filters.collection})}><Icon name="close"/><span>{t('清除筛选')}</span></button>}
   </div>
   {!filtersOpen&&<div className="directory-quick-filters" role="group" aria-label={t('视觉风格')}>
    <button type="button" aria-pressed={!filters.visual} onClick={()=>update({visual:''})}>{t('全部风格')}</button>
    {quickStyles.map(({id,label})=><button type="button" key={id} aria-pressed={filters.visual===id} onClick={()=>update({visual:id})}>
     <span className="style-swatch" data-style={id} aria-hidden="true"/>{t(label)}
    </button>)}
   </div>}
  </div>
  {!filtersOpen&&appliedFacets.length>0&&<p className="directory-applied">{appliedFacets.map(item=>t(item.label)).join(' · ')}</p>}
   <div className="directory-more" id="design-directory-filters" hidden={!filtersOpen}>
    {filters.collection!=='design-system'&&<DirectoryFacet label={t('网站用途')}>{[{id:'',label:'全部'},...availableScenarios].map(({id,label})=><button key={id} type="button" aria-pressed={filters.scenario===id} onClick={()=>update({scenario:id,...(id?{industry:''}:{})})}>{t(label)}</button>)}</DirectoryFacet>}
    {filters.collection!=='project'&&<DirectoryFacet label={t('参考行业')}>{[{id:'',label:'全部参考行业'},...industryChoices].map(({id,label})=><button key={id} type="button" aria-pressed={filters.industry===id} onClick={()=>update({industry:id,...(id?{scenario:''}:{})})}>{t(label)}</button>)}</DirectoryFacet>}
    <DirectoryFacet label={t('视觉风格')}>{[{id:'',label:'全部视觉风格'},...visualChoices].map(({id,label})=><button key={id} type="button" aria-pressed={filters.visual===id} onClick={()=>update({visual:id})}>{id&&<span className="style-swatch" data-style={id} aria-hidden="true"/>}{t(label)}</button>)}</DirectoryFacet>
    <button type="button" className="directory-show-results" onClick={()=>{
     setFiltersOpen(false);
     filterToggle.current?.focus({preventScroll:true});
     filterToggle.current?.scrollIntoView({block:'start'});
    }}>
     {t('查看结果')}{current&&<> ({page.total})</>}
    </button>
   </div>
  {storageMessage&&<p className="explorer-storage" role="status">{storageMessage}</p>}
  <div ref={grid} className="design-grid" aria-busy={busy!=='idle'||switching} inert={switching} data-filtered={switching || page.batchStart===0 || undefined}>
   <CatalogCards items={visibleItems} batchStart={switching ? 0 : page.batchStart} query={directoryQuery} favorites={favorites} favorite={favorite} onPreview={openPreview}/>
  </div>
  {!waitingForFavorites&&!loading&&!error&&!items.length&&<div className="design-empty"><Icon name="search"/><h2>{t(filters.favorites==='1'&&!favorites.length?'还没有收藏的模板':'没有匹配这些条件的模板')}</h2><p>{t('试试减少筛选条件，或从全部模板开始浏览。')}</p><button type="button" onClick={()=>update(empty)}>{t('浏览全部资源')}</button></div>}
  {items.length>0&&<div className="explorer-scroll-status" ref={sentinel} role="status" aria-live="polite">{busy==='more'?t('加载中…'):hasMore?t('继续向下浏览，更多模板会自动出现。'):t('已显示全部匹配模板。')}{manualLoad&&hasMore&&!error&&<button type="button" disabled={busy!=='idle'} onClick={()=>void run(page.nextCursor,true,page.nextCovers)}>{t('继续加载')}</button>}</div>}
  {error&&<div className="explorer-storage" role="alert">{error} <button type="button" className="explorer-reset" onClick={()=>void run(failedCursor.current,!!failedCursor.current)}>{t('重新加载')}</button></div>}
  <details className="design-origin-guide" id="design-source-guide"><summary>{t('这些资源如何收录？')}</summary><div className="explorer-source-columns"><div><h3>{t('完整开源项目')}</h3><p>{t('从原作者 GitHub 仓库收录不同风格的完整项目，包含仪表盘、文档、博客、作品集和品牌网站。每项保留原作者、原仓库、实际演示和对应许可；早期项目发现线索来自 StyleKit。')}</p><a href="https://www.stylekit.top/zh/templates" target="_blank" rel="noopener noreferrer">{t('查看收录线索')} ↗</a></div><div><h3>{t('设计规范预览')}</h3><p>{t('54 项 VoltAgent MIT 示例作为设计规范预览单独收录，保留原项目与许可。这些示例呈现设计规则和组件，不标为完整应用；58 项未确认开放许可的示例不在本目录收录。')}</p><a href="https://github.com/VoltAgent/awesome-design-md/tree/f6f44a9159d09e13fa0b5d3d9f15c20a9fbb3be1/design-md" target="_blank" rel="noopener noreferrer">{t('查看原项目')} ↗</a></div></div><p>{t('VibeUI 的 112 项均已追溯上游：54 项依据 MIT 收录，58 项尚未找到明确许可，暂不导入。')} <a href="/catalog-audits/vibeui-112.json" target="_blank" rel="noopener noreferrer">{t('查看逐项来源与许可清单')} ↗</a></p><p>{t('收录依据实际文件与许可；图片、字体和商标的使用条件请同时查看项目说明。')}</p></details>
  {preview&&<DesignPreviewDialog key={preview.slug} entry={preview} directoryQuery={directoryQuery} returnFocus={previewTrigger.current} onClose={()=>setPreview(null)}/>}
 </section>;
}
