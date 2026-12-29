// The original Sea breeze scene and RBP interactions stay on the site introduction.
// See docs/licenses/RBP-Portfolio.txt for the experience, stack and contact controls.
import Link from 'next/link';
import {ArrowRight, ArrowUpRight, BookOpen, Globe, PanelsTopLeft, Sparkles} from 'lucide-react';
import {AboutSeaBreeze} from '../AboutSeaBreeze';
import {SiteTools} from '../SiteTools';
import {Experience} from './about/experience';
import {Stack} from './about/stack';
import {ContactButton} from './contact/contact-button';
import '@/app/resource-frame.css';
import '@/app/about-sea-breeze.css';

export function AboutPage({locale = 'zh'}: {locale?: string}) {
 const say = (zh: string, en: string, ja: string) => locale === 'en' ? en : locale === 'ja' ? ja : zh;
 const channels = [
  {
   type: 'designs', icon: PanelsTopLeft, title: say('UI 设计', 'UI design', 'UIデザイン'),
   text: say('预览模板，查阅设计规范、源码和许可。', 'Preview templates and check design guidelines, code and licenses.', 'サイトのテンプレートを見て、設計指針やソース、ライセンスを確認できます。'),
  },
  {
   type: 'skills', icon: Sparkles, title: 'AI Skills',
   text: say('按任务挑选 Skill，查看安装步骤和适用软件。', 'Find a Skill for your task, check compatible tools and learn how to install it.', '作業に合う Skill を探し、対応する AI ツールと導入手順を確認できます。'),
  },
  {
   type: 'docs', icon: BookOpen, title: say('文档', 'Docs', 'ドキュメント'),
   text: say('跟着指南搭建个人主页，学习撰写和发布文章。', 'Follow a guide to set up a homepage and publish your first article.', 'ガイドに沿ってホームページを作り、最初の記事を公開できます。'),
  },
  {
   type: 'resources', icon: Globe, title: say('网站与工具', 'Websites & tools', 'サイトとツール'),
   text: say('访问原站，查找组件库、动效示例和开发手册。', 'Explore component libraries, animation demos and developer references at the source.', 'コンポーネント集やアニメーションの実例、開発資料を公式サイトで読めます。'),
  },
 ];

 return <div className="about-page" data-iavse-about>
  <header className="about-intro" id="about-letter">
   <div>
    <h1 id="about-letter-title">{say('关于 ', 'About ', '')}<em>IAVSE</em>{locale === 'ja' && ' について'}</h1>
    <p className="about-lead" data-iavse-about-intro>{say(
     'IAVSE 是设计师和开发者查找设计资源、交流创作经验的社区。',
     'IAVSE is a design resource directory and creative community for designers and developers.',
     'IAVSE はデザイナーや開発者のためのデザイン資料集であり、クリエイターの交流の場です。',
    )}</p>
    <p>{say(
     '我们按用途整理网站模板、设计规范和实用工具。你可以先挑一份设计，和大家讨论实现方法，再把作品和制作过程写进自己的博客。',
     'We organize templates, design systems and tools by task. Find a reference for your project, discuss how to build it and share the results on your blog.',
     'テンプレートやデザインシステム、ツールを用途別にまとめています。制作の参考を探し、実装方法を相談したり、作品や制作の過程をブログで紹介したりできます。',
    )}</p>
    <div className="about-actions">
     <Link href="/resources" className="platform-primary">{say('浏览资源目录', 'Browse resources', 'リソースを探す')}<ArrowRight size={17} aria-hidden="true"/></Link>
     <Link href="/docs/getting-started">{say('新手指南', 'Getting started', 'はじめての方へ')}</Link>
    </div>
   </div>
   <AboutSeaBreeze/>
  </header>

  <section className="about-resources" aria-labelledby="about-resources-title">
   <h2 id="about-resources-title">{say('资源目录', 'Resource directory', 'リソース一覧')}</h2>
   <div className="about-channel-grid">
    {channels.map(({type, icon: Glyph, title, text}) =>
     <Link key={type} href={'/resources?type=' + type} prefetch={false} className="about-channel collection-file" data-kind={type}>
      <h3 className="collection-tab"><Glyph size={18} aria-hidden="true"/>{title}</h3>
      <p className="about-sheet">{text}</p>
      <ArrowRight size={18} aria-hidden="true"/>
     </Link>
    )}
   </div>
  </section>

  <div className="about-creators">
   <img src="/media/product-story/studio.webp" srcSet="/media/product-story/studio-960.webp 960w, /media/product-story/studio.webp 1536w" sizes="(max-width: 767px) 100vw, 48vw" alt="" width={1536} height={1024} loading="lazy"/>
   <div>
    <section aria-labelledby="about-community-title">
     <h2 id="about-community-title">{say('社区', 'Community', 'コミュニティ')}</h2>
     <p>{say(
      '遇到布局难题，或刚试过一个新工具？在社区贴出你的做法和遇到的问题，和其他创作者讨论。登录后还可以收藏帖子，关注作者。',
      'Working through a tricky layout or trying a new tool? Share what you tried and ask other creators for feedback. Sign in to save posts and follow authors.',
      'レイアウトに悩んだり、新しいツールを試したりしたら、試した方法や疑問を投稿してみましょう。ログインすると、投稿の保存や作者のフォローもできます。',
     )}</p>
     <div className="about-actions"><Link href="/community">{say('浏览社区', 'Visit the community', 'コミュニティを見る')}<ArrowRight size={17} aria-hidden="true"/></Link></div>
    </section>
    <section aria-labelledby="about-space-title">
     <h2 id="about-space-title">{say('博客空间', 'Blog spaces', 'ブログスペース')}</h2>
     <p>{say(
      '在 3D 画廊逛逛其他创作者的主页。也可以选一套模板，在画布上排好自己的作品、文章和介绍，预览后再发布。',
      'Explore creators’ homepages in the 3D gallery. To make your own, choose a template, arrange your work, articles and bio on the canvas, then preview and publish.',
      '3D ギャラリーで他の人のホームページを見てみましょう。自分のページはテンプレートを選び、作品や記事、自己紹介をキャンバスに配置して、プレビュー後に公開できます。',
     )}</p>
     <div className="about-actions">
      <Link href="/blogs">{say('探索 3D 画廊', 'Explore the 3D gallery', '3D ギャラリーを見る')}<ArrowRight size={17} aria-hidden="true"/></Link>
      <Link href="/workspace/blog">{say('创建我的空间', 'Create my space', '自分のスペースを作る')}</Link>
     </div>
    </section>
   </div>
  </div>

  <div className="about-foundations">
   <Experience locale={locale}/>
   <Stack locale={locale}/>
  </div>

  <section className="about-contact" aria-labelledby="about-contact-title">
   <h2 id="about-contact-title">{say('开源与联系', 'Source and contact', 'ソースコードとお問い合わせ')}</h2>
   <p>{say(
    '网站的原创代码采用 MIT 许可。第三方模板、字体和素材保留各自的许可，使用前请查看原项目的说明。发现问题或想提出改进建议，欢迎在 GitHub 上联系我们。',
    'Our original website code is available under the MIT license. Third-party templates, fonts and assets have their own terms. Check the original project before use. You can report a bug or suggest a change on GitHub.',
    '当サイト独自のコードは MIT ライセンスで公開しています。外部のテンプレートやフォント、素材はそれぞれの利用条件をご確認ください。不具合や改善のご提案は GitHub で受け付けています。',
   )}</p>
   <div className="about-actions">
    <Link href="https://github.com/IntMainJhy/IAVSE" target="_blank" rel="noopener noreferrer">GitHub<ArrowUpRight size={16} aria-hidden="true"/></Link>
    <ContactButton locale={locale}/>
    <Link href="/author">{say('站长主页', 'Meet the creator', '運営者の紹介')}</Link>
    <Link href="/competitions">{say('竞赛日历', 'Competition calendar', '大会カレンダー')}</Link>
    <Link href="/report">{say('举报与投诉', 'Report a concern', '通報・苦情')}</Link>
   </div>
   <footer className="about-footer">
    <span>IAVSE &copy; 2026</span>
    <Link href="/workspace/account">{say('我的账号', 'My account', 'マイアカウント')}</Link>
    <Link href="/legal/privacy">{say('隐私政策', 'Privacy policy', 'プライバシーポリシー')}</Link>
    <SiteTools/>
   </footer>
  </section>
 </div>;
}
