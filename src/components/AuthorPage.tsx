import Link from 'next/link';
import {ArrowDown,ArrowRight,ArrowUpRight,ChevronDown,SquareTerminal} from 'lucide-react';
import {SiteOwnerBadge} from './SiteOwnerBadge';

type Entry={title:string;summary?:string;href:string};
type Experience={title:string;description?:string;start?:string;end?:string};
type Author={
 name:string;intro?:string;avatarId?:string;url:string;siteOwner:boolean;
 projects:Entry[];articles:Entry[];experiences:Experience[];
};
type Example={title:string;category:string;href:string;image:string;website:string};

export function AuthorPage({locale,author,examples,editable}:{locale:string;author:Author|null;examples:Example[];editable:boolean}){
 const say=(zh:string,en:string,ja:string)=>locale==='en'?en:locale==='ja'?ja:zh;
 const ownerName=author?.name||'IntMainJhy';
 const intro=author?.intro||say(
  '我开发和维护 IAVSE，在这里分享设计资源，也把日常的想法做成能动手体验的网站，从规划一次徒步到学做一只陶碗。',
  'I build IAVSE and make interactive web demos, from planning a hike to shaping a clay bowl.',
  'IAVSE を開発・運営しています。登山の計画から陶芸のレッスンまで、実際に操作できるサイトの作例も作っています。',
 );
 const milestones=[
  {date:'2026-12-26',title:say('完成六个离线网站示例','Built six offline sites','オフライン作例を6つ制作'),href:'#author-projects'},
  {date:'2026-11-17',title:say('原创代码采用 MIT 许可','Adopted the MIT license','MIT ライセンスを採用'),href:'https://github.com/IntMainJhy/IAVSE/blob/main/LICENSE'},
  {date:'2026-11-06',title:say('重做博客画布编辑器','Redesigned the blog editor','ブログ編集画面を刷新'),href:'/docs/showcase'},
  {date:'2026-10-21',title:say('开放个人主页托管','Added homepage hosting','個人サイトの公開に対応'),href:'/blogs'},
 ];
 const text=(value:string)=>value.length<=240?<p>{value}</p>:<details className="author-text">
  <summary>
   <span>{Array.from(value).slice(0,140).join('')}… <b>{say('展开全文','Read more','続きを読む')}</b></span>
   <b>{say('收起全文','Show less','閉じる')}</b>
  </summary>
  <p>{value}</p>
 </details>;
 const period=({start,end}:Experience)=>[start,end||start&&say('至今','Present','現在')].filter(Boolean).join(' – ');
 const history=author?.experiences.length?author.experiences.map((item,i)=>
  <li className="author-experience" key={i}>
   {(item.start||item.end)&&<span className="author-date">{period(item)}</span>}
   <h3>{item.title}</h3>
   {item.description&&text(item.description)}
  </li>
 ):milestones.map(item=>
  <li key={item.date}>
   <time className="author-date" dateTime={item.date}>{item.date.replaceAll('-','.')}</time>
   <h3><a href={item.href}>{item.title}<ArrowUpRight aria-hidden="true" size={16}/></a></h3>
  </li>
 );
 const documents=(items:Entry[],label:string,id:string)=>items.length>0&&
  <section className="author-documents" aria-labelledby={id}>
   <h2 id={id}>{label}</h2>
   {items.map(item=><Link href={item.href} key={item.href} prefetch={false}>
    <div><h3>{item.title}</h3>{item.summary&&<p>{item.summary}</p>}</div>
    <ArrowRight aria-hidden="true" size={18}/>
   </Link>)}
  </section>;

 return <div className="author-page" data-iavse-author>
  <div className="author-opening">
   <header className="author-intro">
    <div className="author-identity">
     {author?.avatarId
      ?<img className="author-avatar" src={'/media/'+encodeURIComponent(author.avatarId)} alt="" width={84} height={84}/>
      :<img className="author-sketch" src="/illustrations/resources/designs.webp" alt="" width={84} height={84}/>}
     <div>
      <h1>{ownerName}</h1>
      <span className="author-role">{say('IAVSE 站长','Creator of IAVSE','IAVSE 運営者')}<SiteOwnerBadge compact siteOwner={author?.siteOwner}/></span>
     </div>
    </div>
    {text(intro)}
    <div className="author-actions">
     <a className="platform-primary" href="#author-projects">{say('看项目','Projects','作品一覧')}<ArrowDown size={16} aria-hidden="true"/></a>
     {author&&<Link href={author.url} prefetch={false}>{say('我的博客','My blog','ブログ')}<ArrowRight size={16} aria-hidden="true"/></Link>}
     <a href="https://github.com/IntMainJhy" target="_blank" rel="noopener noreferrer">
      <img src="/brand/github.svg" width={18} height={18} alt=""/>GitHub
     </a>
     <a href="https://vibe-ssh.intmainjhy.cn/" target="_blank" rel="noopener noreferrer"><SquareTerminal size={18} aria-hidden="true"/>Vibe SSH</a>
    </div>
   </header>
   <section className="author-history" aria-labelledby="author-history-title">
    <div className="author-section-heading">
     <h2 id="author-history-title">{say('我的历程','Milestones','これまでの歩み')}</h2>
     {editable&&<Link href="/workspace/blog#author-experiences" prefetch={false}>
      {say('编辑经历','Edit milestones','経歴を編集')}<ArrowRight size={16} aria-hidden="true"/>
     </Link>}
    </div>
    <ol>{history.slice(0,4)}</ol>
    {history.length>4&&<details>
     <summary>{say('更多经历','More milestones','ほかの経歴')}<ChevronDown size={16} aria-hidden="true"/></summary>
     <ol start={5}>{history.slice(4)}</ol>
    </details>}
   </section>
  </div>
  <div id="author-projects">
   {author&&documents(author.projects,say('近期项目','Recent projects','最近のプロジェクト'),'author-recent')}
   <section aria-labelledby="author-work-title">
    <div className="author-section-heading">
     <h2 id="author-work-title">{say('网站作品','Web projects','ウェブ作品')}</h2>
     <Link href="/about">{say('关于 IAVSE','About IAVSE','IAVSE について')}<ArrowRight size={16} aria-hidden="true"/></Link>
    </div>
    <div className="author-grid">
     {examples.map((project,i)=>
      <article key={project.href} className="author-project">
       <Link href={project.href} prefetch={false} className="author-project-detail" aria-label={say(project.title+'，项目详情',project.title+' project details',project.title+'の詳細')}>
        <div className="author-cover"><img src={project.image} alt="" loading={i<3?'eager':'lazy'} decoding="async" width={1200} height={800}/></div>
        <h3>{project.title}</h3>
        <p>{project.category}</p>
       </Link>
       <a className="author-visit" href={project.website} target="_blank" rel="noopener noreferrer" aria-label={say('打开网站','Open site','サイトを開く')+' · '+project.title}>
        {say('打开网站','Open site','サイトを開く')}<ArrowUpRight size={16} aria-hidden="true"/>
       </a>
      </article>
     )}
    </div>
   </section>
  </div>
  {author&&documents(author.articles,say('最近的文章','Recent writing','最近の記事'),'author-writing')}
 </div>;
}
