'use client';
import {useEffect,useId,useState} from 'react';
import {useLocale} from './LocaleProvider';
import {Icon} from './Icons';

type Heading={id:string;text:string;level?:number};

export function SectionLinks({headings}:{headings:Heading[]}){
 const [active,setActive]=useState(headings[0]?.id||'');
 useEffect(()=>{
  if(!('IntersectionObserver' in window))return;
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting)setActive(entry.target.id);
  },{rootMargin:'-12% 0px -65% 0px'});
  for(const heading of headings){
   const node=document.getElementById(heading.id);
   if(node)observer.observe(node);
  }
  return()=>observer.disconnect();
 },[headings]);
 return <>{headings.map(h=><a key={h.id} href={'#'+h.id} data-level={h.level||2} aria-current={active===h.id?'location':undefined} onClick={()=>setActive(h.id)}>{h.text}</a>)}</>;
}

export function DocumentOutline({headings}:{headings:Heading[]}){
 const {t}=useLocale(),[expanded,setExpanded]=useState(false),id=useId();
 return <nav className="document-outline" aria-label={t('文档大纲')}>
  <strong>{t('文档大纲')}</strong>
  {headings.length?<><button type="button" aria-expanded={expanded} aria-controls={id} onClick={()=>setExpanded(!expanded)}>{t('文档大纲')}<Icon name="chevron-down"/></button>
   <div id={id}><SectionLinks headings={headings}/></div></>:<p>{t('本文暂无目录。')}</p>}
 </nav>;
}

export function DocumentShare({path}:{path:string}){
 const {t}=useLocale(),[status,setStatus]=useState('');
 useEffect(()=>{
  if(!status)return;
  const timer=window.setTimeout(()=>setStatus(''),4500);
  return()=>window.clearTimeout(timer);
 },[status]);
 async function copyLink(){
  try{
   await navigator.clipboard.writeText(new URL(path,location.origin).href);
   setStatus('链接已复制');
  }catch{setStatus('复制失败，请从浏览器地址栏复制链接。')}
 }
 return <div className="document-share"><button type="button" className="space-btn" onClick={copyLink}>
  <Icon name={status==='链接已复制'?'check':'link'}/>{t('复制链接')}
 </button><span role="status">{status&&t(status)}</span></div>;
}
