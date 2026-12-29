'use client';

import {useRef,useState} from 'react';
import {ArrowUpRight,Bell,BellOff,Check,ChevronDown,Inbox,Pause,Pencil,Play,Trash2} from 'lucide-react';
import {useResource} from '@/components/PageResources';
import {ApiError,post} from '@/lib/client';
import {matchesCompetition,phaseOf,todayInChina} from '@/lib/competitions/model.mjs';
import './subscription-panel.css';

type Entry={id:string;aliases?:string[];title:string;kind:string;sourceId:string;country:string;region:string;mode:string;deadline:string;end:string;isArchive?:boolean};
type Filters={area:string;country:string;city:string;kind:string;mode:string};
type Props={items:Entry[];locale:string;initialId:string;preset?:Filters};
type Draft=Filters & {eventId:string;days:number;id?:string};
type Rule=Draft & {id:string;enabled:boolean;title:string};
type Options=Record<string,string>;
const endpoint='/api/competitions/subscriptions';
const blank:Draft={area:'',country:'',city:'',mode:'',kind:'',eventId:'',days:3};

function Picker({label,value,options,onChange}:{label:string;value:string;options:Options;onChange:(v:string)=>void}) {
  return <label className="cs-field">{label}
    <span><select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>
      {Object.entries(options).map(([key,text])=><option key={key} value={key}>{text}</option>)}
    </select><ChevronDown size={16} aria-hidden/></span>
  </label>;
}

