'use client';
import {useState} from 'react';
import {ArrowUpRight,Check,ChevronLeft,ChevronRight,Inbox,RefreshCw} from 'lucide-react';
import {useLocale} from './LocaleProvider';
import {useResource} from './PageResources';
import {post} from '@/lib/client';
import './competition-review.css';

const endpoint='/api/admin/competitions';
const statuses={pending:'待审核',approved:'已收录',rejected:'未通过',removed:'已下架'};
const fields=['title','country','region','kind','mode','start','end','deadline','summary'] as const;
type Status=keyof typeof statuses;
type Draft=Record<typeof fields[number],string>;
type Row=Draft & {id:string;url:string;version:number;created:string;status:Status;reason:string;incomplete:boolean;conflict?:{title?:string}};
type Action='approve'|'reject'|'remove';
const kinds={hackathon:'黑客松',national:'国内大赛',programming:'编程竞赛',platform:'平台赛事',innovation:'创新创业'};
const modes={unknown:'待确认',offline:'线下',online:'线上',hybrid:'线上 + 线下'};

function ReviewEditor({row,done}:{row:Row;done:(message:string)=>void}){
  const {t}=useLocale();
  const [reason,setReason]=useState('');
  const [rejecting,setRejecting]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const canEdit=row.status==='pending';
  const reject=row.status==='approved'?'remove':'reject';
  const negative=reject==='remove'?'下架':'拒绝投稿';
  async function decide(action:Action,data?:Draft){
    if(busy)return;
    setBusy(true);setError('');
    try{
      await post(endpoint,{action,id:row.id,version:row.version,...(action==='approve'?{fields:data}:{reason})});
      done(action==='approve'?'已通过审核，赛事已加入公开日历。':action==='reject'?'已拒绝投稿。':'已从投稿来源下架。');
    }catch(e){setError(e instanceof Error?e.message:'操作失败，请重试。')}
    finally{setBusy(false)}
  }
  return <div className="cr-editor">
    <a className="cr-link" href={row.url} target="_blank" rel="noopener noreferrer nofollow ugc">{row.url}<ArrowUpRight size={15}/></a>
    {row.incomplete&&canEdit&&<p role="status">{t('原页内容需要人工核实。请打开来源，补全赛事名称、类型和时间。')}</p>}
    {row.conflict&&<p role="alert">{t('发现可能重复的赛事，请核对名称和赛期。')} {row.conflict.title}</p>}
    <form onKeyDown={e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement)e.preventDefault()}} onSubmit={e=>{
      e.preventDefault();
      const form=new FormData(e.currentTarget);
      void decide('approve',Object.fromEntries(fields.map(key=>[key,String(form.get(key)||'')])) as Draft);
    }}>
      <fieldset disabled={!canEdit||busy}>
        <label className="cr-wide">{t('赛事名称')}<input name="title" required maxLength={175} defaultValue={row.incomplete?'':row.title}/></label>
        <label>{t('比赛类型')}<select name="kind" required defaultValue={row.incomplete?'':row.kind}>
          <option value="" disabled>{t('请选择')}</option>{Object.entries(kinds).map(([v,n])=><option key={v} value={v}>{t(n)}</option>)}
        </select></label>
        <label>{t('参赛形式')}<select name="mode" defaultValue={row.mode}>{Object.entries(modes).map(([v,n])=><option key={v} value={v}>{t(n)}</option>)}</select></label>
        <label>{t('国家或地区')}<input name="country" maxLength={55} defaultValue={row.country}/></label>
        <label>{t('省份 / 城市')}<input name="region" maxLength={80} defaultValue={row.region}/></label>
        <label>{t('开赛日期')}<input name="start" type="date" defaultValue={row.start}/></label>
        <label>{t('结束日期')}<input name="end" type="date" defaultValue={row.end}/></label>
        <label className="cr-wide">{t('报名截止')}<input name="deadline" type="date" defaultValue={row.deadline}/>
          {canEdit&&<small>{t('请核对主办方公告。未公布则留空，作品提交日期请勿填在此处。')}</small>}</label>
        <label className="cr-wide">{t('赛事简介')}<textarea name="summary" rows={3} maxLength={260} defaultValue={row.summary}/></label>
      </fieldset>
      {canEdit&&!rejecting&&<div className="cr-buttons">
        <button className="cr-yes" type="submit" disabled={busy}><Check size={17}/>{t('通过并收录')}</button>
        <button className="cr-no" type="button" disabled={busy} onClick={()=>{setRejecting(true);setError('')}}>{t(negative)}</button>
      </div>}
    </form>
    {row.status==='approved'&&!rejecting&&<button className="cr-no" onClick={()=>setRejecting(true)}>{t('下架赛事')}</button>}
    {rejecting&&<form className="cr-reason" onSubmit={e=>{e.preventDefault();void decide(reject)}}>
      <label>{t('处理原因（将告知投稿人）')}<input required minLength={2} maxLength={160} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <div className="cr-buttons"><button type="submit" disabled={busy} className="cr-no">{t('确认')}{t(negative)}</button>
        <button type="button" disabled={busy} onClick={()=>{setRejecting(false);setError('')}}>{t('取消')}</button></div>
    </form>}
    {row.reason&&<p>{t('处理原因')} · {row.reason}</p>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}

