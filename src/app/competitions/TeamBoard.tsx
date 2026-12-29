'use client';

import {useEffect,useState} from 'react';
import {Check,ChevronDown,ChevronLeft,ChevronRight,MessageSquare,Plus,RefreshCw,Send,UserRoundPlus,UsersRound,X} from 'lucide-react';
import {api,ApiError,post} from '@/lib/client';
import {canRecruit,todayInChina} from '@/lib/competitions/model.mjs';
import './team-board.css';

type EventItem={id:string;title:string;deadline:string;start:string;end:string;isArchive?:boolean;teamMin?:number;teamMax?:number};
type Team={id:string;competitionId:string;competitionTitle:string;name:string;description:string;captain:string;count:number;capacity:number;
  role:'captain'|'member'|'pending'|'visitor'|'rejected';status:'open'|'full'|'closed'|'expired';
  requests?:{id:string;name:string;note:string}[];members?:string[];messages?:{id:number;name:string;body:string;created:string}[]};
type Board={items:Team[];total:number;page:number;pages:number;gate:'guest'|'account'|'paused'|'ready'};
type Say=(zh:string,en:string,ja:string)=>string;
type Action='create'|'apply'|'withdraw'|'accept'|'reject'|'close'|'leave'|'message';
type Run=(action:Action,fields:Record<string,string|number>)=>Promise<boolean>;
const endpoint='/api/competitions/teams';
const login=(id:string)=>'/login?next='+encodeURIComponent('/competitions?view=teams'+(id?'&event='+id:''));

function errorText(error:unknown,say:Say){
  if(!(error instanceof ApiError))return say('网络异常，请重试。','Check your connection and try again.','接続を確認し、もう一度お試しください。');
  if(error.status===401)return say('请重新登录。','Please sign in again.','再度ログインしてください。');
  if(error.status===403)return say(error.message,'Check your account and publishing permissions.','アカウントと投稿権限をご確認ください。');
  if(error.status===422)return say(error.message,'Use plain text without links, contact information or restricted content.','リンクや連絡先、制限対象の内容を含まないテキストにしてください。');
  if(error.status===429)return say(error.message,'The daily limit has been reached. Try again later.','本日の上限に達しました。時間をおいてお試しください。');
  if(error.status===409)return say(error.message,'The team or application status has changed. Check My teams and refresh.','チームまたは申請の状況が変わりました。マイチームをご確認ください。');
  return say(error.message,'Could not complete this action. Check your input and try again.','操作を完了できませんでした。入力内容をご確認ください。');
}

