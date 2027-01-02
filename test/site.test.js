'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

test('ойын таңдау, ескі сілтемелер және екі ойынның беттері', async (t) => {
  const port = 3457;
  const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: port, HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => srv.kill());
  await new Promise((ok) => srv.stdout.once('data', ok));
  const get = async (p) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { redirect: 'manual' }); return { status: r.status, text: await r.text() }; };

  assert.match((await get('/')).text, /Қай ойынды ойнаймыз/);
  for (const p of ['/bunker', '/?room=1234']) assert.match((await get(p)).text, /src="\/app\.js"/);
  assert.equal((await get('/pana')).status, 301);
  const pana = await get('/pana/');
  assert.match(pana.text, /<title>Пана/);
  const asset = /src="(\/pana\/assets\/[^"]+\.js)"/.exec(pana.text)[1];
  assert.equal((await get(asset)).status, 200);
  assert.equal((await get('/pana/b/123456')).status, 200);
  assert.match((await get('/pana/socket.io/?EIO=4&transport=polling')).text, /"sid"/);
  for (const p of ['sal-da-tap', 'artyq-soz', 'kimmin', 'bir-arip', 'suret-tizbegi', 'jasyryn-bolme', 'shyn-ba', 'bir-ishara', 'kunnin-sozi', 'kartadan-tap', 'globus']) {
    assert.match((await get('/')).text, new RegExp(`href="/${p}"`));
    assert.match((await get('/' + p + '?room=1234')).text, new RegExp(`data-game="${p}"`));
    assert.equal((await get(`/party/art/${p}.svg`)).status, 200);
  }
  for (const p of ['/keme-izdeu', '/torttik?room=1234']) assert.equal((await get(p)).status, 302); // алынған ойындар
  assert.doesNotMatch((await get('/')).text, /keme-izdeu|torttik/);
  assert.equal((await get('/party/page.html')).status, 404);
  assert.equal((await get('/panama')).status, 404);
  assert.equal((await get('/pana/../server.js')).status, 404);
  assert.equal((await get('/healthz')).status, 200);
});
