'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight, ChevronLeft, ChevronRight, Pause, Play} from 'lucide-react';
import {competitionHighlights} from '@/lib/competitions/highlights.mjs';
import type {Entry} from './CompetitionDirectory';
import './spotlight.css';

type Props={
  items:Entry[];
  today:string;
  locale:string;
  kinds:Record<string,string>;
  onOpen:(row:Entry)=>void;
};

function artwork(item:Entry){
  if(/星系|天文|航天|太空|物理|宇宙|space|astro/i.test(item.title))return 'observatory';
  if(item.kind==='national'||/高校|大学|校园|学院/.test(item.title))return 'campus';
  if(item.kind==='hackathon'||/城市|设计|商赛/.test(item.title))return 'harbor';
  return 'summit';
}

export function CompetitionSpotlight({items,today,locale,kinds,onOpen}:Props){
  const say=(zh:string,en:string,ja:string)=>locale==='zh'?zh:locale==='ja'?ja:en;
  const slides=useMemo(()=>competitionHighlights(items,today),[items,today]);
  const [position,setPosition]=useState(0);
  const [paused,setPaused]=useState(false);
  const [hover,setHover]=useState(false);
  const [holding,setHolding]=useState(false);
  const [visible,setVisible]=useState(false);
  const root=useRef<HTMLElement>(null);
  const touch=useRef<{x:number;y:number}|null>(null);
  const dragged=useRef(false);
  const count=slides.length;
  const index=count?position%count:0;
  const playing=count>1&&visible&&!hover&&!holding&&!paused;

  useEffect(()=>{
    if(!root.current||count<2)return;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const preference=()=>setPaused(reduced.matches);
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
    const timer=setInterval(()=>setPosition(i=>(i+1)%count),7500);
    return ()=>clearInterval(timer);
  },[playing,count]);

  if(!count)return null;
  const {item,reason}=slides[index];
  const change=(next:number)=>{
    setPaused(true);
    setPosition((next+count)%count);
  };
  const topic=reason==='registration'?say('新开放报名','Registration opened','応募開始'):
    reason==='listed'?say('新收录','New listing','新着'):say('近期赛事','Coming up','注目の大会');
  const label=say('近期赛事','Competition highlights','注目の大会');
  const prev=say('上一场','Previous event','前の大会'),next=say('下一场','Next event','次の大会');
  const toggle=paused?say('继续轮播','Resume slideshow','自動再生を再開'):say('暂停轮播','Pause slideshow','自動再生を停止');
  const date=new Date(item.deadline+'T00:00:00Z').toLocaleDateString(locale,{
    month:'short',day:'numeric',year:today.slice(0,4)===item.deadline.slice(0,4)?undefined:'numeric',timeZone:'UTC'
  });
  return <section className="ct-feature" ref={root} data-scene={artwork(item)} aria-label={label}
    aria-roledescription={say('轮播图','carousel','カルーセル')}
    onPointerEnter={e=>{if(e.pointerType==='mouse')setHover(true)}} onPointerLeave={()=>setHover(false)}
    onFocus={event=>{if(event.target.matches(':focus-visible'))setPaused(true)}}
    onKeyDown={event=>{
      if(count>1&&['ArrowLeft','ArrowRight'].includes(event.key)){
        event.preventDefault();
        change(index+(event.key==='ArrowLeft'?-1:1));
      }
    }}>
    <button type="button" className="ct-feature-link" aria-haspopup="dialog"
      onPointerDown={e=>{
        dragged.current=false;
        if(count>1&&e.isPrimary){
          setHolding(true);
          touch.current={x:e.clientX,y:e.clientY};
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }}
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
        setPaused(true);
        onOpen(item);
      }}>
      <span className="ct-feature-content" key={item.id} aria-live={paused?'polite':'off'} aria-atomic="true">
        <span className="ct-feature-topic">{topic}<i/>{kinds[item.kind]}</span>
        <strong>{item.title}</strong>
        <span className="ct-feature-date">{locale==='en'&&'Apply by '}<time dateTime={item.deadline}>{date}</time> {say('报名截止','','応募締切')}<ArrowRight size={17}/></span>
      </span>
    </button>
    {count>1&&<div className="ct-feature-controls">
      <button type="button" aria-label={prev} onClick={()=>change(index-1)}><ChevronLeft size={17}/></button>
      <span>{index+1} / {count}</span>
      <button type="button" aria-label={next} onClick={()=>change(index+1)}><ChevronRight size={17}/></button>
      <button type="button" aria-label={toggle} onClick={()=>setPaused(!paused)}>{paused?<Play size={14}/>:<Pause size={14}/>}</button>
    </div>}
  </section>;
}
