'use client';
import Link from 'next/link';
import {createContext,useContext,useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {MouseEvent,ReactNode} from 'react';
import {useLocale} from './LocaleProvider';
import {Icon} from './Icons';

export type SiteAnnouncements={enabled:boolean;items:{title:string;url:string}[]};
const empty:SiteAnnouncements={enabled:false,items:[]};
type AnnouncementState={value:SiteAnnouncements;visible:boolean;dismiss:()=>void};
const Context=createContext<AnnouncementState>({value:empty,visible:false,dismiss:()=>{}});
const shown=(value:SiteAnnouncements)=>value.enabled&&value.items.length>0;

/** Server-seeded geometry; changes are explicit saves, never a hydration-time reveal. */
export function SiteAnnouncementsProvider({initial,children}:{initial:SiteAnnouncements;children:ReactNode}){
 const [value,setValue]=useState(initial),[dismissed,setDismissed]=useState(false),request=useRef<AbortController|null>(null);
 const revision=JSON.stringify(value),visible=shown(value)&&!dismissed;
 useLayoutEffect(()=>{request.current?.abort();setValue(initial);},[initial]);
 // Closing belongs to this mounted tab, not the saved announcement. New copy is news again.
 useLayoutEffect(()=>{setDismissed(false);},[revision]);
 useLayoutEffect(()=>{document.documentElement.dataset.siteAnnouncements=visible?'enabled':'disabled';},[visible,initial]);
 useEffect(()=>{
  let channel:BroadcastChannel|null=null,live=true;
  const refresh=()=>{
   request.current?.abort();const attempt=new AbortController();request.current=attempt;
   void fetch('/api/announcements',{credentials:'same-origin',cache:'no-store',signal:attempt.signal}).then(async response=>{
    if(!response.ok)throw new Error('Announcement refresh failed');
    const next=await response.json();
    if(live&&!attempt.signal.aborted&&typeof next.enabled==='boolean'&&Array.isArray(next.items))setValue(next);
   }).catch(()=>{/* Keep the last complete announcement on a temporary network failure. */});
  };
  const saved=()=>{refresh();channel?.postMessage('refresh');};
  try{channel=new BroadcastChannel('iavse-site-announcements');channel.onmessage=event=>{if(event.data==='refresh')refresh();};}catch{}
  window.addEventListener('iavse-announcements-updated',saved);
  return()=>{live=false;request.current?.abort();channel?.close();window.removeEventListener('iavse-announcements-updated',saved);};
 },[]);
 return <Context.Provider value={{value,visible,dismiss:()=>setDismissed(true)}}>{children}</Context.Provider>;
}

export function SiteAnnouncement(){
 const {value,visible,dismiss}=useContext(Context),{locale}=useLocale();
 const [expanded,setExpanded]=useState(false);
 if(!visible)return null;
 const label=locale==='zh'?'更新动态':locale==='ja'?'お知らせ':'Site updates';
 const closeLabel=locale==='zh'?'关闭公告':locale==='ja'?'お知らせを閉じる':'Dismiss announcement';
 const title=(text:string)=>{
  if(locale==='zh')return text;
  switch(text){
   case '从资源目录开始，发现设计、工具与创作指南。':return locale==='en'?'Explore designs, tools and practical guides.':'デザイン、ツール、制作ガイドを探そう。';
   case '让作品与文字，有个自己的地方。':return locale==='en'?'A place for your work and writing.':'作品と言葉に、自分だけの場所を。';
   case '了解 IAVSE 的资源、社区与博客。':return locale==='en'?'Explore IAVSE resources, community and blogs.':'IAVSE のリソース、コミュニティ、ブログを紹介します。';
   case '海风来信，重新认识 IAVSE。':return locale==='en'?'A letter on the sea breeze. Meet IAVSE.':'海風の便り。IAVSE について。';
   case '网站更新与公告将在这里发布。':return locale==='en'?'Website news and updates will appear here.':'サイトの更新やお知らせをここでお届けします。';
   default:return text;
  }
 };
 const close=(event:MouseEvent<HTMLButtonElement>)=>{
  const owner=event.currentTarget.closest('[data-site-chrome], [data-announcement-host]');
  const next=owner&&Array.from(owner.querySelectorAll<HTMLElement>('[data-site-brand],.iavse-header__brand')).find(node=>node.getClientRects().length&&!node.closest('[inert]')&&!node.matches(':disabled'));
  dismiss();
  next?.focus({preventScroll:true});
 };
 const toggleLabel=locale==='zh'?(expanded?'收起公告':'全部公告'):locale==='ja'?(expanded?'閉じる':'すべて'):(expanded?'Show less':'All updates');
 return <aside className="site-announcement" aria-label={label} data-expanded={expanded}
  onKeyDown={event=>{
   if(event.key==='Escape'&&expanded){
    setExpanded(false);
    event.currentTarget.querySelector<HTMLButtonElement>('.notice-toggle')?.focus();
   }
  }}>
  <div className="site-announcement-viewport" role="region" aria-label={label} tabIndex={0}>
   <ul className="notice-edition">{value.items.map((item,index)=>{
    const text=title(item.title);
    const body=<><span>{text}</span><Icon name="arrow"/></>;
    return <li key={index} hidden={index!==0&&!expanded}>
     {item.url?(item.url.startsWith('/')?<Link prefetch={false} href={item.url} onClick={()=>setExpanded(false)}>{body}</Link>:
       <a href={item.url} target="_blank" rel="noopener noreferrer">{body}</a>):<span>{text}</span>}
    </li>;
   })}</ul>
  </div>
  <button type="button" className="site-announcement-close" onClick={close} aria-label={closeLabel}><Icon name="close"/></button>
  <span className="site-announcement-label"><Icon name="megaphone"/><span>{label}</span></span>
  <button type="button" className="notice-toggle" aria-label={toggleLabel} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
   <span>{toggleLabel}</span><b>{value.items.length}</b><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" fill="none"/></svg>
  </button>
 </aside>;
}
export function SiteAnnouncementOffset(){const {visible}=useContext(Context);return visible?<div className="site-announcement-offset" aria-hidden="true"/>:null;}
