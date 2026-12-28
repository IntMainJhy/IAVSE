'use client';
import {useState,useRef,useEffect,useMemo} from 'react';
import {SubmitCompetition} from './SubmitCompetition';
import {TeamBoard} from './TeamBoard';
import {SubscriptionPanel} from './SubscriptionPanel';
import {ArrowUpRight,BellRing,UsersRound,Clock3,Plus,Bookmark,CalendarDays,CalendarPlus,Check,ChevronDown,ChevronRight,ChevronLeft,Database,MapPin,Search,SlidersHorizontal,Trophy,X} from 'lucide-react';
import {canRecruit,todayInChina,eventDays,focusDate,makeCalendar,phaseOf,regionOf,matchesCompetition,matchesKind} from '@/lib/competitions/model.mjs';
import type {readCompetitions} from '@/lib/competitions/index.mjs';

type Section='calendar'|'teams'|'subscriptions'|'submit';
type Snapshot=ReturnType<typeof readCompetitions>;
type Entry={id:string;title:string;kind:string;sourceId:string;url:string;country:string;region:string;mode:string;start:string;end:string;deadline:string;summary:string;deadlineUrl?:string;entry?:string;aliases?:string[];alsoVia?:string[];keywords?:string;teamMin?:number;teamMax?:number;isArchive?:boolean};
type Say=(zh:string,en:string,ja:string)=>string;
const defaults={kind:'',area:'',country:'',city:'',mode:'',source:'',status:'',q:'',day:'',saved:''};
const bookmarkKey='iavse.competitions.v1';
const pageSize=12;
function place(item:Entry) {
  return [...new Set([item.country,item.region].filter(Boolean))].join(' · ');
}
function distinct(list:string[]) {
  return [...new Set(list.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh'));
}
function readFilters(){
  const params=new URLSearchParams(location.search);
  const next={...defaults};
  for (const key of Object.keys(next) as (keyof typeof next)[]) next[key]=(params.get(key)||'').slice(0,100);
  if (!/^\d{4}-(0[1-9]|1[0-2])(-[0-3]\d)?$/.test(next.day)) next.day='';
  return next;
}
function Picker({label,value,values,onChange}:{label:string;value:string;values:string[][];onChange:(s:string)=>void}){
  return <label className="ct-pick" data-applied={!!value}><select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
    <option value="">{label}</option>{values.map(([id,text])=><option key={id} value={id}>{text}</option>)}
  </select><ChevronDown size={15}/></label>;
}
function Month({records,today,locale,say,day,onDay}:{records:Entry[];today:string;locale:string;say:Say;day:string;onDay:(s:string)=>void}){
  const [month,setMonth]=useState((day||today).slice(0,7));
  useEffect(()=>{if(day)setMonth(day.slice(0,7))},[day]);
  const [year,m]=month.split('-').map(Number);
  const date=new Date(Date.UTC(year,m-1,1));
  const fmt=(d:Date)=>d.toISOString().slice(0,10);
  const first=(date.getUTCDay()+6)%7, length=new Date(Date.UTC(year,m,0)).getUTCDate();
  const dates=useMemo(()=>{
    const counts=new Map<string,number>();
    for(const row of records)for(const d of eventDays(row))counts.set(d,(counts.get(d)||0)+1);
    return counts;
  },[records]);
  function jump(delta:number){setMonth(fmt(new Date(Date.UTC(year,m-1+delta,1))).slice(0,7))}
  const title=date.toLocaleString(locale,{timeZone:'UTC',month:'long',year:'numeric'});
  const weekdays=say('一 二 三 四 五 六 日','M T W T F S S','月 火 水 木 金 土 日').split(' ');
  return <section className="ct-month" aria-label={say('按日筛选','Filter by date','日付で絞り込む')}>
    <div className="ct-month-top">
      <button onClick={()=>jump(-1)} aria-label={say('上个月','Previous month','前月')}><ChevronLeft size={18}/></button>
      <strong aria-live="polite">{title}</strong>
      <button onClick={()=>jump(1)} aria-label={say('下个月','Next month','翌月')}><ChevronRight size={18}/></button>
    </div>
    <div className="ct-days">{weekdays.map((v,i)=><span key={i}>{v}</span>)}
      {Array.from({length:first},(_,i)=><i key={'blank'+i}/>)}
      {Array.from({length},(_,i)=>{
        const key=month+'-'+String(i+1).padStart(2,'0'),count=dates.get(key)||0;
        return <button key={key} disabled={!count} data-today={key===today} aria-pressed={key===day} title={key+' · '+count} aria-label={key+' · '+count+say(' 场',' events',' 件')} onClick={()=>onDay(day===key?'':key)}>{i+1}</button>
      })}
    </div>
    <div className="ct-month-bottom"><button onClick={()=>{setMonth(today.slice(0,7));onDay('')}}>{say('回到本月','This month','今月に戻る')}</button>
      <button aria-pressed={month===day} onClick={()=>onDay(month===day?'':month)}>{say('查看整月','Filter month','月で絞る')} <ChevronRight size={14}/></button></div>
    <p>{say('标记开赛、结束和报名截止的日期。','Dots mark starts, ends and deadlines.','印は開始・終了・応募締切日です。')}</p>
  </section>;
}

export function CompetitionDirectory({data,locale}:{data:Snapshot;locale:string}){
  const say:Say=(zh,en,ja)=>locale==='zh'?zh:locale==='ja'?ja:en;
  const kinds:Record<string,string>={'':say('全部竞赛','All events','すべて'),hackathon:say('黑客松','Hackathons','ハッカソン'),national:say('国内大赛','China national','中国の全国大会'),platform:say('平台赛事','Platforms','プラットフォーム'),programming:say('编程竞赛','Programming','プログラミング'),innovation:say('创新创业','Innovation','イノベーション')};
  const modes:Record<string,string>={online:say('线上','Online','オンライン'),offline:say('线下','In person','現地'),hybrid:say('线上 + 线下','Hybrid','併用')};
  const statuses:Record<string,string>={week:say('7 天内截止','Due in 7 days','7 日以内'),deadline:say('报名未截止','Deadline ahead','締切前'),soon:say('即将开始','Upcoming','開催予定'),live:say('进行中','Ongoing','開催中'),closed:say('报名已截止','Entry closed','応募終了'),past:say('已结束','Ended','終了'),check:say('查看公告','See notice','告知を確認')};
  const [filters,setFilters]=useState(defaults);
  const [section,setSection]=useState<Section>('calendar');
  const [eventId,setEventId]=useState('');
  const [preset,setPreset]=useState(false);
  const [missing,setMissing]=useState(false);
  const [ready,setReady]=useState(false);
  const [view,setView]=useState(1);
  const [expanded,setExpanded]=useState(false),[showDates,setShowDates]=useState(false);
  const [saved,setSaved]=useState<string[]>([]),[localOnly,setLocalOnly]=useState(false);
  const modal=useRef<HTMLDialogElement>(null);
  const [selected,setSelected]=useState<Entry|null>(null);
  const {today,sources}=data;
  const items:Entry[]=data.items;
  const byId=new Map(sources.map(s=>[s.id,s]));
  const archives=items.some(row=>phaseOf(row,today)==='past');
  const countSaved=items.filter(row=>saved.includes(row.id)).length;
  const updated=Math.max(0,...sources.map(s=>s.updated));
  const autoCount=sources.filter(s=>s.auto).length;
  const daily=data.hours===24;
  const refreshed=sources.filter(s=>s.auto&&s.updated&&todayInChina(s.updated)===today).length;
  const syncStatus=say('今日已更新 '+refreshed+' / '+autoCount+' 个自动来源',refreshed+' of '+autoCount+' feeds updated today','本日 '+refreshed+' / '+autoCount+' 件更新');
  const displayTime=(at:number)=>new Date(at).toLocaleString(locale,{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Shanghai'});
  useEffect(()=>{
    const restore=()=>{
      const params=new URLSearchParams(location.search);
      const tab=params.get('view');
      const next=tab==='teams'||tab==='subscriptions'||tab==='submit'?tab:'calendar';
      const id=params.get('event')||'';
      const row=id?items.find(item=>item.id===id||item.aliases?.includes(id)):null;
      setFilters(readFilters());setView(1);setSection(next);
      setEventId(row?.id||'');setPreset(params.get('preset')==='1');
      setMissing(!!id&&!row);
      if(next==='calendar' && row)open(row);
      else modal.current?.close();
    };
    restore();
    try{
      const initial=JSON.parse(localStorage.getItem(bookmarkKey)||'[]');
      if(Array.isArray(initial)){
        const aliases=new Map(items.flatMap(i=>(i.aliases||[]).map(id=>[id,i.id] as const)));
        setSaved([...new Set(initial.filter(id=>typeof id==='string').map(id=>aliases.get(id)||id))]);
      }
    }catch{setLocalOnly(true)}
    setReady(true);
    window.addEventListener('popstate',restore);
    return ()=>window.removeEventListener('popstate',restore);
  },[items]);
  function navigate(next:Section,id='',fromFilter=false){
    modal.current?.close();
    const url=new URL(location.href);
    if(next==='calendar')url.searchParams.delete('view');else url.searchParams.set('view',next);
    if(id)url.searchParams.set('event',id);else url.searchParams.delete('event');
    if(fromFilter)url.searchParams.set('preset','1');else url.searchParams.delete('preset');
    if(url.href!==location.href)history.pushState(null,'',url);
    setSection(next);setEventId(id);setPreset(fromFilter);setMissing(false);
    setShowDates(false);
    window.scrollTo({top:0,behavior:'instant'});
  }
  function change(patch:Partial<typeof defaults>){
    const next={...filters,...patch};
    setFilters(next);setView(1);
    const url=new URL(location.href);
    for(const [key,value] of Object.entries(next))if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
    history.replaceState(null,'',url);
  }
  function star(id:string){
    const next=saved.includes(id)?saved.filter(x=>x!==id):[...saved,id];
    setSaved(next);
    try{localStorage.setItem(bookmarkKey,JSON.stringify(next))}catch{setLocalOnly(true)}
  }
  function open(item:Entry|null){
    if(item){
      const url=new URL(location.href);
      url.searchParams.set('event',item.id);
      if(url.href!==location.href)history.replaceState(null,'',url);
    }
    setSelected(item);
    modal.current?.showModal();
    modal.current?.scrollTo(0,0);
  }
  function dismiss(){
    const url=new URL(location.href);
    if(url.searchParams.has('event')&&!url.searchParams.has('view')){
      url.searchParams.delete('event');history.replaceState(null,'',url);
    }
  }
  const q=filters.q.trim().toLocaleLowerCase().replace(/\s+/g,'');
  const areas=items.filter(i=>!filters.area||regionOf(i)===filters.area);
  const countries=distinct(areas.map(i=>i.country));
  const cities=distinct(areas.filter(i=>!filters.country||i.country===filters.country).map(i=>i.region));
  const cutoff=Date.parse(today)+7*86400000;
  const dueSoon=(item:Entry)=>phaseOf(item,today)==='deadline'&&Date.parse(item.deadline)<cutoff;
  const closing=items.filter(dueSoon).length;
  const eligible=items.filter(row=>{
    const phase=phaseOf(row,today);
    return (!filters.status||filters.status===phase||filters.status==='week'&&dueSoon(row))
      && matchesCompetition(row,{...filters,kind:''})
      && (!filters.source||filters.source===row.sourceId||row.alsoVia?.includes(filters.source))
      && (!filters.saved||saved.includes(row.id))
      && (!q||[row.title,row.country,row.region,row.summary,row.keywords,kinds[row.kind],byId.get(row.sourceId)?.name,row.url,row.entry].join(' ').toLocaleLowerCase().replace(/\s+/g,'').includes(q));
  });
  const inKind=eligible.filter(row=>matchesKind(row,filters.kind));
  const results=inKind.filter(row=>!filters.day||eventDays(row).some(d=>d.startsWith(filters.day)));
  const page=Math.min(view,Math.max(1,Math.ceil(results.length/pageSize)));
  const activeSource=byId.get(filters.source);
  const controls=[filters.area,filters.country,filters.city,filters.source,filters.mode,filters.status].filter(Boolean).length;
  const reset=()=>change(defaults);
  const dayLabel=(value:string)=>new Date(value+'T00:00:00Z').toLocaleDateString(locale,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
  const schedule=(item:Entry)=>item.start?dayLabel(item.start)+(item.end&&item.end!==item.start?' – '+dayLabel(item.end):''):item.end?say('结束于 ','Ends ','終了日 ')+dayLabel(item.end):'';
  const detailsSource=selected&&byId.get(selected.sourceId);
  const {area,country,city,kind,mode}=filters;
  const canSubscribe=[area,country,city,kind,mode].some(Boolean);
  if(['week','deadline'].includes(filters.status))results.sort((a,b)=>a.deadline.localeCompare(b.deadline));
  const current=results.slice((page-1)*pageSize,page*pageSize);
  const tabs=[
    ['calendar',CalendarDays,say('发现赛事','Explore','大会を探す')],
    ['teams',UsersRound,say('组队大厅','Teams','チーム')],
    ['subscriptions',BellRing,say('我的订阅','Alerts','通知設定')]
  ] as const;
  const saveButton=(row:Entry)=><button className="ct-star" title={say('保存在这台设备','Save on device','この端末に保存')} aria-label={(saved.includes(row.id)?say('取消收藏','Unsave','保存を解除'):say('收藏','Save','保存'))+' '+row.title} aria-pressed={saved.includes(row.id)} onClick={()=>star(row.id)}><Bookmark size={19}/></button>;
  return <div className="ct">
    <header className="contest-heading">
      <div className="ct-mark"><Trophy size={31} strokeWidth={1.7}/></div>
      <div><h1>{say('竞赛日历','Competition calendar','大会カレンダー')}</h1>
        <button className="ct-update" title={say('来源及更新时间','Sources and updates','情報源と更新日時')+' · UTC+8'} onClick={()=>open(null)}><Database size={14}/>{updated?(daily?say('每日收录','Daily','毎日更新'):say('收录来源','Sources','情報源'))+' · '+displayTime(updated):say('查看收录来源','View sources','情報源を見る')}<ChevronRight size={14}/></button>
      </div>
      <div className="ct-actions">
        <button className="ct-mobile" hidden={section!=='calendar'} onClick={()=>setShowDates(!showDates)} aria-expanded={showDates} aria-label={say('按日期筛选','Filter dates','日付で絞る')}><CalendarDays size={19}/></button>
        <button className="ct-saved" aria-label={say('收藏','Saved','保存')+' '+countSaved} aria-pressed={section==='calendar'&&!!filters.saved} onClick={()=>{if(section!=='calendar')navigate('calendar');change({saved:filters.saved&&section==='calendar'?'':'1'})}}><Bookmark size={17}/><span>{say('收藏','Saved','保存')} {countSaved}</span></button>
        <button className="ct-add" aria-pressed={section==='submit'} onClick={()=>navigate('submit')}><Plus size={17}/>{say('投稿','Submit','投稿')}</button>
      </div>
      <nav className="ct-sections" aria-label={say('竞赛功能','Competition tools','大会メニュー')}>{tabs.map(([key,Icon,label])=>
        <a key={key} href={key==='calendar'?'/competitions':'/competitions?view='+key} aria-current={section===key?'page':undefined}
          onClick={e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();if(key!==section)navigate(key)}}>
          <Icon size={17}/>{label}
        </a>
      )}</nav>
    </header>
    {missing&&<p role="status">{say('原赛事已下架，暂时无法查看。','This event is no longer listed.','現在この大会は掲載されていません。')}</p>}
    {section==='submit'?<SubmitCompetition locale={locale} onBack={()=>navigate('calendar')}/>:
     section==='teams'?<TeamBoard key={eventId} items={items} locale={locale} initialId={eventId}/>:
     section==='subscriptions'?<SubscriptionPanel key={eventId} items={items} locale={locale} initialId={eventId} preset={preset?{area,country,city,kind,mode}:undefined}/>:
    <div className="ct-work">
      <div className="ct-list">
        <div className="ct-tools">
          <div className="ct-line">
            <label className="ct-search"><Search size={19}/><input type="search" maxLength={100} value={filters.q} aria-label={say('搜索竞赛、城市或平台','Search event, city or platform','大会・都市・主催者を検索')} placeholder={say('搜索竞赛、城市或平台','Search event, city or platform','大会・都市・主催者を検索')} onChange={e=>change({q:e.target.value})}/></label>
            <button className="ct-filter" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}><SlidersHorizontal size={16}/>{say('筛选','Filters','絞り込み')}{controls>0?' '+controls:''}</button>
          </div>
          <div className="ct-picks" data-open={expanded}>
            <Picker label={say('全部地区','All regions','全地域')} value={filters.area} onChange={area=>change({area,country:'',city:''})} values={[['cn',say('中国','China','中国')],['intl',say('海外','Overseas','海外')]]}/>
            {filters.area!=='cn'&&<Picker label={say('国家或地区','Country / region','国・地域')} value={filters.country} values={countries.map(c=>[c,c])} onChange={country=>change({country,city:''})}/>}
            {!!cities.length&&<Picker label={say('省份 / 城市','State / city','地域・都市')} value={filters.city} values={cities.map(c=>[c,c])} onChange={city=>change({city})}/>}
            <Picker label={say('参赛形式','Format','形式')} value={filters.mode} onChange={mode=>change({mode})} values={Object.entries(modes)}/>
            <Picker label={say('全部来源','Source','情報源')} value={filters.source} onChange={source=>change({source})} values={sources.map(s=>[s.id,s.name])}/>
            <Picker label={say('全部状态','Status','状態')} value={filters.status} onChange={status=>change({status})} values={Object.entries(statuses).filter(([k])=>k!=='past'||archives)}/>
          </div>
        </div>
        <div className="ct-kinds" role="group" aria-label={say('竞赛分类','Type','種別')}>{Object.entries(kinds).filter(([key])=>!key||items.some(i=>i.kind===key)).map(([key,value])=><button key={key} aria-pressed={filters.kind===key} onClick={()=>change({kind:key})}>{value}</button>)}</div>

        <div className="ct-summary">
          <span role="status">{results.length}{say(' 场赛事',' events',' 件')}</span>
          {!Object.values({...filters,status:''}).some(Boolean)&&['','week'].includes(filters.status)&&closing>0&&<button className="ct-due" aria-pressed={filters.status==='week'} onClick={()=>change({status:filters.status==='week'?'':'week'})}>
            <Clock3 size={14}/>{say('7 天内截止','Due in 7 days','7 日以内に締切')} <b>{closing}</b>
          </button>}
          {filters.day&&<button className="ct-chip" onClick={()=>change({day:''})}>{filters.day}<X size={14}/></button>}
          {activeSource&&<a href={activeSource.url} target="_blank" rel="noopener noreferrer">{activeSource.name}<ArrowUpRight size={14}/></a>}
          {canSubscribe&&<button className="ct-track" onClick={()=>navigate('subscriptions','',true)}><BellRing size={15}/>{say('订阅筛选条件','Subscribe to filters','条件を登録')}</button>}
          {Object.values(filters).some(Boolean)&&<button className="ct-reset" onClick={reset}>{say('清空筛选','Reset','リセット')}</button>}
        </div>
        {localOnly&&<p>{say('浏览器存储不可用，收藏仅在本页有效。','Storage is unavailable. Saves last for this page only.','このページでのみ保存できます。')}</p>}
        <div className="ct-results" aria-busy={!ready}>
          {current.map(row=>{
            const focus=focusDate(row,today),phase=phaseOf(row,today);
            const source=byId.get(row.sourceId);
            const code=row.title.match(/^【([\w.\-]+)】\s*(?=\S)/);
            const daysLeft=phase==='deadline'?(Date.parse(row.deadline)-Date.parse(today))/86400000:null;
            const label=phase==='deadline'?say('报名截止','Entry deadline','応募締切'):row.start?say('开赛','Start','開始日'):row.end?say('结束','End','終了日'):say('报名截止','Entry deadline','応募締切');
            return <article key={row.id} className="contest-result" data-phase={phase}>
              <div className="ct-date">{focus?<><strong>{focus.slice(5,7)}<i>/</i>{focus.slice(-2)}</strong><span>{label}{today.slice(0,4)!==focus.slice(0,4)?' '+focus.slice(0,4):''}</span></>:<><Trophy size={21}/><span>{say('见公告','Notice','告知')}</span></>}</div>
              <div className="ct-entry">
                <div className="ct-tags"><span>{kinds[row.kind]}</span><b>{daysLeft===0?say('今日截止','Due today','本日締切'):daysLeft&&daysLeft<=7?say(daysLeft+' 天后截止',daysLeft+'d left','残り '+daysLeft+' 日'):statuses[phase]}</b></div>
                <h2><button onClick={()=>open(row)} aria-label={row.title}>{code?row.title.slice(code[0].length):row.title}</button></h2>
                <div className="ct-meta">
                  {code&&<span>{code[1]}</span>}
                  {place(row)&&<span><MapPin size={14}/>{place(row)}</span>}
                  {modes[row.mode]&&<span>{modes[row.mode]}</span>}
                  {row.teamMin&&<span><UsersRound size={14}/>{row.teamMin}–{row.teamMax}{say(' 人',' members',' 人')}</span>}
                  {source&&<a href={source.id==='community'?row.url:source.url} target="_blank" rel="noopener noreferrer">{source.name}</a>}
                </div>
              </div>
              <div className="ct-controls">{phase==='deadline'&&<button className="ct-quick" title={say('报名提醒','Deadline alert','締切通知')} aria-label={say('提醒我','Remind me','通知する')+' · '+row.title} onClick={()=>navigate('subscriptions',row.id)}><BellRing size={18}/></button>}
                {canRecruit(row,today)&&row.kind!=='programming'&&<button className="ct-quick ct-team" title={say('找队友','Find teammates','仲間を探す')} aria-label={say('找队友','Find teammates','仲間を探す')+' · '+row.title} onClick={()=>navigate('teams',row.id)}><UsersRound size={18}/></button>}
                {saveButton(row)}<a aria-label={row.title+' · '+say('原始页面','Event link','大会サイト')} target="_blank" rel="noopener noreferrer" href={row.url}><ArrowUpRight size={19}/></a></div>
            </article>;
          })}
        </div>
        {!results.length&&<div className="ct-empty"><CalendarDays size={32}/><h2>{filters.saved&&!countSaved?say('还没有收藏的竞赛','No saved events yet','保存済みの大会はありません'):say('没有符合条件的竞赛','No matching events','該当する大会はありません')}</h2><button onClick={reset}>{say('查看全部竞赛','Browse all events','すべて表示')}</button><button onClick={()=>navigate('submit')}>{say('投稿新赛事','Suggest an event','大会を投稿')}</button></div>}
        {results.length>pageSize&&<div className="ct-pages">
          {[-1,1].map(delta=><button key={delta} disabled={delta<0?page===1:page*pageSize>=results.length} onClick={()=>{setView(page+delta);document.querySelector('.ct-work')?.scrollIntoView({block:'start',behavior:'instant'})}}>{delta<0?say('上一页','Previous','前へ'):say('下一页','Next','次へ')}</button>)}
          <b>{page} / {Math.ceil(results.length/pageSize)}</b></div>}
      </div>
      <aside className="ct-rail" aria-label={say('日历与来源','Calendar and sources','日程・情報源')} data-open={showDates}>
        <Month records={inKind} today={today} locale={locale} say={say} day={filters.day} onDay={day=>{change({day});setShowDates(false)}}/>
        <section className="ct-sources">
          <div><h2>{say('赛事来源','Sources','情報源')}</h2><button onClick={()=>open(null)}>{say('全部','View all','すべて')} {sources.length}<ChevronRight size={14}/></button></div>
          {!!data.hours&&<p className="ct-sync" data-fresh={refreshed===autoCount}><Database size={14}/>{syncStatus}</p>}
          {sources.filter(s=>s.count).sort((a,b)=>b.count-a.count).slice(0,5).map(source=><button className="ct-source" key={source.id} aria-pressed={filters.source===source.id} onClick={()=>{change({...defaults,source:filters.source===source.id?'':source.id});document.querySelector('.ct')?.scrollIntoView({block:'start'})}}>
            <span>{source.name}</span><span>{source.count}</span>
          </button>)}
        </section>
      </aside>
    </div>}
    <dialog ref={modal} onClose={dismiss} className="ct-modal" aria-labelledby="ct-title" onClick={e=>{if(e.target===modal.current)modal.current.close()}}>
      <div className="ct-modal-inner">
        <button className="ct-close" aria-label={say('关闭','Close','閉じる')} onClick={()=>modal.current?.close()}><X size={19}/></button>
        {selected&&detailsSource?<><div className="ct-tags"><span>{kinds[selected.kind]}</span><b>{statuses[phaseOf(selected,today)]}</b></div>
          {saveButton(selected)}<h2 id="ct-title">{selected.title}</h2>
          {selected.summary&&<p>{selected.summary}</p>}
          <dl>
            {[ [say('比赛日期','Dates','開催日'),schedule(selected)], [say('报名截止','Apply by','応募締切'),selected.deadline?dayLabel(selected.deadline):''], [say('地区与形式','Where','地域・形式'),[place(selected),modes[selected.mode]].filter(Boolean).join(' · ')] ].map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value||say('以赛事公告为准','Check the event page','公式情報を確認')}</dd></div>)}
            {selected.deadlineUrl&&<div><dt>{say('报名日期依据','Deadline source','締切日の出典')}</dt><dd><a href={selected.deadlineUrl} target="_blank" rel="noopener noreferrer">{say('查看官方说明','Official notice','公式案内')}<ArrowUpRight size={15}/></a></dd></div>}
            {selected.teamMin&&<div><dt>{say('每队人数','Team size','チーム人数')}</dt><dd>{selected.teamMin}–{selected.teamMax}</dd></div>}
            <div><dt>{say('收录来源','Via','出典')}</dt><dd><a href={detailsSource.id==='community'?selected.url:detailsSource.url} target="_blank" rel="noopener noreferrer">{detailsSource.name}<ArrowUpRight size={15}/></a></dd></div>
          </dl>
          <p>{say('日期按日历日展示。报名资格、具体时区和截止时刻请核对赛事原页。','Check the original listing for eligibility, time zones and cutoffs.','資格・締切時刻・タイムゾーンは公式案内をご確認ください。')}</p>
          {!['closed','past'].includes(phaseOf(selected,today))&&(!selected.deadline||selected.deadline>=today)&&<div className="ct-connect">
            {canRecruit(selected,today)&&<button onClick={()=>navigate('teams',selected.id)}><UsersRound size={17}/>{say('找队友','Find teammates','仲間を探す')}</button>}
            <button onClick={()=>navigate('subscriptions',selected.id)}><BellRing size={17}/>{say('报名截止提醒','Deadline alert','締切通知')}</button>
          </div>}
          <div className="ct-footer">{selected.entry&&phaseOf(selected,today)==='deadline'&&<a className="ct-primary" target="_blank" rel="noopener noreferrer" href={selected.entry}>{say('前往报名','Register','参加登録')}<ArrowUpRight size={17}/></a>}<a className={selected.entry&&phaseOf(selected,today)==='deadline'?'':'ct-primary'} target="_blank" rel="noopener noreferrer" href={selected.url}>{say('查看赛事原页','Visit event','大会サイト')}<ArrowUpRight size={17}/></a>
            {(selected.deadline||selected.start)&&<a download={selected.id+'.ics'} href={'data:text/calendar;charset=utf-8,'+encodeURIComponent(makeCalendar(selected,say('报名截止 · ','Apply by · ','締切 · ')))}><CalendarPlus size={16}/>{say('加入日历','Add to calendar','カレンダー')}</a>}
          </div>
        </>:<><h2 id="ct-title">{say('收录来源','Event sources','情報源')}</h2>
          <p>{daily?say(autoCount+' 个来源每天自动收录。北京时间零点后检查，失败时保留上次结果并重试。',autoCount+' automatic feeds refresh daily after midnight (UTC+8). Failed feeds keep the last snapshot and retry.',autoCount+' 件の配信元を毎日 0 時以降（UTC+8）に確認します。失敗時は前回の情報を保持し再試行します。'):data.hours?say('自动来源每 '+data.hours+' 小时检查一次。更新失败时保留上次结果。','Automated sources are checked every '+data.hours+' hours. Failed sources keep their last results.','自動取得は '+data.hours+' 時間ごとです。失敗時は前回の情報を表示します。'):say('自动更新已暂停。','Automatic updates paused.','自動更新を停止しています。')}{say('精选赛事由人工核实。','Other listings are curated.','ほかは手動確認です。')}</p>
          {!!data.hours&&<p className="ct-sync" data-fresh={refreshed===autoCount}><Database size={14}/>{syncStatus}</p>}
          {sources.map(s=><div key={s.id} className="ct-origin">
            <div><a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}<ArrowUpRight size={15}/></a>
              <small>{s.auto?(s.failed?say('更新失败 · ','Failed · ','更新失敗 · '):'')+(s.updated?displayTime(s.updated)+' UTC+8':say('等待同步','Not yet synced','同期待ち')):s.id==='community'?say('已审核投稿','Reviewed','承認済み'):say('人工精选','Curated','手動選定')}</small></div>
            <button onClick={()=>{if(section!=='calendar')navigate('calendar');change({...defaults,source:s.id});modal.current?.close()}}>{filters.source===s.id?<Check size={16}/>:s.count}<ChevronRight size={15}/></button>
          </div>)}
        </>}
      </div>
    </dialog>
  </div>;
}
