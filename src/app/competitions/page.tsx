import {PublicFrame} from '@/components/PublicSite';
import {serverI18n} from '@/lib/server-i18n';
import {readCompetitions} from '@/lib/competitions/index.mjs';
import {CompetitionDirectory} from './CompetitionDirectory';
import './competitions.css';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function generateMetadata(){
  const {locale}=await serverI18n();
  const title=locale==='en'?'Competition calendar':locale==='ja'?'大会カレンダー':'竞赛日历';
  return {title:title+' · IAVSE',metadataBase:new URL(process.env.PUBLIC_URL||'http://localhost:3008'),alternates:{canonical:'/competitions'}};
}
export default async function Competitions(){
  const {locale}=await serverI18n();
  return <PublicFrame path={['competitions']}><CompetitionDirectory data={readCompetitions()} locale={locale}/></PublicFrame>;
}
