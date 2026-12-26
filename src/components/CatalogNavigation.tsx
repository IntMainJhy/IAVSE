'use client';
import {useLayoutEffect,useRef,useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {useLocale} from './LocaleProvider';

export function CatalogNavigation({active,label,children,className='resource-hub-tabs',expandable=false}:{active:string;label:string;children:React.ReactNode;className?:string;expandable?:boolean}){
 const {t}=useLocale();
 const root=useRef<HTMLElement>(null);
 const [overflow,setOverflow]=useState(false),[expanded,setExpanded]=useState(false);
 useLayoutEffect(()=>setExpanded(false),[active]);
 useLayoutEffect(()=>{
  const nav=root.current;if(!nav)return;
  let frame=0,live=true;
  const hint=()=>nav.toggleAttribute('data-overflow',!expanded&&nav.scrollLeft+nav.clientWidth<nav.scrollWidth-1);
  const reveal=()=>{
   if(!live)return;
   if(expandable){
    // Measure against the full row so the toggle never creates its own overflow.
    if(!expanded)setOverflow(nav.scrollWidth>(nav.parentElement?.clientWidth??nav.clientWidth)+1);
    hint();
   }
   if(nav.scrollWidth<=nav.clientWidth)return;
   const selected=nav.querySelector<HTMLElement>('[aria-current]');if(!selected)return;
   const bounds=nav.getBoundingClientRect(),tab=selected.getBoundingClientRect();
   const edge=expandable?28:5;
   const delta=tab.left<bounds.left?tab.left-bounds.left-5:tab.right>bounds.right-edge?tab.right-bounds.right+edge:0;
   if(Math.abs(delta)>.5)nav.scrollLeft+=delta;
  };
  // Reveal the committed choice before paint; defer resize bursts to one read/write frame.
  reveal();
  const observer=new ResizeObserver(()=>{if(live&&!frame)frame=requestAnimationFrame(()=>{frame=0;reveal();});});
  observer.observe(nav);const selected=nav.querySelector<HTMLElement>('[aria-current]');if(selected)observer.observe(selected);
  if(expandable)nav.addEventListener('scroll',hint,{passive:true});
  return()=>{live=false;cancelAnimationFrame(frame);observer.disconnect();nav.removeEventListener('scroll',hint);};
 },[active,label,children,expandable,expanded,overflow]);
 return <>
  <nav ref={root} className={className} aria-label={label}>{children}</nav>
  {expandable&&overflow&&<button type="button" className="facet-expand" aria-expanded={expanded} aria-label={t(expanded?'收起筛选项':'展开筛选项')+' · '+label} onClick={()=>setExpanded(value=>!value)}>
   <ChevronDown aria-hidden="true" size={18}/>
  </button>}
 </>;
}
