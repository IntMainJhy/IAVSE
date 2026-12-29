import {todayInChina} from './model.mjs';
// Only the approved, normalized event may cross into the public calendar.
const initialized=new WeakSet();
export const submissionSource={id:'community',name:'用户投稿',url:'/competitions?source=community'};
export function ensureSubmissions(d){
  if(initialized.has(d))return;
  d.exec(`CREATE TABLE IF NOT EXISTS competition_submissions(
    id TEXT PRIMARY KEY, owner TEXT, original TEXT NOT NULL, target TEXT NOT NULL,
    event TEXT NOT NULL, incomplete INTEGER NOT NULL, created TEXT NOT NULL, reviewed TEXT,
    status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','removed')),
    reason TEXT NOT NULL DEFAULT '', version INTEGER NOT NULL DEFAULT 1
  );
  CREATE UNIQUE INDEX IF NOT EXISTS competition_submission_url ON competition_submissions(target)
    WHERE status IN ('pending','approved');
  CREATE INDEX IF NOT EXISTS competition_submission_queue ON competition_submissions(status,created DESC);
  CREATE INDEX IF NOT EXISTS competition_submission_mine ON competition_submissions(owner,created DESC);`);
  initialized.add(d);
}
export function approvedSubmissions(d){
  ensureSubmissions(d);
  return d.prepare("SELECT event,reviewed FROM competition_submissions WHERE status='approved'").all().map(row=>{
    const event=JSON.parse(row.event),at=Date.parse(row.reviewed);
    if(Number.isFinite(at))event.listedDay=todayInChina(at);
    return event;
  });
}
