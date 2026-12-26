import {headers} from 'next/headers';
import {PublicFrame} from '@/components/PublicSite';
import {AuthorPage} from '@/components/AuthorPage';
import {publicAuthor,authorExamples,canEditAuthorTimeline} from '@/lib/author-page.mjs';
import {serverI18n} from '@/lib/server-i18n';
import './author.css';

export const dynamic='force-dynamic';
export const runtime='nodejs';

export async function generateMetadata(){
 const {locale}=await serverI18n();
 const title=locale==='en'?'Meet the creator':locale==='ja'?'運営者について':'站长主页';
 const description=locale==='en'?'Projects, writing and milestones from the creator of IAVSE.':
  locale==='ja'?'IAVSE 運営者の制作実績や記事、これまでの歩み。':'了解 IAVSE 站长的经历、项目与开发手记。';
 return {title:title+' · IAVSE',description,metadataBase:new URL(process.env.PUBLIC_URL||'http://localhost:3008'),alternates:{canonical:'/author'}};
}

export default async function Page(){
 const {locale}=await serverI18n(),requestHeaders=await headers();
 const host=requestHeaders.get('host')||new URL(process.env.PUBLIC_URL||'http://localhost:3008').host;
 const req=new Request('http://'+host+'/author',{headers:requestHeaders});
 return <PublicFrame path={['author']}>
  <AuthorPage locale={locale} author={publicAuthor(req,locale)} examples={authorExamples(locale)} editable={canEditAuthorTimeline(req)}/>
 </PublicFrame>;
}
