// Adapted from DavidHDev/rbp-portfolio @ 1581b9b8e5876f60e5eb844970747506980c4412.
// The expandable list now links to IAVSE guides. See docs/licenses/RBP-Portfolio.txt.
import Link from 'next/link';
import {ArrowRight, ChevronDown} from 'lucide-react';
import {aboutLabels} from './copy';

export function Experience({locale = 'zh'}: {locale?: string}) {
 const labels = aboutLabels(locale);
 const say = (zh: string, en: string, ja: string) => locale === 'en' ? en : locale === 'ja' ? ja : zh;
 const guides = [
  {href: '/docs/community', title: say('在社区分享内容', 'Share a post in the community', 'コミュニティに投稿する')},
  {href: '/docs/showcase', title: say('用模板搭建个人主页', 'Build a homepage from a template', 'テンプレートでホームページを作る')},
  {href: '/docs/moderation', title: say('了解审核与发布流程', 'How review and publishing work', '審査と公開の流れを確認する')},
  {href: '/docs/connect', title: say('把 AI 工具接入 IAVSE', 'Connect an AI tool to IAVSE', 'AI ツールを IAVSE に接続する')},
  {href: '/docs/desktop', title: say('连接桌面客户端', 'Connect the desktop app', 'デスクトップアプリを接続する')},
 ];
 const link = ({href, title}: typeof guides[number]) =>
  <Link href={href} key={href} prefetch={false}>{title}<ArrowRight size={16} aria-hidden="true"/></Link>;
 const first = 2;
 return <section className="about-guide" aria-labelledby="about-guide-title">
  <h2 id="about-guide-title">{labels.education}</h2>
  {guides.slice(0, first).map(link)}
  <details>
   <summary>
    <span>{labels.more(guides.length - first)}</span>
    <span>{labels.less}</span>
    <ChevronDown size={16} aria-hidden="true"/>
   </summary>
   {guides.slice(first).map(link)}
  </details>
 </section>;
}
