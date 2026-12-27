'use client';

import {useEffect,useState} from 'react';
import {ArrowLeft,ArrowUpRight,Check,Clock3,Link2,ListChecks,LoaderCircle,Send} from 'lucide-react';
import {useResource} from '@/components/PageResources';
import {ApiError,post} from '@/lib/client';
import './submit-competition.css';

const endpoint='/api/competitions/submissions';
type Result={id:string;eventId:string;status:string;title:string;url:string;created:string;reason:string;incomplete:boolean;start:string;deadline:string};
export function SubmitCompetition({locale,onBack}:{locale:string;onBack:()=>void}){
  const say=(zh:string,en:string,ja:string)=>locale==='ja'?ja:locale==='zh'?zh:en;
  const mine=useResource(endpoint);
  const refresh=mine.refresh;
  useEffect(()=>{
    window.addEventListener('auth-session-changed',refresh);
    window.addEventListener('session-expired',refresh);
    return ()=>{
      window.removeEventListener('auth-session-changed',refresh);
      window.removeEventListener('session-expired',refresh);
    };
  },[refresh]);
  const items:Result[]=mine.data?.items||[];
  const [url,setUrl]=useState('');
  const [busy,setBusy]=useState(false);
  const [outcome,setOutcome]=useState<Result|null>(null);
  const [error,setError]=useState('');
  const statuses:Record<string,string>={
    pending:say('待审核','In review','審査中'),approved:say('已收录','Listed','掲載済み'),
    rejected:say('未通过','Declined','非承認'),removed:say('已下架','Removed','掲載終了')
  };
  const listed=outcome?.status==='listed';
  const queued=outcome?.status==='queued';
  const signIn='/login?next='+encodeURIComponent('/competitions?view=submit');
  async function submit(){
    if(busy||!url.trim())return;
    setBusy(true);setError('');setOutcome(null);
    try{
      const result=await post(endpoint,{url:url.trim()});
      setOutcome(result);setUrl('');
      if(result.status==='pending')mine.refresh();
    }catch(e){
      const status=e instanceof ApiError?e.status:0;
      setError(locale==='zh'&&e instanceof ApiError?e.message:status===429?
        say('请稍后再试。','Too many requests. Try again later.','時間をおいて再試行してください。'):
        say('提交失败，请检查网络后重试。','Check the public HTTPS link and try again.','公開 HTTPS リンクを確認し、もう一度お試しください。'));
    }finally{setBusy(false)}
  }
  return <div className="ct-suggest">
    <div>
      <button className="sg-back" onClick={onBack}><ArrowLeft size={16}/>{say('返回赛事列表','Back to events','大会一覧に戻る')}</button>
      <form onSubmit={e=>{e.preventDefault();void submit()}} aria-busy={busy}>
        <h2>{say('赛事投稿','Suggest a competition','大会を投稿')}</h2>
        <p>{say('粘贴主办方的公开赛事链接。系统会提取赛程、检查重复，审核通过后自动加入日历。','Paste a public event page. We’ll extract dates and check for duplicates, then list the event after review.','主催者の公開ページから日程を読み取り、重複を確認し、審査後に掲載します。')}</p>
        <label htmlFor="competition-url">{say('比赛链接','Competition URL','大会のリンク')}</label>
        <div className="sg-field"><Link2 size={19}/><input id="competition-url" type="url" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={1500} readOnly={busy}
          placeholder="https://" value={url} aria-invalid={!!error} aria-describedby="sg-info"
          onChange={e=>{setUrl(e.target.value);setError('');setOutcome(null)}}/></div>
        <div id="sg-info">{error?<p role="alert">{error}</p>:<p>{say('请使用公开的 HTTPS 详情页，避免含有个人信息的邀请或登录链接。','Use a public HTTPS page without personal invitation or login details.','個人用の招待・ログイン情報を含まない公開 HTTPS ページを入力してください。')}</p>}</div>
        <button className="sg-send" disabled={busy||!url.trim()}>{busy?<LoaderCircle size={17}/>:<Send size={17}/>}{busy?say('正在提取并查重…','Checking…','確認中…'):say('提交比赛链接','Submit link','リンクを送信')}</button>
        <div role="status" aria-live="polite">
          {outcome&&<div className="sg-receipt">
            <strong>{listed?<Check size={18}/>:<Clock3 size={18}/>}{listed?say('这场比赛已收录','Already listed','掲載済みです'):queued?say('这场比赛正在审核，无需重复投稿','Already in review','すでに審査中です'):say('已提交审核','Submitted for review','審査に提出しました')}</strong>
            {listed?<a href={'/competitions?event='+outcome.eventId}>{outcome.title}<ArrowUpRight size={15}/></a>:
              !queued&&<><p>{outcome.incomplete?say('页面信息不完整，管理员会核对原链接。','A reviewer will verify the details on the original page.','管理者が元のページを確認します。'):outcome.title}</p>
                {outcome.start&&<p>{say('开赛日','Starts','開始日')} · {outcome.start}</p>}
                {outcome.deadline&&<p>{say('报名截止','Apply by','応募締切')} · {outcome.deadline}</p>}</>}
          </div>}
        </div>
      </form>
    </div>
    <section aria-label={say('我的投稿','My submissions','投稿履歴')}>
      <h2><ListChecks size={22}/>{say('我的投稿','My submissions','投稿履歴')}</h2>
      {mine.error?<button className="sg-back" onClick={mine.refresh}>{say('读取失败，重试','Retry','再試行')}</button>:
       mine.loading?<p>{say('正在加载…','Loading…','読み込み中…')}</p>:
       !mine.data?.signedIn?<><p>{say('访客也能投稿。登录后提交的比赛会保存在这里，审核结果将通过站内消息通知你。','Guests can submit too. Sign in before submitting to save your history and receive review updates.','ゲストも投稿できます。ログインして投稿すると履歴が残り、審査の結果が届きます。')}</p>
        <a href={signIn}>{say('登录账号','Sign in','ログイン')}<ArrowUpRight size={16}/></a></>:
       items.length?items.map(item=><article key={item.id}>
         <div><time>{new Date(item.created).toLocaleDateString(locale,{timeZone:'Asia/Shanghai'})}</time><b data-state={item.status}>{statuses[item.status]}</b></div>
         {item.status==='approved'?<a href={'/competitions?event='+item.eventId}>{item.title}<ArrowUpRight size={14}/></a>:<h3>{item.title}</h3>}
         {item.reason&&<p>{item.reason}</p>}
       </article>):<p>{say('还没有投稿。提交后可在这里查看审核进度，也可以在站内消息中查看结果。','No submissions yet. Track reviews here or check your inbox for results.','投稿はまだありません。ここで審査の進捗を確認できます。')}</p>}
    </section>
  </div>;
}
