// Run from repository root. Only synthetic pages on loopback, no account or device.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

function scripts(ref) {
  function read(name) {
    const file = 'entry/src/main/ets/' + name + '.ets';
    return ref ? execFileSync('git', ['show', ref + ':' + file], { encoding: 'utf8' }) :
      fs.readFileSync(file, 'utf8');
  }
  const thread = read('presentation/thread/ThreadDetailPage');
  const home = read('presentation/home/HomePage');
  const filter = read('domain/reader/FourD4yForumFilter');
  const array = thread.split('private getThreadExtractionScript(): string {')[1].split('return [')[1]
    .split("].join('\\n');")[0];
  const template = home.split('await this.forumWebController.runJavaScript(')[1].split('`')[1];
  const list = template.replace(/\$\{(buildFourD4y\w+)\(\)\}/g, (_, name) =>
    filter.split('function ' + name + '(): string {')[1].split('`')[1]);
  return { thread: Function('return [' + array + ']')().join('\n'), list: Function('return `' + list + '`')(),
    blocked: [home, thread].map(s => s.includes('.onlineImageAccess(this.needsWebVerification)')) };
}

const versions = [scripts('v1.0.0-beta.4'), scripts('v1.0.0-beta.6.1'), scripts('')];
assert.deepEqual(versions.map(v => v.blocked), [[false,false],[false,false],[true,true]]);
const scenarios = [
  ['text', 0, 0], ['first', 4, 60], ['hot', 4, 60], ['list', 12, 60],
  ['page2', 6, 60], ['heavy', 36, 60], ['slow', 12, 320]
];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
let requests = 0;
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const [name, count, delay] = scenarios.find(s => url.pathname.startsWith('/' + s[0] + '/')) || [];
  if (req.url === '/blank') return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<body>');
  if (!name) return res.writeHead(404).end();
  if (url.pathname.endsWith('.png')) {
    requests++;
    return setTimeout(() => res.writeHead(200, { 'Content-Type': 'image/png',
      'Cache-Control': 'public,max-age=3600' }).end(png), delay);
  }
  const img = i => '<img class="attach" src="/' + name + '/' + i + '.png">';
  const html = '<!doctype html><meta charset=utf-8><title>fixture</title><table>' +
    Array.from({ length: 30 }, (_, i) => {
      const images = Array.from({ length: count }, (_, j) => j % 30 === i ? img(j) : '').join('');
      const body = name === 'list' ? '<a href="viewthread.php?tid=' + (i+1) + '">title</a>' + images :
        '<div id="post_' + (i+1) + '"><div class="replycon">' + '姝ｆ枃'.repeat(150) + images + '</div></div>';
      return '<tr><td class="listcon">' + body + '</td></tr>';
    }).join('') + '</table>';
  // CSP simulates the Web network image gate without disabling browser caching.
  if (url.searchParams.has('block')) res.setHeader('Content-Security-Policy', "img-src 'none'");
  setTimeout(() => {
    res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Cache-Control': 'no-store' });
    res.write(html.slice(0, 120));
    setTimeout(() => res.end(html.slice(120)), name === 'slow' ? 120 : 5);
  }, name === 'slow' ? 180 : 15);
});