function places(names:string[],all:string) {
  const entries=[...new Set(names.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh'));
  return Object.fromEntries([['',all],...entries.map(name=>[name,name])]);
}

export function SubscriptionPanel(props:Props) {
  return <Subscriptions key={JSON.stringify([props.initialId,props.preset])} {...props}/>;
}

function Subscriptions({items,locale,initialId,preset}:Props) {
  const say=(zh:string,en:string,ja:string)=>locale==='zh'?zh:locale==='ja'?ja:en;
  const areas:Options={'':say('全部地区','All regions','全地域'),cn:say('中国','China','中国'),intl:say('海外','Overseas','海外')};
  const kinds:Options={'':say('全部类型','All types','すべての種類'),hackathon:say('黑客松','Hackathons','ハッカソン'),national:say('国内大赛','China national','中国の全国大会'),programming:say('编程竞赛','Programming','プログラミング'),platform:say('平台赛事','Platforms','プラットフォーム'),innovation:say('创新创业','Innovation','イノベーション')};
  const modes:Options={'':say('不限','Any','すべて'),online:say('线上','Online','オンライン'),offline:say('线下','In person','現地'),hybrid:say('线上 + 线下','Hybrid','併用')};
  const daysLabel=(n:number)=>say('提前 '+n+' 天',n+(n===1?' day':' days')+' before',n+' 日前');
  const auth=useResource('/api/auth/me');
  const user=auth.data?.user;
  const subscriptions=useResource(user?endpoint:null);
  const aliases=new Map(items.flatMap(item=>(item.aliases||[]).map(id=>[id,item] as const)));
  const rules:Rule[]=(subscriptions.data?.items||[]).map((rule:Rule)=>{
    const event=aliases.get(rule.eventId);
    return event?{...rule,eventId:event.id,title:event.title}:rule;
  });
  const editor=useRef<HTMLFormElement>(null);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [busy,setBusy]=useState(false);
  const [removing,setRemoving]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const selectedId=aliases.get(initialId)?.id||initialId;
  const initial=selectedId?rules.find(r=>r.eventId===selectedId):null;
  const form=draft??initial??(selectedId?{...blank,eventId:selectedId}:{...blank,...preset});
  const {id,eventId,area,country,city,kind,mode,days}=form;
  const single=!!eventId;
  const today=todayInChina();
  const open=items.filter(item=>phaseOf(item,today)!=='past'&&(!item.deadline||item.deadline>=today));
  const matching=open.filter(item=>single?item.id===eventId:matchesCompetition(item,form));
  const dated=matching.filter(item=>item.deadline).sort((a,b)=>a.deadline.localeCompare(b.deadline));
  const inArea=items.filter(item=>matchesCompetition(item,{area}));
  const countries=places([...inArea.map(item=>item.country),country],modes['']);
  const cities=places([...inArea.filter(item=>!country||item.country===country).map(item=>item.region),city],modes['']);
  const login='/login?next='+encodeURIComponent(typeof window==='undefined'?'/competitions?view=subscriptions':location.pathname+location.search);
  const loading=auth.loading||subscriptions.loading;
  const failed=auth.error||subscriptions.error;
  const cancel=say('取消','Cancel','キャンセル');
  const remove=say('删除','Delete','削除');
  const inactive=say('已暂停','Paused','一時停止中');
  const unavailable=say('报名已截止或赛事已下架','Registration closed or event unavailable','応募終了または掲載終了');
  const edit=say('编辑','Edit','編集');
  const waiting=say('报名截止日待确认','Deadline unconfirmed','締切未確認');
  const eventLink=(id:string)=>'/competitions?event='+encodeURIComponent(id);
  const describe=(r:Rule)=>r.eventId?r.title:[r.country||areas[r.area],r.city,kinds[r.kind],r.mode&&modes[r.mode]].filter(Boolean).join(' · ');
  const reminderDay=dated[0]&&new Date(Date.parse(dated[0].deadline)-days*86400000).toISOString().slice(0,10);
  const timing=single&&reminderDay&&reminderDay>today?
    say(reminderDay+' 起提醒，'+dated[0].deadline+' 报名截止。','Reminder from '+reminderDay+'. Apply by '+dated[0].deadline+'.',reminderDay+' から通知。応募締切は '+dated[0].deadline+' です。'):
    say('已到提醒时间的比赛，会在下次检查时补发通知。','If the reminder date has passed, we’ll notify you at the next check.','通知期間に入ってから登録した場合は次の確認時に通知します。');

  function change(next:Draft) {
    setDraft(next);
    setNotice('');setError('');setRemoving('');
  }
  function startEdit(rule:Rule) {
    change(rule);
    editor.current?.focus();
    editor.current?.scrollIntoView({block:'nearest'});
  }
  async function submit(data:{action:'save'|'toggle'|'delete';id?:string;enabled?:boolean}&Partial<Draft>,success:string) {
    if(busy)return;
    setBusy(true);setError('');setNotice('');
    try {
      await post(endpoint,data);
      subscriptions.refresh();
      if(data.action==='save'||data.action==='delete'&&data.id===id)setDraft(blank);
      setRemoving('');setNotice(success);
    }catch(e) {
      const status=e instanceof ApiError?e.status:0;
      if(status===401)setError(say('请重新登录。','Sign in again to continue.','再度ログインしてください。'));
      else if(status===409)setError(say('已订阅相同条件，请在列表中编辑。','Already subscribed. Edit the existing rule.','登録済みです。一覧から編集してください。'));
      else if(status===429)setError(say('请稍后再试。','Too many changes. Try again shortly.','少し待ってから再試行してください。'));
      else if(status===404||status===400)setError(say('请重新选择赛事或地区。','Choose the event or region again.','大会または地域を選び直してください。'));
      else if(status===422)setError(say('最多保留 100 条订阅，请先删除不需要的订阅。','Remove a subscription to stay within the limit of 100.','登録上限は 100 件です。不要な登録を削除してください。'));
      else setError(say('操作失败，请稍后重试。','Could not save. Please try again.','保存できませんでした。もう一度お試しください。'));
    }finally{setBusy(false)}
  }

  return <div className="cs-panel">
    <form className="cs-editor" ref={editor} tabIndex={-1} onSubmit={e=>{
      e.preventDefault();
      if(user)void submit({action:'save',id,eventId,area,country,city,kind,mode,days},id?say('已更新订阅','Subscription updated','更新しました'):say('已添加订阅','Subscribed','登録しました'));
    }}>
      <h2>{id?say('编辑订阅','Edit subscription','登録を編集'):say('报名截止提醒','Deadline reminders','応募締切の通知')}</h2>
      <p>{say('按北京时间提醒。每场比赛的同一截止日只通知一次。','One inbox notification per event and deadline, based on Beijing time.','北京時間を基準に、大会ごとに同じ締切日につき一度だけサイト内で通知します。')}</p>
      <fieldset disabled={busy||loading}>
        {!id&&<div className="cs-switch" role="group" aria-label={say('订阅方式','Subscribe by','登録方法')}>
          <button type="button" aria-pressed={!single} onClick={()=>single&&change({...blank,...preset,days})}>{say('按条件订阅','Filters','条件で登録')}</button>
          <button type="button" disabled={!open.length} aria-pressed={single} onClick={()=>!single&&change({...blank,eventId:selectedId||dated[0]?.id||open[0].id,days})}>{say('单场提醒','Single event','大会を指定')}</button>
        </div>}
        {single?<Picker label={say('选择赛事','Event','大会')} value={eventId} options={Object.fromEntries([
          ...(!matching.length?[[eventId,unavailable]]:[]),...open.map(item=>[item.id,item.title])
        ])} onChange={eventId=>change({...form,eventId})}/>:<div className="cs-filters">
          <Picker label={say('地区','Region','地域')} value={area} options={areas} onChange={area=>change({...form,area,country:'',city:''})}/>
          <Picker label={say('比赛类型','Event type','大会の種類')} value={kind} options={kinds} onChange={kind=>change({...form,kind})}/>
          {area!=='cn'&&<Picker label={say('国家或地区','Country / region','国・地域')} value={country} options={countries} onChange={country=>change({...form,country,city:''})}/>}
          <Picker label={say('省份 / 城市','State / city','地域・都市')} value={city} options={cities} onChange={city=>change({...form,city})}/>
          <Picker label={say('参赛形式','Format','参加形式')} value={mode} options={modes} onChange={mode=>change({...form,mode})}/>
        </div>}
        <span className="cs-time-label" id="cs-time-label">{say('提醒时间','Reminder time','通知時期')}</span>
        <div className="cs-times" role="group" aria-labelledby="cs-time-label">
          {[1,3,7].map(n=><button key={n} type="button" aria-pressed={days===n} onClick={()=>change({...form,days:n})}>{days===n&&<Check size={15}/>}{daysLabel(n)}</button>)}
        </div>
        {single&&!matching.length?<p role="alert">{unavailable}</p>:<p aria-live="polite">{single&&!dated.length?
          say('可以先订阅，报名截止日公布后才会提醒。','Subscribe now. Reminders start once a deadline is published.','締切日の発表後に通知します。'):timing}</p>}
        <div className="cs-actions">
          {user||loading||failed?<button className="cs-primary" type="submit" disabled={!!failed||single&&!matching.length}>{id?say('保存修改','Save changes','変更を保存'):say('确认订阅','Subscribe','登録する')}</button>:
            <a className="cs-primary" href={login}>{say('登录后订阅','Sign in to subscribe','ログインして登録')}</a>}
          {id&&<button type="button" onClick={()=>change(blank)}>{cancel}</button>}
        </div>
      </fieldset>
      {error&&<p role="alert">{error}</p>}
      {notice&&<p role="status" className="cs-done"><Check size={16}/>{notice}</p>}
    </form>
    <div className="cs-content">
      <section className="cs-saved" aria-busy={loading||busy}>
        <div className="cs-head">
          <h2>{say('我的订阅','My subscriptions','登録一覧')}{user&&!loading&&<span>{rules.length}</span>}</h2>
          {user&&<a href="/workspace/notifications"><Inbox size={16}/>{say('站内消息','Inbox','通知')}</a>}
        </div>
        {loading?<p role="status">{say('正在读取订阅…','Loading subscriptions…','読み込み中…')}</p>:failed?
          <p role="alert">{say('暂时无法读取订阅。','Could not load subscriptions.','登録を読み込めません。')} <button type="button" onClick={auth.error?auth.refresh:subscriptions.refresh}>{say('重试','Retry','再試行')}</button></p>:
          !rules.length?<p>{user?say('还没有订阅。选择地区、比赛类型或单场赛事，设置第一条提醒。','Choose a region, event type or event to set up your first reminder.','地域や種類、または大会を選び、通知を登録できます。'):
          say('登录后可保存订阅，在站内消息中查看提醒。','Sign in to save subscriptions and receive reminders in your inbox.','ログインすると登録を保存し、サイト内で通知を受け取れます。')}</p>:
          rules.map(rule=>{
            const title=describe(rule);
            const item=rule.eventId&&open.find(item=>item.id===rule.eventId);
            return <article key={rule.id} data-editing={rule.id===id} aria-label={title}>
              <div className="cs-info">
                <strong>{item?<a href={eventLink(item.id)}>{title}</a>:title}</strong>
                <p>{rule.enabled?<Bell size={15}/>:<BellOff size={15}/>}{[!rule.enabled&&inactive,daysLabel(rule.days),rule.eventId&&(item?item.deadline||waiting:unavailable)].filter(Boolean).join(' · ')}</p>
              </div>
              <div className="cs-controls">
                {removing===rule.id?<><button disabled={busy} onClick={()=>setRemoving('')}>{cancel}</button>
                  <button className="cs-remove" disabled={busy} onClick={()=>submit({action:'delete',id:rule.id},say('已删除订阅','Subscription removed','削除しました'))}>{say('确认删除','Confirm removal','削除する')}</button></>:
                <><button disabled={busy} onClick={()=>startEdit(rule)}><Pencil size={15}/>{edit}</button>
                  <button disabled={busy} onClick={()=>submit({action:'toggle',id:rule.id,enabled:!rule.enabled},rule.enabled?inactive:say('已恢复提醒','Reminders resumed','通知を再開しました'))}>
                    {rule.enabled?<><Pause size={15}/>{say('暂停','Pause','停止')}</>:<><Play size={15}/>{say('恢复','Resume','再開')}</>}
                  </button>
                  <button disabled={busy} aria-label={remove+' '+title} title={remove} onClick={()=>setRemoving(rule.id)}><Trash2 size={16}/></button></>}
              </div>
            </article>;
          })}
      </section>
      <section className="cs-preview">
        <div className="cs-head"><h2>{say('符合条件的赛事','Matching events','該当する大会')}<span>{matching.length}</span></h2></div>
        <p aria-live="polite">{single?(matching.length?say('报名截止日','Application deadline','応募締切日'):unavailable):matching.length?
          say(dated.length+' 场已公布报名截止日，新增赛事也会自动匹配。',dated.length+' with a known deadline. New listings are checked automatically.',dated.length+' 件の締切日が確定しています。新着の大会も自動で確認します。'):
          say('暂无匹配赛事。新收录的赛事也会按订阅条件提醒。','No matches yet. New events are checked automatically.','現在は該当する大会がありません。新着の大会も自動で確認します。')}</p>
        {[...dated,...matching.filter(item=>!item.deadline)].slice(0,4).map(item=>
          <a key={item.id} href={eventLink(item.id)}><span>{item.title}</span><small>{item.deadline||waiting}</small><ArrowUpRight size={16}/></a>)}
      </section>
    </div>
  </div>;
}
