// Keep ingestion out of request handling, the Edge runtime and the admin-only service.
export async function register(){
  if(process.env.NEXT_RUNTIME==='nodejs' && process.env.NODE_ENV==='production'
     && process.env.NEXT_PHASE!=='phase-production-build' && process.env.APP_SURFACE!=='admin'
     && process.env.COMPETITION_SYNC!=='off'){
    const {startCompetitionClock}=await import('./lib/competitions/index.mjs');
    startCompetitionClock();
  }
}
