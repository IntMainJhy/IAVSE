'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowUpRight,CalendarDays} from 'lucide-react';
import {competitionHighlights,reviewedBanner} from '@/lib/competitions/highlights.mjs';
import type {Entry} from './CompetitionDirectory';
import './spotlight.css';

type Props={
  items:Entry[];
  today:string;
  locale:string;
  kinds:Record<string,string>;
  onOpen:(row:Entry,poster?:string)=>void;
};

function artwork(item:Entry){
  if(/星系|天文|航天|太空|物理|宇宙|space|astro/i.test(item.title))return 'observatory';
  if(item.kind==='national'||/高校|大学|校园|学院/.test(item.title))return 'campus';
  if(item.kind==='hackathon'||/城市|设计|商赛/.test(item.title))return 'harbor';
  return 'summit';
}

// Two reviewed posters already have the event name in the artwork. Keep
// their lettering clear and give unknown posters a readable title by default.
const letteredPosters=new Map([
  ['https://science.tencent.com/dayanAI4S/activity/4ifvqt/','center'],
  ['https://imperial-ai-hackathon.devpost.com/','upper'],
]);

export function CompetitionSpotlight({items,today,locale,kinds,onOpen}:Props){
  const say=(zh:string,en:string,ja:string)=>locale==='zh'?zh:locale==='ja'?ja:en;
  const slides=useMemo(()=>competitionHighlights(items,today),[items,today]);
  const [position,setPosition]=useState(0);
  const [reduced,setReduced]=useState(false);
  const [focused,setFocused]=useState(false);
  const [hover,setHover]=useState(false);
  const [holding,setHolding]=useState(false);
  const [visible,setVisible]=useState(false);
  const [media,setMedia]=useState<Record<string,'poster'|'illustration'>>({});
  const root=useRef<HTMLElement>(null);
  const image=useRef<HTMLImageElement>(null);
  const touch=useRef<{x:number;y:number}|null>(null);
  const dragged=useRef(false);
  const count=slides.length;
  const index=count?position%count:0;
  const activeId=slides[index]?.item.id;
  const playing=count>1&&visible&&!hover&&!holding&&!focused&&!reduced;

  useEffect(()=>{
    const element=image.current;
    if(!element||!activeId)return;
    // The browser can finish a cached request before React hydrates the page.
    const update=()=>setMedia(m=>({...m,[activeId]:element.naturalWidth?'poster':'illustration'}));
    if(element.complete){update();return;}
    element.addEventListener('load',update);
    element.addEventListener('error',update);
    return ()=>{
      element.removeEventListener('load',update);
      element.removeEventListener('error',update);
    };
  },[activeId]);

  useEffect(()=>{
    if(!root.current||count<2)return;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const preference=()=>setReduced(reduced.matches);
    preference();
    let inView=false;
    const sync=()=>setVisible(inView&&!document.hidden);
    const observer=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;sync()});
    observer.observe(root.current);
    reduced.addEventListener('change',preference);
    document.addEventListener('visibilitychange',sync);
    return ()=>{
      observer.disconnect();
      reduced.removeEventListener('change',preference);
      document.removeEventListener('visibilitychange',sync);
    };
  },[count]);
  useEffect(()=>{
    if(!playing)return;
    const timer=setInterval(()=>{
      if(!root.current?.closest('.ct')?.querySelector('dialog[open]'))setPosition(i=>(i+1)%count);
    },7500);
    return ()=>clearInterval(timer);
  },[playing,count,index]);

  if(!count)return null;
  const {item,reason}=slides[index];
  const posterUrl=(id:string)=>'/competitions/posters/'+id;
  const nextItem=slides[(index+1)%count].item;
  const state=media[item.id]||'loading';
  const checkDate=!!reviewedBanner(item);
  const lettering=letteredPosters.get(item.url);
  const layout=state!=='poster'?'sketch':checkDate?'art':lettering?'lettered':'photo';
  const change=(next:number)=>setPosition((next+count)%count);
  const topic=reason==='registration'?say('新开放报名','Registration opened','応募開始'):
    reason==='listed'?say('新收录','New listing','新着'):say('近期赛事','Coming up','注目の大会');
  const label=say('近期赛事','Competition highlights','注目の大会');
  const date=new Date(item.deadline+'T00:00:00Z').toLocaleDateString(locale,{
    month:'short',day:'numeric',year:today.slice(0,4)===item.deadline.slice(0,4)?undefined:'numeric',timeZone:'UTC'
  });
  return <section className="ct-feature" ref={root} data-scene={artwork(item)} data-media={state} data-layout={layout} data-focus={lettering} aria-label={label}
    aria-roledescription={say('轮播图','carousel','カルーセル')}
    onPointerEnter={e=>{if(e.pointerType==='mouse')setHover(true)}} onPointerLeave={()=>setHover(false)}
    onFocus={event=>setFocused(event.target.matches(':focus-visible'))} onBlur={()=>setFocused(false)}
    onKeyDown={event=>{
      if(count>1&&!event.altKey&&!event.metaKey&&['ArrowLeft','ArrowRight'].includes(event.key)){
        event.preventDefault();
        change(index+(event.key==='ArrowLeft'?-1:1));
      }
    }}>
    <button type="button" className="ct-feature-link" aria-haspopup="dialog"
      onPointerDown={e=>{
        dragged.current=false;
        if(count>1&&e.isPrimary&&e.button===0){
          setHolding(true);
          touch.current={x:e.clientX,y:e.clientY};
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={()=>{touch.current=null;setHolding(false)}}
      onLostPointerCapture={e=>{if(e.isPrimary){touch.current=null;setHolding(false)}}}
      onPointerUp={e=>{
        const start=touch.current;
        if(!start||!e.isPrimary)return;
        touch.current=null;
        setHolding(false);
        const dx=e.clientX-start.x;
        if(Math.abs(dx)>38&&Math.abs(dx)>Math.abs(e.clientY-start.y)*1.5){
          dragged.current=true;
          change(index+(dx<0?1:-1));
        }
      }}
      onClick={e=>{
        if(dragged.current&&e.detail){dragged.current=false;return;}
        onOpen(item,state==='poster'?posterUrl(item.id):undefined);
      }}>
      <span className="ct-feature-art" aria-hidden="true">
        <img ref={image} key={item.id} src={posterUrl(item.id)} alt="" draggable={false} decoding="async"/>
      </span>
      <span className="ct-feature-content" key={item.id} aria-live={playing?'off':'polite'} aria-atomic="true">
        <span className="ct-feature-topic">{topic}<i/>{kinds[item.kind]}</span>
        <strong data-long={item.title.length>31}>{item.title}</strong>
        <span className="ct-feature-foot">
          <span className="ct-feature-date">
            <CalendarDays size={16} aria-hidden="true"/>
            {checkDate?say('截止时间以报名页为准','See entry page for date','応募ページで締切を確認'):
              <span>{locale==='en'&&'Apply by '}<time dateTime={item.deadline}>{date}</time> {say('报名截止','','応募締切')}</span>}
          </span>
          <span className="ct-feature-action">{say('查看详情','Details','詳細')}<ArrowUpRight size={16} aria-hidden="true"/></span>
        </span>
      </span>
    </button>
    {visible&&count>1&&<img hidden alt="" fetchPriority="low" src={posterUrl(nextItem.id)}/>}
  </section>;
}
