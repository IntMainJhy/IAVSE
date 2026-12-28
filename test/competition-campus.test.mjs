import test from 'node:test';
import assert from 'node:assert/strict';
import {campusHosts,campusSources} from '../src/lib/competitions/campus.mjs';
import {createFeedReader} from '../src/lib/competitions/sync.mjs';
import {todayInChina} from '../src/lib/competitions/model.mjs';

const today = todayInChina();
async function parse(id,board,notices) {
  const source = campusSources.find(s => s.id === id);
  const requests = [];
  const read = createFeedReader(campusHosts,async url => {
    if (url.href === source.url) return new Response(board);
    assert.equal(url.origin,new URL(source.url).origin);
    requests.push(url.pathname);
    assert.ok(Object.hasOwn(notices,url.pathname),'Unexpected notice URL ' + url.href);
    return new Response(notices[url.pathname]);
  });
  const rows = await source.load(read);
  assert.deepEqual(requests,Object.keys(notices));
  return rows;
}

test('DLUT follows only public campus notice paths and keeps registration separate from fees',async () => {
  const item = (path,title='数学建模竞赛报名通知',day=today) =>
    '<a href="' + path + '"><div class="date fl">' + day.slice(0,7) + '<span>' + day.slice(-2) + '</span></div>' +
    '<h2>' + title + '</h2><p>摘要不能当作赛事时间</p></a>';
  const path = '/info/1371/123.htm';
  const board = item('../..' + path) + item(path) + item('https://cxcy.nuc.edu.cn/info/1040/321.htm') +
    item('https://user@ss.dlut.edu.cn' + path) + item('/info/1371/456.htm?extra=1') +
    item('/info/1371/789.htm','关于组织编程大赛宣讲会的通知') + item('/info/1371/234.htm','校内比赛参赛通知','2000-01-01') +
    item('/system/download.jsp') + item('javascript:alert(1)');
  const [row] = await parse('dlut',board,{[path]:'<div class="v_news_content">' +
    '数学建模竞赛将于北京时间2090年1月29日早上6点至2月2日早上10点举行。' +
    '报名时间：即日起 — 2089年12月31日。交费截止时间2090年1月1日。' +
    '<script>报名截止：2090年1月2日</script><a href="https://example.org/form">报名表</a></div>'});
  assert.equal(row.url,'https://ss.dlut.edu.cn' + path);
  assert.equal(row.title,'大连理工大学 · 数学建模竞赛');
  assert.deepEqual([row.start,row.end,row.deadline],['2090-01-29','2090-02-02','2089-12-31']);
});

test('China Pharmaceutical University reports only its own registration cutoff',async () => {
  const path = '/cf/4d/c940a12345/page.htm';
  const board = '<a class="news_link" href="' + path + '"><div class="news_title">' +
    '2090年重点科创竞赛（一）——生命科学竞赛</div><div class="news_date">' + today.replaceAll('-','.') + '</div></a>';
  const [row] = await parse('cpu-campus',board,{[path]:'<div class="wp_articlecontent">校内报名截止：2090年1月5日17:00前。' +
    '研究设计上传截止：2090年1月31日；成员加入截止：2090年3月31日。</div>'});
  assert.equal(row.title,'中国药科大学 · 生命科学竞赛');
  assert.deepEqual([row.start,row.end,row.deadline],['','','2090-01-05']);
  assert.match(row.summary,/中国药科大学/);
});

test('NUC distinguishes a month-only registration opening from upload deadlines and ambiguous dates',async () => {
  const notices = {}, list = [
    '报名时间：2089年12月—2090年3月5日24点，初赛作品提交截止时间：2090年4月1日。',
    '报名开始于2090年3月2日。作品截止：2090年3月12日。',
    '甲组报名截止：2090年3月1日。乙组报名截止：2090年3月3日。',
    '报名截止：2090年2月29日。','报名截止：2090年3月30日。'
  ];
  const board = list.map((notice,i) => {
    const path = '/info/1040/' + i + '.htm';
    if (i<4) notices[path] = '<div class="v_news_content">' + notice + '</div>';
    return '<li><a href="' + path + '">关于组织中北大学创新创业大赛校级选拔赛的通知</a><span>' + today + '</span></li>';
  }).join('');
  const rows = await parse('nuc',board,notices);
  assert.equal(rows.length,1);
  assert.equal(rows[0].deadline,'2090-03-05');
  assert.equal(rows[0].kind,'innovation');
});

test('HSU reads explicitly dated preliminary rounds and detects an unavailable board',async () => {
  const path = '/ad/24/c3744a5678/page.htm';
  const board = '<li><span class="date">' + today + '</span><a href="' + path + '">关于英语竞赛黄山学院（初赛）报名通知</a></li>';
  const [row] = await parse('hsu',board,{[path]:'<div class="wp_articlecontent">报名时间2089年12月25日—2090年3月12日。' +
    '初赛定于2090年4月18日举行。</div>'});
  assert.deepEqual([row.start,row.end,row.deadline],['2090-04-18','','2090-03-12']);
  await assert.rejects(parse('hsu','<p>维护中</p>',{}),/Missing campus notice board/);
});