export function CompetitionReview(){
  const {t,locale}=useLocale();
  const [status,setStatus]=useState<Status>('pending');
  const [page,setPage]=useState(1);
  const [selected,setSelected]=useState('');
  const [notice,setNotice]=useState('');
  const result=useResource(endpoint+'?status='+status+'&page='+page);
  const info=result.data;
  const rows:Row[]=info?.status===status?info.items:[];
  const active=rows.find(item=>item.id===selected)||rows[0];
  return <section className="contest-review">
    <header><div><h1>{t('赛事投稿审核')}</h1><p>{t('核对主办方链接与比赛日期。审核通过后，赛事会出现在公开日历中。')}</p></div>
      <button disabled={result.refreshing} onClick={()=>{setNotice('');result.refresh()}}><RefreshCw size={16}/>{t('刷新')}</button>
    </header>
    <div className="cr-tabs">{(Object.keys(statuses) as Status[]).map(s=>
      <button key={s} aria-pressed={s===status} onClick={()=>{setPage(1);setSelected('');setStatus(s);setNotice('')}}>{t(statuses[s])} <span>{info?.counts[s]||0}</span></button>)}</div>
    {notice&&<p role="status">{t(notice)}</p>}
    {result.error?<p role="alert">{result.error}</p>:result.loading||result.refreshing?<p role="status">{t('加载中…')}</p>:
     !active?<div className="cr-nothing"><Inbox size={28}/>{t('此分类下暂无投稿')}</div>:
      <div className="cr-split">
        <div className="cr-queue">
          {rows.map(r=><button key={r.id} aria-pressed={active.id===r.id} onClick={()=>{setSelected(r.id);setNotice('')}}>
            <span>{r.title}</span><small>{new URL(r.url).hostname} · {new Date(r.created).toLocaleDateString(locale,{timeZone:'Asia/Shanghai'})}</small>
          </button>)}
          {info.pages>1&&<div className="cr-buttons">
            <button aria-label={t('上一页')} disabled={info.page<=1} onClick={()=>setPage(info.page-1)}><ChevronLeft size={17}/></button>
            {info.page} / {info.pages}
            <button aria-label={t('下一页')} disabled={info.page>=info.pages} onClick={()=>setPage(info.page+1)}><ChevronRight size={17}/></button>
          </div>}
        </div>
        <ReviewEditor key={active.id} row={active} done={text=>{setSelected('');setNotice(text);result.refresh()}}/>
      </div>}
  </section>;
}