async function sample(browser, scenario, index) {
  const [name, count] = scenario;
  const list = name === 'list';
  const version = versions[index];
  const block = version.blocked[list ? 0 : 1];
  const start = performance.now();
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const setup = performance.now()-start;
    const url = 'http://127.0.0.1:' + server.address().port + '/' + name +
      '/read?fid=2&tid=1&oh_load=1&page=' + (name === 'page2' ? 2 : 1) + (block ? '&block' : '');
    if (name === 'hot' || list || name === 'page2') {
      const prior = name === 'hot' ? url.replace('&block', '') : url.replace('/' + name + '/', '/text/');
      await page.goto(prior.replace('page=2','page=1').replace('oh_load=1','oh_load=0'));
    }
    requests = 0;
    await page.goto(url);
    const data = await page.evaluate(script => {
      const nav = performance.getEntriesByType('navigation')[0];
      const start = performance.now();
      const path = location.pathname.includes('/list/') ? 'forumdisplay.php' : 'viewthread.php';
      const json = Function('location', 'return ' + script)(
        new URL('https://www.4d4y.com/forum/' + path + location.search));
      const end = performance.now();
      const payload = JSON.parse(json);
      const parsed = performance.now();
      return { json, rows: (payload.posts || payload.threads).length, dns: nav.domainLookupEnd-nav.domainLookupStart,
        tcp: nav.connectEnd-nav.connectStart, wait: nav.responseStart-nav.requestStart,
        transfer: nav.responseEnd-nav.responseStart, domTail: nav.domContentLoadedEventEnd-nav.responseEnd,
        tail: nav.loadEventEnd-nav.domContentLoadedEventEnd, load: nav.loadEventEnd,
        extract: end-start, parse: parsed-end, ready: parsed,
        decoded: [...document.images].filter(i=>i.naturalWidth>0).length };
    }, list ? version.list : version.thread);
    assert.equal(data.rows, 30);
    if (block) assert.equal(requests, 0);
    assert.equal(data.decoded, block ? 0 : count);
    if (!list) for (let i=0;i<count;i++) assert.ok(data.json.includes('/'+name+'/'+i+'.png'));
    const hash = createHash('sha256').update(data.json).digest('hex');
    const payload = JSON.parse(data.json);
    const lines = list ? payload.threads.map(t => t.title) :
      payload.posts.map(p => p.content.map(item => item.value || '').join(''));
    delete data.json;
    // Model a separate visible renderer. This measures browser decode, never ArkUI.
    const hiddenRequests = requests;
    const visible = await context.newPage();
    await visible.goto('http://127.0.0.1:' + server.address().port + '/blank');
    // Two animation frames bound a DOM update opportunity, not actual screen presentation.
    const paint = await visible.evaluate(async lines => {
      const start = performance.now();
      for (const line of lines) {
        const row = document.createElement('div');
        row.textContent = line;
        document.body.appendChild(row);
      }
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return performance.now() - start;
    }, lines);
    const visibleMs = await visible.evaluate(async ({name, count}) => {
      const start = performance.now();
      await Promise.all(Array.from({ length: count }, async (_, i) => {
        const image = new Image();
        document.body.appendChild(image);
        image.src = '/' + name + '/' + i + '.png';
        await image.decode();
      }));
      return performance.now()-start;
    }, {name, count});
    return { name, index, block, requests: hiddenRequests, visibleRequests: requests-hiddenRequests,
      visibleMs, setup, hash, paint, ...data };
  } finally { await context.close(); }
}

(async () => {
  server.listen(0,'127.0.0.1');
  await require('node:events').once(server,'listening');
  const options = { channel: process.env.CHANNEL || 'msedge' };
  const browser = await chromium.launch(options);
  const samples = [];
  try {
    for (const scenario of scenarios) {
      for (let r=0;r<Number(process.argv[2] || 5);r++) {
        for (let j=0;j<3;j++) {
          const start = performance.now();
          const instance = scenario[0] === 'first' ? await chromium.launch(options) : browser;
          const launch = instance === browser ? 0 : performance.now()-start;
          try {
            samples.push({ launch, ...await sample(instance, scenario, (j+r)%3) });
          } finally {
            if (instance !== browser) await instance.close();
          }
        }
      }
      const group = samples.filter(x=>x.name===scenario[0]);
      assert.equal(new Set(group.filter(x=>x.index!==0).map(x=>x.hash)).size,1);
      console.error(scenario[0], 'OK');
    }
    console.log(JSON.stringify({ browser: browser.version(), node: process.version, samples }, (key, value) => typeof value === 'number' ? +value.toFixed(2) : value));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