function TeamRow({team,say,gate,run,busy,locale}:{team:Team;say:Say;gate:Board['gate'];run:Run;busy:boolean;locale:string}){
  const [applying,setApplying]=useState(false);
  const [confirm,setConfirm]=useState(false);
  const {id:teamId,role,status}=team;
  const joined=role==='member'||role==='captain';
  const canApply=role==='visitor'&&status==='open';
  const action=role==='captain'?'close':'leave';
  const label=action==='close'?say('关闭招募','Close recruitment','募集を締め切る'):say('退出队伍','Leave team','チームを退出');
  const state={
    closed:say('已关闭','Closed','募集終了'),expired:say('已截止','Ended','締切済み'),full:say('已满员','Full','満員'),
    open:say('招募中','Recruiting','募集中')
  };
  return <article className="tb-row">
    <a className="tb-event" href={'/competitions?event='+encodeURIComponent(team.competitionId)}>{team.competitionTitle}</a>
    <div className="tb-line tb-title"><h3>{team.name||say('队伍暂不可用','Team unavailable','チームは利用できません')}</h3>
      <span className="tb-state" data-open={status==='open'}>{state[status]}</span></div>
    {team.description&&<p className="tb-text">{team.description}</p>}
    <div className="tb-line tb-meta"><span><UsersRound size={16}/> {team.count} / {team.capacity}</span>
      {team.captain&&<span>{say('队长','Captain','リーダー')} · {team.captain}</span>}
      {joined&&<b>{role==='captain'?say('我创建的','Captain','主催中'):say('已加入','Joined','参加中')}</b>}
      {role==='rejected'&&<span>{say('申请未通过','Application declined','不承認')}</span>}
      {role==='pending'&&<><span>{say('待队长确认','Awaiting review','申請中')}</span>
        <button className="tb-quiet" disabled={busy} onClick={()=>run('withdraw',{teamId})}>{say('撤回申请','Withdraw','申請を取り消す')}</button></>}
      {canApply&&gate==='guest'&&<a className="tb-btn" href={login(team.competitionId)}>{say('登录申请','Sign in to apply','ログインして申請')}</a>}
      {canApply&&gate==='ready'&&<button className="tb-btn" aria-expanded={applying} onClick={()=>setApplying(!applying)}>
        {applying?<X size={15}/>:<UserRoundPlus size={16}/>}{applying?say('取消','Cancel','キャンセル'):say('申请加入','Apply to join','参加を申請')}</button>}
      {joined&&(role==='member'||status!=='closed')&&!confirm&&<button className="tb-quiet" onClick={()=>setConfirm(true)}>{label}</button>}
    </div>
    {confirm&&<div className="tb-confirm tb-line">
      <span>{action==='close'?say('关闭后将结束所有待处理申请，保留现有队员。','This ends pending applications. Current members stay.','保留中の申請は終了し、既存メンバーは残ります。'):say('退出后将无法查看队内留言。','You will lose access to team messages.','退会後はチームのメッセージを閲覧できません。')}</span>
      <button className="tb-btn" onClick={()=>setConfirm(false)}>{say('取消','Cancel','キャンセル')}</button>
      <button className="tb-btn" disabled={busy} onClick={async()=>{if(await run(action,{teamId}))setConfirm(false)}}>{label}</button>
    </div>}
    {applying&&canApply&&gate==='ready'&&<form className="tb-sub" onSubmit={async e=>{
      e.preventDefault();
      if(await run('apply',{teamId,note:String(new FormData(e.currentTarget).get('note'))}))setApplying(false);
    }}>
      <label>{say('申请说明 · 仅队长可见','Introduction · Only the captain can read it','自己紹介 · リーダーのみ閲覧可')}
        <textarea name="note" required minLength={2} maxLength={240} rows={3} placeholder={say('你能承担哪些工作？请勿填写联系方式。','What can you contribute? Leave out contact details.','担当できる作業を記入してください。連絡先は不要です。')}/></label>
      <button className="tb-btn tb-main" disabled={busy}>{say('提交申请','Send application','申請する')}</button>
    </form>}
    {!!team.requests?.length&&<section className="tb-sub">
      <strong>{say('入队申请','Applications','参加申請')} · {team.requests.length}</strong>
      {team.requests.map(item=><div key={item.id} className="tb-application">
        <b>{item.name}</b><p className="tb-text">{item.note}</p>
        {status==='open'&&gate==='ready'&&<div className="tb-line">
          <button className="tb-btn tb-main" disabled={busy} onClick={()=>run('accept',{teamId,applicationId:item.id})}><Check size={15}/>{say('同意','Accept','承認')}</button>
          <button className="tb-btn" disabled={busy} onClick={()=>run('reject',{teamId,applicationId:item.id})}>{say('拒绝','Decline','却下')}</button>
        </div>}
      </div>)}
    </section>}
    {team.messages&&<details className="tb-sub tb-thread">
      <summary><MessageSquare size={16}/>{say('队内留言','Team messages','チームメッセージ')} · {team.messages.length}<ChevronDown size={15}/></summary>
      <p>{[team.captain,...(team.members||[])].filter(Boolean).join(' · ')}</p>
      {gate==='ready'&&team.captain&&<form onSubmit={async e=>{
        e.preventDefault();const form=e.currentTarget;
        if(await run('message',{teamId,body:String(new FormData(form).get('body'))}))form.reset();
      }}>
        <textarea name="body" aria-label={say('队内留言','Message','メッセージ')} required minLength={2} maxLength={400} rows={2}
          placeholder={say('仅队员可见，请勿填写个人联系方式。','Members only. Do not include contact details.','メンバー限定。連絡先の記入はお控えください。')}/>
        <button className="tb-btn" disabled={busy}><Send size={14}/>{say('发送留言','Send message','送信')}</button>
      </form>}
      {team.messages.map(m=><div className="tb-message" key={m.id}><b>{m.name}</b>
        <time dateTime={m.created}>{new Date(m.created).toLocaleString(locale,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}</time>
        <p className="tb-text">{m.body}</p></div>)}
    </details>}
  </article>;
}

export function TeamBoard({items,initialId,locale}:{items:EventItem[];initialId:string;locale:string}){
  const say:Say=(zh,en,ja)=>locale==='en'?en:locale==='ja'?ja:zh;
  const [eventId,setEventId]=useState(initialId);
  const [mine,setMine]=useState(false);
  const [page,setPage]=useState(1);
  const [board,setBoard]=useState<Board|null>(null);
  const [busy,setBusy]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const [error,setError]=useState<unknown>(null);
  const [notice,setNotice]=useState('');
  const [creating,setCreating]=useState(false);
  const [draftEvent,setDraftEvent]=useState(initialId);
  const today=todayInChina();
  const eligible=items.filter(item=>canRecruit(item,today));
  const selected=items.find(item=>item.id===eventId);
  const draft=eligible.find(item=>item.id===draftEvent);
  const min=draft?.teamMin??2,max=draft?.teamMax??12;
  const gate=board?.gate;
  const canCreate=!!eligible.length&&(!selected||eligible.includes(selected));
  const createLabel=say('发起组队','New team','チーム作成');

  useEffect(()=>{setEventId(initialId);setDraftEvent(initialId);setPage(1);setBoard(null)},[initialId]);
  useEffect(()=>{
    function resetSession(){
      setBoard(null);setMine(false);setPage(1);setCreating(false);setRefresh(value=>value+1);
    }
    window.addEventListener('auth-session-changed',resetSession);
    window.addEventListener('session-expired',resetSession);
    return ()=>{
      window.removeEventListener('auth-session-changed',resetSession);
      window.removeEventListener('session-expired',resetSession);
    };
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    const query=new URLSearchParams({competitionId:eventId,mine:mine?'1':'0',page:String(page)});
    api(endpoint+'?'+query,{signal:controller.signal}).then(data=>{
      if(!controller.signal.aborted)setBoard(data);
    }).catch(reason=>{if(!controller.signal.aborted)setError(reason)});
    return ()=>controller.abort();
  },[eventId,mine,page,refresh]);
  function filter(id:string,personal:boolean){
    setEventId(id);setDraftEvent(id);setMine(personal);setPage(1);
    setBoard(null);setCreating(false);setNotice('');setError(null);setRefresh(v=>v+1);
    const url=new URL(location.href);
    if(id)url.searchParams.set('event',id);else url.searchParams.delete('event');
    history.replaceState(history.state,'',url);
  }
  const run:Run=async(action,fields)=>{
    if(busy)return false;
    setError(null);setNotice('');setBusy(true);
    try{
      await post(endpoint,{action,...fields});
      if(action==='create'){filter(String(fields.competitionId),true)}
      else setRefresh(v=>v+1);
      const success={
        create:say('招募已发布','Team published','募集を公開しました'),apply:say('申请已发送给队长','Application sent','申請を送信しました'),
        withdraw:say('申请已撤回','Application withdrawn','申請を取り消しました'),accept:say('已同意入队','Application accepted','参加を承認しました'),
        reject:say('已拒绝申请','Application declined','申請を却下しました'),leave:say('已退出队伍','You left the team','退出しました'),
        close:say('招募已关闭','Recruitment closed','募集を締め切りました'),message:say('留言已发送','Message sent','送信しました')
      };
      setNotice(success[action]);
      return true;
    }catch(reason){
      setError(reason);
      if(reason instanceof ApiError&&[403,404,409].includes(reason.status))setRefresh(v=>v+1);
      return false;
    }finally{setBusy(false)}
  };
  return <section className="tb" aria-label={say('组队大厅','Team board','チーム募集')}>
    <div className="tb-tools">
      <div className="tb-switch">
        <button aria-pressed={!mine} onClick={()=>filter(eventId,false)}>{say('全部队伍','All teams','チーム一覧')}</button>
        {gate==='guest'?<a href={login(eventId)}>{say('我的队伍','My teams','マイチーム')}</a>:
          <button aria-pressed={mine} onClick={()=>filter(eventId,true)}>{say('我的队伍','My teams','マイチーム')}</button>}
      </div>
      <label className="tb-select">
        <select aria-label={say('按赛事筛选','Filter by competition','大会で絞り込む')} value={eventId} onChange={e=>filter(e.target.value,mine)}>
          <option value="">{say('全部赛事','All competitions','すべての大会')}</option>
          {items.map(item=><option value={item.id} key={item.id}>{item.title}</option>)}
        </select><ChevronDown size={16}/>
      </label>
      <button className="tb-btn tb-reload" aria-label={say('刷新队伍','Refresh teams','更新')} onClick={()=>{setError(null);setNotice('');setRefresh(v=>v+1)}}><RefreshCw size={16}/></button>
      {canCreate&&gate==='ready'&&<button className="tb-btn tb-main" aria-expanded={creating} onClick={()=>{setDraftEvent(eventId);setCreating(!creating);setError(null);setNotice('')}}>
        {creating?<X size={16}/>:<Plus size={17}/>}{creating?say('取消','Cancel','キャンセル'):createLabel}</button>}
      {canCreate&&gate==='guest'&&<a className="tb-btn tb-main" href={login(eventId)}>{say('登录组队','Sign in','ログイン')}</a>}
    </div>
    {(error!==null||notice)&&<div className="tb-alert" data-error={!!error} role={error?'alert':'status'}>
      {error?errorText(error,say):notice}
      <button aria-label={say('关闭提示','Dismiss','閉じる')} onClick={()=>{setError(null);setNotice('')}}><X size={16}/></button>
    </div>}
    {gate==='account'&&<p className="tb-alert"><a href="/workspace/account">{say('前往账号页确认社区规则和发布权限','Review your account and community rules','アカウントで投稿権限とルールを確認')}</a></p>}
    {gate==='paused'&&<p className="tb-alert">{say('社区暂未开放组队发布。','Team submissions are paused.','現在、チーム募集の投稿を停止しています。')}</p>}
    {!canCreate&&selected&&<p className="tb-alert">{say('此赛事目前无法发起新招募。','Recruitment is unavailable for this event.','この大会では現在募集できません。')}</p>}
    {creating&&gate==='ready'&&<form className="tb-create" onSubmit={e=>{
      e.preventDefault();const fields=new FormData(e.currentTarget);
      run('create',{competitionId:draftEvent,name:String(fields.get('name')),capacity:Number(fields.get('capacity')),description:String(fields.get('description'))});
    }}>
      <h3>{createLabel}</h3>
      <div className="tb-fields">
        <label>{say('参赛项目','Competition','大会')}<span className="tb-select">
          <select required value={draft?.id||''} onChange={e=>setDraftEvent(e.target.value)}>
            <option value="" disabled>{say('选择赛事','Select a competition','大会を選択')}</option>
            {eligible.map(i=><option key={i.id} value={i.id}>{i.title}</option>)}
          </select><ChevronDown size={15}/></span></label>
        <label>{say('队名','Team name','チーム名')}<input name="name" required minLength={2} maxLength={36} placeholder={say('给队伍起个名字','Name your team','チーム名を入力')}/></label>
        <label>{say('人数（含队长）','Size incl. captain','人数（リーダー含む）')}<span className="tb-select">
          <select key={draftEvent} name="capacity" defaultValue={Math.min(max,Math.max(min,4))}>
            {Array.from({length:max-min+1},(_,i)=><option key={i} value={min+i}>{min+i}</option>)}
          </select><ChevronDown size={15}/></span></label>
      </div>
      <label>{say('招募说明','What do you need?','募集内容')}
        <textarea name="description" rows={3} required minLength={2} maxLength={400} placeholder={say('介绍项目方向、已有分工和希望队友具备的技能。','Share your idea, current roles and skills needed.','企画や役割、求めるスキルを紹介してください。')}/></label>
      <div className="tb-line"><p>{say('队名、队长昵称和招募说明会公开，请勿填写联系方式。','Team name, captain nickname and description are public. Omit contact details.','チーム名、リーダー名と募集内容は公開されます。連絡先は記載しないでください。')}</p>
        <button className="tb-btn tb-main" disabled={busy}>{say('发布招募','Publish team','募集を公開')}</button></div>
    </form>}
    <div className="tb-layout">
      <div className="tb-list" aria-busy={!board&&!error||busy}>
        {!board&&!error&&<p className="tb-loading">{say('正在加载队伍…','Loading teams…','読み込み中…')}</p>}
        {board&&board.items.length===0&&<div className="tb-empty">
          <h3>{mine?say('你还没有加入队伍','No teams yet','参加中のチームはありません'):say('暂无招募中的队伍','No teams here yet','現在、募集はありません')}</h3>
          {selected?<p>{selected.title}</p>:canCreate&&!mine&&!creating&&(gate==='guest'||gate==='ready')&&<p>
            {gate==='guest'?say('登录后，选一场比赛发起招募。','Sign in and choose a competition to start a team.','ログインして大会を選ぶと、仲間を募集できます。'):
             say('发起组队时，写清项目方向和需要的分工。','Start a team with your project idea and the roles you need.','チームを作成し、企画と募集する役割を記載しましょう。')}
          </p>}
          {(mine||eventId)&&<button className="tb-btn" onClick={()=>filter('',false)}>{say('查看全部队伍','Browse all teams','全チームを見る')}</button>}
        </div>}
        {board?.items.map(team=><TeamRow key={team.id} team={team} gate={board.gate} say={say} run={run} busy={busy} locale={locale}/>)}
        {board&&board.pages>1&&<div className="tb-line tb-pages">
          <button className="tb-btn" aria-label={say('上一页','Previous page','前へ')} disabled={board.page===1} onClick={()=>setPage(board.page-1)}><ChevronLeft size={15}/></button>
          {board.page} / {board.pages}
          <button className="tb-btn" aria-label={say('下一页','Next page','次へ')} disabled={board.page===board.pages} onClick={()=>setPage(board.page+1)}><ChevronRight size={15}/></button>
        </div>}
      </div>
      <aside className="tb-guide">
        <h3>{say('组队须知','How teams work','チーム募集の流れ')}</h3>
        {selected?.teamMin&&<strong>{say('本场队伍人数','Team size for this event','この大会の人数')} · {selected.teamMin}–{selected.teamMax}</strong>}
        <ol>
          <li>{say('队长发布项目计划，说明还缺哪些队友。','Captains share the project plan and roles to fill.','リーダーが企画と募集する役割を公開します。')}</li>
          <li>{say('申请说明仅队长可见。处理结果会发到站内消息。','Only the captain sees your application. Check notifications for the decision.','申請内容はリーダーのみ閲覧でき、結果はサイト内で通知されます。')}</li>
          <li>{say('入队后可以在队内留言。参赛还需到赛事官网报名。','Coordinate through team messages. Register separately on the official contest site.','チーム内で連絡を取り、大会への登録は公式サイトで行ってください。')}</li>
        </ol>
      </aside>
    </div>
  </section>;
}
