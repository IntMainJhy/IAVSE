import test from 'node:test';
import assert from 'node:assert/strict';
import {chinaSources} from '../src/lib/competitions/china.mjs';
import seeds from '../src/lib/competitions/china-seed.json' with {type:'json'};
import {normalizeRecord} from '../src/lib/competitions/records.mjs';

const source = id => chinaSources.find(row => row.id === id);
const load = (id, body) => source(id).load(async () => body);

test('China seeds reference known sources and valid event pages, with AtomGit curated only', () => {
  assert.equal(source('atomgit').load, null);
  assert.equal(source('atomgit').url, 'https://competitions.atomgit.com/competition');
  assert.equal(new Set(seeds.map(row => row.url)).size, seeds.length);
  assert.deepEqual(new Set(chinaSources.filter(row => !row.allowEmpty).map(row => row.id)), new Set(seeds.map(row => row.sourceId)));
  for (const seed of seeds) {
    assert.ok(normalizeRecord(seed, seed.sourceId), seed.title);
    assert.notEqual(seed.url, source(seed.sourceId).url);
    assert.equal(seed.country, '中国');
  }
});

const rss = items => `<rss version="2.0"><channel>
  <link>https://blog.csdn.net/csdn_codechina</link>${items}</channel></rss>`;
const post = (id, title, description='') => `<item><title><![CDATA[${title}]]></title>
  <link>https://blog.csdn.net/csdn_codechina/article/details/${id}</link>
  <pubDate>Fri, 25 Dec 2026 14:32:10 +0800</pubDate><description>${description}</description></item>`;

test('AtomGit uses the account RSS only, with explicit archives, deduplication and no inferred dates', async () => {
  const rows = await source('atomgit-news').load(async url => {
    assert.equal(url, 'https://rss.csdn.net/csdn_codechina/rss/map');
    return rss(
      post(1, '项目成果｜开源测试挑战赛圆满收官') +
      post(2, '开源测试挑战赛报名正式启动') +
      post(3, '开源项目黑客松｜报名启动') +
      post(4, 'open-eBackup 贡献者大赛开启报名') +
      post(5, '算子实现大赛正式开赛', 'https://competition.gitcode.com/competition/2130662551922257921/intro') +
      post(6, 'AI 青年训练营开放报名') +
      post(7, '临近截止的项目挑战赛即将收官') +
      post(8, '不明大赛启动').replace('blog.csdn.net', 'example.org')
    );
  });
  assert.deepEqual(rows.map(row => [row.title, row.isArchive, row.kind]), [
    ['开源测试挑战赛', true, 'platform'], ['开源项目黑客松', false, 'hackathon']
  ]);
  assert.equal(rows[0].url, 'https://blog.csdn.net/csdn_codechina/article/details/1');
  assert.ok(rows.every(row => !row.start && !row.end && !row.deadline));
});

test('AtomGit allows a valid feed without contests but rejects truncated feeds and unexpected accounts', async () => {
  const xml = rss(post(1, '开源项目回顾'));
  assert.equal(source('atomgit-news').allowEmpty, true);
  assert.deepEqual(await load('atomgit-news', xml), []);
  await assert.rejects(load('atomgit-news', xml.slice(0, -6)));
  await assert.rejects(load('atomgit-news', xml.replace('csdn_codechina', 'wrong_account')));
  await assert.rejects(load('atomgit-news', '<html></html>'));
});

test('Nowcoder keeps registration and match windows separate across New Year', async () => {
  const card = (url, start, registration) => `
    <div class="platform-item-cont">
      <h4><a href="${url}">牛客跨年场</a>报名中</h4>
      <li class="time-icon">${registration}</li>
      <li class="match-time-icon">比赛时间： ${start} 21:00 至 2027-01-01 00:05</li>
    </div>`;
  const rows = await load('nowcoder',
    card('/acm/contest/321', '2026-12-31', '报名时间：2026-12-01 00:00 至 2026-12-29 13:00') +
    card('/acm/contest/322', '2026-12-31', '报名时间：待定') +
    card('//example.org', '2026-12-31', '') +
    card('/acm/contest/323', '2026-02-30', '') +
    card('/acm/contest/324', '2027-01-02', ''));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].url, 'https://ac.nowcoder.com/acm/contest/321');
  assert.equal(rows[0].title, '牛客跨年场');
  assert.deepEqual([rows[0].start, rows[0].end, rows[0].deadline], ['2026-12-31','2027-01-01','2026-12-29']);
  assert.equal(rows[1].deadline, '');
});

test('CCPC uses only recent official contests and ignores unreliable listing dates', async () => {
  const item = {title:'CCPC 总决赛', level:'national', season_key:'2026', id:'2026-finals', date_start:'2026-03-02'};
  const rows = await load('ccpc', JSON.stringify({items:[
    item, {...item, title:'test'}, {...item, level:'school'}, {...item, id:'../wrong'},
    {...item, season_key:'2021', id:'2021-finals'}
  ]}));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].url, 'https://iccpc.cn/schedule/2026-finals');
  assert.equal(rows[0].start, '');
  assert.equal(rows[0].deadline, '');
  await assert.rejects(load('ccpc', '<html>异常页面</html>'));
});

test('CUMCM and CACC recognize new registrations, not recaps, workshops or publication dates', async () => {
  for (const [id, path, registration, other] of [
    ['cumcm','/html_cn/node/a123.html','2028 高教社杯全国大学生数学建模竞赛第一次通知','2028年全国大学生数学建模竞赛培训与应用研究研讨会第一次通知'],
    ['cacc','/Media_list/cacc/2028-09-28/0123.shtml','关于第五届CCF算法能力大赛区域赛报名的通知','第五届CCF算法能力大赛区域赛报名即将截止']
  ]) {
    const page = `<a href="${path}">${registration}</a>
      <a href="${path}">${registration}</a>
      <a href="https://example.org">${registration}</a>
      <a href="${path.replace('123','456')}">${other}</a>`;
    const rows = await load(id, page);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].url, new URL(path, source(id).url).href);
    assert.deepEqual([rows[0].start, rows[0].end, rows[0].deadline], ['', '', '']);
  }
});
