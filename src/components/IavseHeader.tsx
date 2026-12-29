'use client';

import {useEffect, useRef} from 'react';
import {ChevronDown, Menu, ArrowUpRight, Download} from 'lucide-react';
import Link, {useLinkStatus} from 'next/link';
import {usePathname} from 'next/navigation';
import {AuthNav} from '@/components/AuthNav';
import {BrandMark} from '@/components/BrandMark';
import {HeaderContact} from '@/components/HeaderContact';
import {Icon} from '@/components/Icons';
import {LanguageSwitcher, useLocale} from '@/components/LocaleProvider';
import {useNavigationPending} from './NavigationLinkFeedback';
import {landingCopy} from '@/lib/landing-copy';
import '@/app/iavse-header.css';

export type IavseHeaderProps = {
  className?: string;
  /** Kept for callers using the previous header API; the bar stays in document flow. */
  floating?: boolean;
};

export function IavseHeader({className = '', floating = false}: IavseHeaderProps) {
  const path = usePathname();
  const {locale} = useLocale();
  const copy = landingCopy(locale);
  const blogLabel = locale === 'en' ? 'Blog spaces' : locale === 'ja' ? 'ブログ空間' : '博客空间';
  const contests = locale === 'en' ? 'Contests' : locale === 'ja' ? 'コンテスト' : '竞赛';
  const author = locale === 'en' ? 'Creator' : locale === 'ja' ? '運営者' : '站长主页';
  const items = [
    {id: 'resources', href: '/', label: copy.resources, compactLabel: copy.resources},
    {id: 'competitions', href: '/competitions', label: contests, compactLabel: locale === 'ja' ? '大会' : contests},
    {id: 'community', href: '/community', label: copy.community, compactLabel: locale === 'en' ? 'Feed' : locale === 'ja' ? '交流' : '社区'},
    {id: 'blogs', href: '/blogs', label: blogLabel, compactLabel: locale === 'en' ? 'Blogs' : locale === 'ja' ? 'ブログ' : '博客'},
    {id: 'author', href: '/author', label: author, compactLabel: locale === 'zh' ? '站长' : author},
    {id: 'about', href: '/about', label: copy.navAbout, compactLabel: copy.navAbout},
  ];
  const active = path === '/' || /^\/(?:resources|docs|skills)(?:\/|$)/.test(path) ? 'resources'
    : path === '/competitions' ? 'competitions' : path === '/author' ? 'author'
    : /^\/community(?:\/|$)/.test(path) ? 'community'
      : /^\/blogs?(?:\/|$)/.test(path) ? 'blogs'
        : /^\/about(?:\/|$)/.test(path) ? 'about' : null;

  return <header className={`iavse-header iavse-header--plain${floating ? ' iavse-header--floating' : ''} ${className}`.trim()} data-iavse-header>
    <Link className="iavse-header__brand" href="/" prefetch={false} aria-label={copy.home}>
      <BrandMark/><span>IAVSE</span>
    </Link>
    <nav className="iavse-header__nav" aria-label={copy.nav}>
      {items.map(item => <Link key={item.id} href={item.href} prefetch={false} className="iavse-header__link" aria-current={active === item.id ? 'page' : undefined} aria-label={item.label}>
        <HeaderLinkLabel label={item.label} compactLabel={item.compactLabel}/>
      </Link>)}
    </nav>
    <div className="iavse-header__identity">
      <HeaderContact/>
      <LanguageSwitcher/>
      <ProjectLinks/>
      <div className="iavse-header__account"><AuthNav/></div>
    </div>
  </header>;
}

/** The native Next status keeps feedback tied to the destination's actual work. */
function HeaderLinkLabel({label, compactLabel}: {label: string; compactLabel: string}) {
  const {pending} = useLinkStatus();
  useNavigationPending(pending);
  return <span className="iavse-header__link-label" data-nav-pending={pending || undefined} aria-busy={pending || undefined}>
    <span className="iavse-header__full-label">{label}</span>
    <span className="iavse-header__compact-label" aria-hidden="true">{compactLabel}</span>
  </span>;
}

function ProjectLinks(){
  const {locale}=useLocale();
  const path=usePathname();
  const links=useRef<HTMLDetailsElement>(null);
  const label=locale==='zh'?'更多':locale==='ja'?'その他':'More';
  useEffect(()=>{
    const root=links.current;
    if(!root)return;
    root.open=false;
    const outside=(e:PointerEvent)=>{if(!root.contains(e.target as Node))root.open=false;};
    document.addEventListener('pointerdown',outside);
    return ()=>document.removeEventListener('pointerdown',outside);
  },[path]);
  return <details ref={links} className="iavse-projects" onBlur={e=>{
    if(!e.currentTarget.contains(e.relatedTarget as Node))e.currentTarget.open=false;
  }} onKeyDown={e=>{
    if(e.key==='Escape'&&links.current?.open){
      links.current.open=false;
      links.current.querySelector('summary')?.focus();
    }
  }}>
    <summary aria-label={label}><span>{label}</span><ChevronDown size={13}/><Menu size={20}/></summary>
    <div className="iavse-project-list" onClick={()=>{if(links.current)links.current.open=false;}}>
      <Link href="/downloads" prefetch={false}><Download size={18}/>{locale==='zh'?'下载桌面端':locale==='ja'?'ダウンロード':'Desktop app'}</Link>
      <a href="https://vibe-ssh.intmainjhy.cn/" target="_blank" rel="noopener noreferrer"><Icon name="terminal"/>Vibe SSH<ArrowUpRight size={15}/></a>
      <div className="iavse-repository-links">
        <a href="https://github.com/IntMainJhy/IAVSE" target="_blank" rel="noopener noreferrer" aria-label="IAVSE · GitHub"><img src="/brand/github.svg" alt="" width="18" height="18"/>GitHub<ArrowUpRight size={15}/></a>
        <a href="https://atomgit.com/InMainJhy/IAVSE" target="_blank" rel="noopener noreferrer" aria-label="IAVSE · AtomGit"><img src="/brand/atomgit.png" alt="" width="18" height="18"/>AtomGit<ArrowUpRight size={15}/></a>
      </div>
    </div>
  </details>;
}
