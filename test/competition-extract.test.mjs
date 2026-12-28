import {test,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {EventEmitter} from 'node:events';
import {createCompetitionExtractor,createDeadlineExtractor,parseCompetitionPage,parseRegistrationDeadline,submissionUrl} from '../src/lib/competitions/extract.mjs';
import {HttpError} from '../src/lib/content.mjs';

const url='https://events.example.org/contest/';
const basic='<h1>城市编程挑战赛</h1>';
const response=(body=basic,headers={},statusCode=200)=>Object.assign(Readable.from([Buffer.from(body)]),
  {statusCode,headers:{'content-type':'text/html; charset=UTF-8',...headers}});
const resolver=(...ips)=>async()=>ips.map(address=>({address}));
const transport=handler=>(options,callback)=>{
  const stream=new EventEmitter();
  queueMicrotask(()=>callback(handler(options)));
  return stream;
};
const status=code=>e=>e instanceof HttpError&&e.status===code;
beforeEach(t=>{
  const old=process.env.COMPETITION_DNS;
  delete process.env.COMPETITION_DNS;
  t.after(()=>{if(old===undefined)delete process.env.COMPETITION_DNS;else process.env.COMPETITION_DNS=old});
});

test('links retain meaningful query parameters and SPA routes, but strip tracking and reject private credentials',()=>{
  assert.equal(submissionUrl(' HTTPS://EVENTS.example.org:443/contest/?utm_source=site&id=42#about '),url+'?id=42');
  assert.equal(submissionUrl(url+'?fbclid=bad#/details?id=42&utm_campaign=x'),url+'#/details?id=42');
  for(const invalid of ['',{},'http://events.example.org/','https://admin@events.example.org/','https://events.example.org:8080/',
    'https://localhost/','https://example.local/','https://func.internal./','https://127.0.0.1/','https://[::1]/',
    url+'login/session',url+'#/oauth2/callback',url+'?access_token=x',url+'?api%5Fkey=x',url+'#/event?sessionId=x',
    url+'?X-Amz-Signature=x',url+'?id=1\n2',url+'a'.repeat(1501)])assert.throws(()=>submissionUrl(invalid),status(400));
});

test('structured Event properties take priority and never treat publication or purchase dates as registration cutoffs',()=>{
  const event={'@type':['Thing','SportsEvent'],name:'Robotics hackathon',description:'<b>Build robots</b> together.',
    startDate:'2027-05-01T00:00:00+09:00',endDate:'2027-05-03T14:00:00+09:00',
    location:[{'@type':'VirtualLocation'},{'@type':'Place',address:{addressCountry:'JP',addressLocality:'Tokyo'}}],
    offers:{validThrough:'2027-03-02'}};
  const html='<title>Other title</title><meta property="article:published_time" content="2001-05-01">'+
    '<script type="application/ld+json">'+JSON.stringify({'@graph':[event]})+'</script><p>作品提交截止：2027-04-30</p>';
  assert.deepEqual(parseCompetitionPage(html,url),{title:event.name,url,kind:'hackathon',mode:'hybrid',country:'日本',region:'Tokyo',
    start:'2027-05-01',end:'2027-05-03',deadline:'',summary:'Build robots together.'});
});
test('Chinese labeled ranges handle year rollover, time of day, registration and submission separately',()=>{
  const html='<h1>未来线上黑客松</h1><dl><dt>报名</dt><dd>2026.12.12 – 2027.01.04</dd>'+
    '<dt>比赛</dt><dd>2027.01.11 – 01.17（线上 7 天）</dd></dl><p>作品提交截止：2027 年 1 月 15 日</p>';
  const item=parseCompetitionPage(html,url);
  assert.deepEqual([item.deadline,item.start,item.end,item.mode],['2027-01-04','2027-01-11','2027-01-17','online']);
  const og='<meta property="og:title" content="全国创业大赛"><meta name="description" content="共创未来">';
  const contest=parseCompetitionPage(og+'<div>地点：浙江省杭州市滨江区</div><p>2026年11月5日 22:00 报名截止</p>'+
    '<div>活动时间：2026 年 12 月 31 日 16:00 至 1 月 2 日</div>',url);
  assert.deepEqual([contest.country,contest.region,contest.kind,contest.start,contest.end,contest.deadline,contest.summary],
    ['中国','杭州','innovation','2026-12-31','2027-01-02','2026-11-05','共创未来']);
  const partial=parseCompetitionPage(basic+'<p>报名时间：2027-01-01 开放</p><p>比赛时间：2027年1月11日 19:00–21:00</p>',url);
  assert.equal(partial.deadline,'');
  assert.equal(partial.end,'');
  assert.equal(parseCompetitionPage(basic+'<p>报名截止：2027-02-29</p>',url).deadline,'');
});
test('a contest duration preserves the host date, and purchase or submission dates remain separate',()=>{
  const html='<title>City Programming Contest</title><small>Contest Duration: '+
    '<time>2027-05-01 23:30:00+0900</time> - <time>2027-05-02 01:00:00+0900</time></small>'+
    '<p>Submission deadline: 2027-05-02</p><p>Registration closes on 2027-04-29</p>';
  const item=parseCompetitionPage(html,url);
  assert.deepEqual([item.start,item.end,item.deadline],['2027-05-01','2027-05-02','2027-04-29']);
  assert.throws(()=>parseCompetitionPage('<title>Access denied</title>',url),error=>status(422)(error)&&!error.pageUrl);
});

test('all DNS answers must be public before any connection, including mapped, local and reserved ranges',async()=>{
  let calls=0;
  for(const address of ['0.0.0.0','127.0.0.1','10.1.2.3','172.16.0.1','169.254.169.254','168.63.129.16','100.64.0.1','192.168.1.1',
    '198.18.1.2','192.0.2.5','224.0.0.20','::1','::ffff:127.0.0.1','fc00::1','fe80::1','64:ff9b::7f00:1','2001:db8::1','2002:7f00::1']){
    const extract=createCompetitionExtractor({resolve:resolver('1.1.1.1',address),request:transport(()=>{calls++;return response()})});
    await assert.rejects(extract(url),status(400));
  }
  assert.equal(calls,0);
});
test('pin TLS connections per hop, keep the final URL and never forward cookies or credentials',async()=>{
  const seen=[];
  const extract=createCompetitionExtractor({
    resolve:async host=>[{address:host==='events.example.org'?'1.1.1.1':'2606:4700:4700::1111'}],
    request:transport(options=>{
      seen.push(options);
      if(seen.length===1)return response('',{location:'https://final.example.org/event?utm_source=x&id=45','set-cookie':'x=bad'},302);
      return response();
    })
  });
  assert.equal((await extract(url+'#section')).url,'https://final.example.org/event?id=45');
  assert.deepEqual(seen.map(o=>[o.hostname,o.servername,o.headers.host,o.path]),[
    ['1.1.1.1','events.example.org','events.example.org','/contest/'],['2606:4700:4700::1111','final.example.org','final.example.org','/event?id=45']
  ]);
  for(const options of seen){
    assert.equal(options.agent,false);
    assert.equal(options.rejectUnauthorized,true);
    assert.ok(!options.headers.cookie&&!options.headers.authorization&&!options.headers.referer);
  }
});
test('redirects cannot downgrade, resolve to a private address or create an unbounded loop',async()=>{
  for(const [target,code] of [['http://events.example.org',400],['https://hidden.example.org',400],['/loop',502]]){
    let calls=0;
    const extract=createCompetitionExtractor({
      resolve:async host=>[{address:host==='hidden.example.org'?'10.0.0.1':'1.1.1.1'}],
      request:transport(()=>{calls++;return response('',{location:target},302)})
    });
    await assert.rejects(extract(url),status(code));
    assert.equal(calls,code===502?4:1);
  }
});
test('network failures, oversized content, unsupported media and readable but dynamic shells are distinct',async()=>{
  for(const [make,code] of [
    [()=>response('',{},503),502],
    [()=>response('binary',{'content-type':'image/jpeg'}),422],
    [()=>response('compressed',{'content-encoding':'gzip'}),422],
    [()=>response(basic,{'content-length':'3000000'}),422],
    [()=>response('x'.repeat(2*1024*1024+1)),422]
  ]){
    const extract=createCompetitionExtractor({resolve:resolver('1.1.1.1'),request:transport(make)});
    await assert.rejects(extract(url),error=>status(code)(error)&&!error.pageUrl);
  }
  const shell=createCompetitionExtractor({resolve:resolver('1.1.1.1'),request:transport(()=>response('<div id="app"></div>'))});
  await assert.rejects(shell(url),error=>status(422)(error)&&error.pageUrl===url);
  const slow=createCompetitionExtractor({resolve:()=>new Promise(resolve=>setTimeout(()=>resolve([]),50)),timeout:10});
  await assert.rejects(slow(url),status(504));
});
test('opt-in DNS only sends the hostname, validates every A record and never follows resolver redirects',async()=>{
  process.env.COMPETITION_DNS='cloudflare';
  for(const mode of ['ok','private','redirect']){
    let calls=0;
    const extract=createCompetitionExtractor({request:transport(options=>{
      calls++;
      if(calls>1){assert.equal(options.hostname,'1.1.1.1');return response()}
      assert.equal(options.hostname,'cloudflare-dns.com');
      assert.equal(options.path,'/dns-query?name=events.example.org&type=A');
      assert.equal(options.headers.accept,'application/dns-json');
      if(mode==='redirect')return response('',{location:url},301);
      const Answer=[{type:5,data:'alias.example.org'},{type:1,data:'1.1.1.1'}];
      if(mode==='private')Answer.push({type:1,data:'127.0.0.1'});
      return response(JSON.stringify({Status:0,Answer}),{'content-type':'application/dns-json'});
    })});
    if(mode==='ok')assert.equal((await extract(url+'?event=42')).kind,'programming');
    else await assert.rejects(extract(url),status(mode==='redirect'?502:400));
    assert.equal(calls,mode==='ok'?2:1);
  }
});

const edition={title:'Aurora Hackathon 2027',start:'2027-01-11',end:'2027-01-17'};
const official=(text,title=edition.title)=>'<h1>'+title+'</h1><main>'+text+'</main>';
const proof=text=>parseRegistrationDeadline(official(text),url,edition);

test('automatic deadlines keep the explicit registration evidence, not a later submission date',()=>{
  const samples=[
    ['报名截止时间：2027年1月4日 24:00','2027-01-04'],
    ['報名截止日期：2027-01-04','2027-01-04'],
    ['2027 年 1 月 4 日 报名截止','2027-01-04'],
    ['报名时间：即日起至2027年1月4日','2027-01-04'],
    ['报名 2026.12.12 – 2027.01.04','2027-01-04'],
    ['报名时间 2026年12月28日至1月4日','2027-01-04'],
    ['Registration closes on January 4th, 2027','2027-01-04'],
    ['Application deadline: 4 Jan 2027','2027-01-04'],
    ['Register by 2027-01-06','2027-01-06'],
    ['Registration period: December 9, 2026 to January 5, 2027','2027-01-05']
  ];
  for(const [evidence,deadline] of samples)assert.deepEqual(proof('<p>'+evidence+'</p><p>比赛时间 2027-01-11 – 01-17</p><p>提交截止 2027-01-15</p>'),
    {deadline,evidence,url},evidence);
  const page=official('<dl><dt>报名</dt><dd>2026.12.12 – 2027.01.04</dd><dt>比赛</dt><dd>2027.01.11 – 01.17</dd></dl>','Aurora 线上黑客松');
  assert.equal(parseRegistrationDeadline(page,url,{...edition,title:'Aurora'}).deadline,'2027-01-04');
});

test('registration auto-fill abstains on unrelated, hidden, rolling, ambiguous and historical information',()=>{
  for(const text of [
    '作品提交截止：2027-01-04','2027年1月4日 建立團隊及提交方案截止日期','Submission deadline: January 4, 2027',
    '报名开放 2027-01-04','报名截止 2027-02-29','报名截止 2026-01-01','报名截止 2027-01-18',
    '报名截止 1 月 4 日','Rolling applications. Register by 2027-01-06','报名截止 2027-01-04，额满即止',
    '志愿者报名截止 2027-01-04','报名截止 2027-01-04；报名截止 2027-01-05','上届报名截止 2027-01-04',
    '<p hidden>报名截止 2027-01-04</p>','<script>报名截止 2027-01-04</script>','<aside>报名截止 2027-01-04</aside>',
    '比赛时间 2027-02-11 报名截止 2027-01-04'
  ])assert.equal(proof(text),null,text);
  for(const heading of ['Aurora Hackathon 2026','Different 2027','Aurora Hackathon 2027 赛事列表','Aurora Hackathon 2027 Winners']){
    assert.equal(parseRegistrationDeadline(official('报名截止 2027-01-04',heading),url,edition),null);
  }
  assert.equal(parseRegistrationDeadline(official('报名截止 2026-10-04','Aurora'),url,{...edition,title:'Aurora'}),null);
  assert.equal(parseRegistrationDeadline(official('报名截止 2027-01-04','Aurora'),url,{...edition,title:'Aurora'}).deadline,'2027-01-04');
  assert.equal(proof('<article>2027-01-10</article><article>2027-01-11 报名截止 2027-01-04</article>'),null);
  const twoEvents=JSON.stringify([{'@type':'Event',name:edition.title},{'@type':'Event',name:'Other'}]);
  assert.equal(proof('<script type="application/ld+json">'+twoEvents+'</script>报名截止 2027-01-04'),null);
});

test('one same-origin schedule subpage is allowed with independently checked DNS, title and dates',async()=>{
  for(const mode of ['ok','private','redirect','other','nested','offsite']){
    const requests=[];
    let resolutions=0;
    const inspect=createDeadlineExtractor({
      resolve:async()=>[{address:++resolutions===2&&mode==='private'?'127.0.0.1':'1.1.1.1'}],
      request:transport(options=>{
        requests.push(options.path);
        if(requests.length===1)return response(official('<nav><a href="'+(mode==='offsite'?'https://other.example.org':'')+'/keydates">重要日期</a></nav>'));
        if(mode==='redirect')return response('',{location:'https://other.example.org/redirect'},302);
        return response(official(mode==='nested'?'<a href="/dates-2">Key dates</a>':'报名截止 2027-01-04',mode==='other'?'Other 2027':edition.title));
      })
    });
    if(['private','redirect'].includes(mode))await assert.rejects(inspect(url,edition),status(400));
    else if(mode==='ok')assert.deepEqual(await inspect(url,edition),{deadline:'2027-01-04',evidence:'报名截止 2027-01-04',url:'https://events.example.org/keydates'});
    else assert.equal(await inspect(url,edition),null);
    assert.equal(requests.length,['offsite','private'].includes(mode)?1:2);
  }
});
