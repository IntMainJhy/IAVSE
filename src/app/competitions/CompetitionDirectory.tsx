'use client';
import {useState,useRef,useEffect,useMemo} from 'react';
import {ArrowUpRight,Bookmark,CalendarDays,CalendarPlus,Check,ChevronDown,ChevronRight,ChevronLeft,Database,MapPin,Search,SlidersHorizontal,Trophy,X} from 'lucide-react';
import {eventDays,focusDate,makeCalendar,phaseOf} from '@/lib/competitions/model.mjs';
import type {readCompetitions} from '@/lib/competitions/index.mjs';

type Snapshot=ReturnType<typeof readCompetitions>;
type Entry={id:string;title:string;kind:string;sourceId:string;url:string;country:string;region:string;mode:string;start:string;end:string;deadline:string;summary:string};
type Say=(zh:string,en:string,ja:string)=>string;
const defaults={kind:'',area:'',country:'',city:'',mode:'',source:'',status:'',q:'',day:'',saved:''};
const bookmarkKey='iavse.competitions.v1';
const pageSize=12;
function regionOf(item:Entry){
  return item.country==='中国'?'cn':item.country?'intl':'';
}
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
  const statuses:Record<string,string>={deadline:say('报名未截止','Deadline ahead','締切前'),soon:say('即将开始','Upcoming','開催予定'),live:say('进行中','Ongoing','開催中'),closed:say('报名已截止','Entry closed','応募終了'),past:say('已结束','Ended','終了'),check:say('查看公告','See notice','告知を確認')};
  const [filters,setFilters]=useState(defaults);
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
  const displayTime=(at:number)=>new Date(at).toLocaleString(locale,{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Shanghai'});
  useEffect(()=>{
    const restore=()=>{setFilters(readFilters());setView(1)};
    restore();
    try{const initial=JSON.parse(localStorage.getItem(bookmarkKey)||'[]');if(Array.isArray(initial))setSaved(initial.filter(id=>typeof id==='string'))}catch{setLocalOnly(true)}
    setReady(true);
    window.addEventListener('popstate',restore);
    return ()=>window.removeEventListener('popstate',restore);
  },[]);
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
    setSelected(item);
    modal.current?.showModal();
    modal.current?.scrollTo(0,0);
  }
  const q=filters.q.trim().toLocaleLowerCase();
  const areas=items.filter(i=>!filters.area||regionOf(i)===filters.area);
  const countries=distinct(areas.map(i=>i.country));
  const cities=distinct(areas.filter(i=>!filters.country||i.country===filters.country).map(i=>i.region));
  const eligible=items.filter(row=>{
    const phase=phaseOf(row,today);
    return (!filters.status||filters.status===phase)
      && (!filters.country||row.country===filters.country)
      && (!filters.area||regionOf(row)===filters.area)
      && (!filters.city||row.region===filters.city)
      && (!filters.source||filters.source===row.sourceId)
      && (!filters.saved||saved.includes(row.id))
      && (!filters.mode||row.mode===filters.mode)
      && (!q||[row.title,row.country,row.region,row.summary,kinds[row.kind],byId.get(row.sourceId)?.name].join(' ').toLocaleLowerCase().includes(q));
  });
  const inKind=eligible.filter(row=>!filters.kind||row.kind===filters.kind||
    (filters.kind==='national'&&row.sourceId==='lanqiao')||
    (filters.kind==='platform'&&['nowcoder','codeforces','atcoder'].includes(row.sourceId)));
  const results=inKind.filter(row=>!filters.day||eventDays(row).some(d=>d.startsWith(filters.day)));
  const page=Math.min(view,Math.max(1,Math.ceil(results.length/pageSize)));
  const activeSource=byId.get(filters.source);
  const controls=[filters.area,filters.country,filters.city,filters.source,filters.mode,filters.status].filter(Boolean).length;
  const reset=()=>change(defaults);
  const dayLabel=(value:string)=>new Date(value+'T00:00:00Z').toLocaleDateString(locale,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
  const schedule=(item:Entry)=>item.start?dayLabel(item.start)+(item.end&&item.end!==item.start?' – '+dayLabel(item.end):''):item.end?say('结束于 ','Ends ','終了日 ')+dayLabel(item.end):'';
  const detailsSource=selected&&byId.get(selected.sourceId);
  const saveButton=(row:Entry)=><button className="ct-star" title={say('保存在这台设备','Save on device','この端末に保存')} aria-label={(saved.includes(row.id)?say('取消收藏','Unsave','保存を解除'):say('收藏','Save','保存'))+' '+row.title} aria-pressed={saved.includes(row.id)} onClick={()=>star(row.id)}><Bookmark size={19}/></button>;
  return <div className="ct">
    <header className="contest-heading">
      <div className="ct-mark"><Trophy size={31} strokeWidth={1.7}/></div>
      <div><h1>{say('竞赛日历','Competition calendar','大会カレンダー')}</h1>
        <button className="ct-update" title={say('来源及更新时间','Sources and updates','情報源と更新日時')+' · UTC+8'} onClick={()=>open(null)}><Database size={14}/>{updated?say('来源 · ','Sources · ','情報源 · ')+displayTime(updated):say('查看收录来源','View sources','情報源を見る')}<ChevronRight size={14}/></button>
      </div>
      <div className="ct-actions">
        <button className="ct-mobile" onClick={()=>setShowDates(!showDates)} aria-expanded={showDates} aria-label={say('按日期筛选','Filter dates','日付で絞る')}><CalendarDays size={19}/></button>
        <button aria-pressed={!!filters.saved} onClick={()=>change({saved:filters.saved?'':'1'})}><Bookmark size={17}/>{say('收藏','Saved','保存')} {countSaved}</button>
      </div>
    </header>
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
          {filters.day&&<button className="ct-chip" onClick={()=>change({day:''})}>{filters.day}<X size={14}/></button>}
          {activeSource&&<a href={activeSource.url} target="_blank" rel="noopener noreferrer">{activeSource.name}<ArrowUpRight size={14}/></a>}
          {Object.values(filters).some(Boolean)&&<button className="ct-reset" onClick={reset}>{say('清空筛选','Reset','リセット')}</button>}
        </div>
        {localOnly&&<p>{say('浏览器存储不可用，收藏仅在本页有效。','Storage is unavailable. Saves last for this page only.','このページでのみ保存できます。')}</p>}
        <div className="ct-results" aria-busy={!ready}>
          {results.slice((page-1)*pageSize,page*pageSize).map(row=>{
            const focus=focusDate(row,today),phase=phaseOf(row,today);
            const source=byId.get(row.sourceId);
            const label=phase==='deadline'?say('报名截止','Entry deadline','応募締切'):row.start?say('开赛','Start','開始日'):row.end?say('结束','End','終了日'):say('报名截止','Entry deadline','応募締切');
            return <article key={row.id} className="contest-result" data-phase={phase}>
              <div className="ct-date">{focus?<><strong>{focus.slice(5,7)}<i>/</i>{focus.slice(-2)}</strong><span>{label}{today.slice(0,4)!==focus.slice(0,4)?' '+focus.slice(0,4):''}</span></>:<><Trophy size={21}/><span>{say('见公告','Notice','告知')}</span></>}</div>
              <div className="ct-entry">
                <div className="ct-tags"><span>{kinds[row.kind]}</span><b>{phase==='deadline'&&row.deadline===today?say('今日截止','Due today','本日締切'):statuses[phase]}</b></div>
                <h2><button onClick={()=>open(row)}>{row.title}</button></h2>
                <div className="ct-meta">
                  {place(row)&&<span><MapPin size={14}/>{place(row)}</span>}
                  {modes[row.mode]&&<span>{modes[row.mode]}</span>}
                  {source&&<a href={source.url} target="_blank" rel="noopener noreferrer">{source.name}</a>}
                </div>
              </div>
              <div className="ct-controls">{saveButton(row)}<a aria-label={row.title+' · '+say('原始页面','Event link','大会サイト')} target="_blank" rel="noopener noreferrer" href={row.url}><ArrowUpRight size={19}/></a></div>
            </article>;
          })}
        </div>
        {!results.length&&<div className="ct-empty"><CalendarDays size={32}/><h2>{filters.saved&&!countSaved?say('还没有收藏的竞赛','No saved events yet','保存済みの大会はありません'):say('没有符合条件的竞赛','No matching events','該当する大会はありません')}</h2><button onClick={reset}>{say('查看全部竞赛','Browse all events','すべて表示')}</button></div>}
        {results.length>pageSize&&<div className="ct-pages">
          {[-1,1].map(delta=><button key={delta} disabled={delta<0?page===1:page*pageSize>=results.length} onClick={()=>{setView(page+delta);document.querySelector('.ct-work')?.scrollIntoView({block:'start',behavior:'instant'})}}>{delta<0?say('上一页','Previous','前へ'):say('下一页','Next','次へ')}</button>)}
          <b>{page} / {Math.ceil(results.length/pageSize)}</b></div>}
      </div>
      <aside className="ct-rail" aria-label={say('日历与来源','Calendar and sources','日程・情報源')} data-open={showDates}>
        <Month records={inKind} today={today} locale={locale} say={say} day={filters.day} onDay={day=>{change({day});setShowDates(false)}}/>
        <section className="ct-sources">
          <div><h2>{say('赛事来源','Sources','情報源')}</h2><button onClick={()=>open(null)}>{say('全部','View all','すべて')} {sources.length}<ChevronRight size={14}/></button></div>
          {sources.slice(0,5).map(source=><button className="ct-source" key={source.id} aria-pressed={filters.source===source.id} onClick={()=>{change({...defaults,source:filters.source===source.id?'':source.id});document.querySelector('.ct')?.scrollIntoView({block:'start'})}}>
            <span>{source.name}</span><span>{source.count}</span>
          </button>)}
        </section>
      </aside>
    </div>
    <dialog ref={modal} className="ct-modal" aria-labelledby="ct-title" onClick={e=>{if(e.target===modal.current)modal.current.close()}}>
      <div className="ct-modal-inner">
        <button className="ct-close" aria-label={say('关闭','Close','閉じる')} onClick={()=>modal.current?.close()}><X size={19}/></button>
        {selected&&detailsSource?<><div className="ct-tags"><span>{kinds[selected.kind]}</span><b>{statuses[phaseOf(selected,today)]}</b></div>
          <h2 id="ct-title">{selected.title}</h2>
          {selected.summary&&<p>{selected.summary}</p>}
          <dl>
            {[ [say('比赛日期','Dates','開催日'),schedule(selected)], [say('报名截止','Apply by','応募締切'),selected.deadline?dayLabel(selected.deadline):''], [say('地区与形式','Where','地域・形式'),[place(selected),modes[selected.mode]].filter(Boolean).join(' · ')] ].map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value||say('以赛事公告为准','Check the event page','公式情報を確認')}</dd></div>)}
            <div><dt>{say('收录来源','Via','出典')}</dt><dd><a href={detailsSource.url} target="_blank" rel="noopener noreferrer">{detailsSource.name}<ArrowUpRight size={15}/></a></dd></div>
          </dl>
          <p>{say('日期按日历日展示。报名资格、具体时区和截止时刻请核对赛事原页。','Check the original listing for eligibility, time zones and cutoffs.','資格・締切時刻・タイムゾーンは公式案内をご確認ください。')}</p>
          <div className="ct-footer"><a className="ct-primary" target="_blank" rel="noopener noreferrer" href={selected.url}>{say('查看赛事原页','Visit event','大会サイト')}<ArrowUpRight size={17}/></a>
            {(selected.deadline||selected.start)&&<a download={selected.id+'.ics'} href={'data:text/calendar;charset=utf-8,'+encodeURIComponent(makeCalendar(selected,say('报名截止 · ','Apply by · ','締切 · ')))}><CalendarPlus size={16}/>{say('加入日历','Add to calendar','カレンダー')}</a>}
            {saveButton(selected)}</div>
        </>:<><h2 id="ct-title">{say('收录来源','Event sources','情報源')}</h2>
          <p>{data.hours?say('自动来源每 '+data.hours+' 小时检查一次。更新失败时保留上次结果。','Automated sources are checked every '+data.hours+' hours. Failed sources keep their last results.','自動取得は '+data.hours+' 時間ごとです。失敗時は前回の情報を表示します。'):say('自动更新已暂停。','Automatic updates paused.','自動更新を停止しています。')}{say('精选赛事由人工核实。','Other listings are curated.','ほかは手動確認です。')}</p>
          {sources.map(s=><div key={s.id} className="ct-origin">
            <div><a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}<ArrowUpRight size={15}/></a>
              <small>{s.auto?(s.failed?say('更新失败 · ','Failed · ','更新失敗 · '):'')+(s.updated?displayTime(s.updated)+' UTC+8':say('等待同步','Not yet synced','同期待ち')):say('人工精选','Curated','手動選定')}</small></div>
            <button onClick={()=>{change({...defaults,source:s.id});modal.current?.close()}}>{filters.source===s.id?<Check size={16}/>:s.count}<ChevronRight size={15}/></button>
          </div>)}
        </>}
      </div>
    </dialog>
  </div>;
}
