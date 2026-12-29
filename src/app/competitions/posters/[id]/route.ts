import {readCompetitions} from '@/lib/competitions/index.mjs';
import {competitionHighlights} from '@/lib/competitions/highlights.mjs';
import {createPosterCache} from '@/lib/competitions/posters.mjs';

export const runtime='nodejs';
const poster=createPosterCache();

// No client-provided URL. Only the current public carousel may initiate a fetch.
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!/^[a-f0-9]{20}$/.test(id))return new Response(null,{status:404});
  const {items,today}=readCompetitions();
  const slide=competitionHighlights(items,today).find(({item})=>item.id===id);
  if(!slide)return new Response(null,{status:404});
  const bytes=await poster(slide.item);
  if(!bytes)return new Response(null,{status:204,headers:{'Cache-Control':'public, max-age=900'}});
  return new Response(new Uint8Array(bytes),{headers:{
    'Content-Type':'image/webp','Cache-Control':'public, max-age=3600, stale-while-revalidate=43200',
    'X-Content-Type-Options':'nosniff'
  }});
}
