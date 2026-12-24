'use strict';
/* `justedit mcp`: the Model Context Protocol server over stdio, driven as a client would drive it
   (newline-delimited JSON-RPC 2.0). Pointed at Playwright's Chromium through LE_BROWSER. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BIN = path.join(ROOT, 'tools', 'le-cli', 'bin', 'justedit.js');
const cases = {};

function workdir(tag) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'le-mcp-' + tag + '-'));
  fs.mkdirSync(path.join(d, 'tmp'));
  fs.mkdirSync(path.join(d, 'root'));
  return d;
}

/* A tiny MCP client over the child's stdio. */
function client(dir, extraArgs) {
  const c = spawn(process.execPath, [BIN, 'mcp', '--root', path.join(dir, 'root')].concat(extraArgs || []), {
    cwd: dir, env: Object.assign({}, process.env, { LE_BROWSER: require('./lib/cli-browser').browserPath(), TMPDIR: path.join(dir, 'tmp') }), stdio: ['pipe', 'pipe', 'pipe']
  });
  const waiting = new Map();
  const lines = [];
  let buf = '', stderr = '';
  c.stderr.on('data', (d) => { stderr += d; });
  c.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let msg; try { msg = JSON.parse(line); } catch (e) { lines.push({ bad: line }); continue; }
      lines.push(msg);
      const key = Array.isArray(msg) ? 'batch' : msg.id;
      if (waiting.has(key)) { waiting.get(key)(msg); waiting.delete(key); }
    }
  });
  let id = 0;
  const api = {
    proc: c, lines, stderr: () => stderr,
    raw(text, key) { return new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error('no answer to ' + text.slice(0, 80) + '\n' + stderr.slice(-500))), 90000); waiting.set(key, (m) => { clearTimeout(t); resolve(m); }); c.stdin.write(text + '\n'); }); },
    req(method, params) { const n = ++id; return api.raw(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }), n); },
    notify(method, params) { c.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n'); },
    async call(name, args) { const r = await api.req('tools/call', { name, arguments: args }); if (r.error) throw new Error('RPC error ' + JSON.stringify(r.error)); return r.result; },
    data(result) { return JSON.parse(result.content[0].text); },
    async close() { c.stdin.end(); await new Promise((r) => { const t = setTimeout(() => { c.kill('SIGKILL'); r(); }, 15000); c.on('close', () => { clearTimeout(t); r(); }); }); }
  };
  return api;
}

/* A minimal JSON Schema sanity check: what a client validator needs from each tool. */
function schemaOk(s, where) {
  if (!s || s.type !== 'object' || typeof s.properties !== 'object') return where + ': inputSchema must be an object schema with properties';
  for (const [k, v] of Object.entries(s.properties)) {
    const types = [].concat(v.type || []);
    if (!types.length) return where + '.' + k + ': missing type';
    if (types.some((t) => !['string', 'number', 'integer', 'boolean', 'object', 'array', 'null'].includes(t))) return where + '.' + k + ': bad type';
    if (types.includes('array') && !v.items) return where + '.' + k + ': array without items';
  }
  for (const r of s.required || []) if (!s.properties[r]) return where + ': required "' + r + '" is not a property';
  return null;
}

cases['initialize handshake, version negotiation, tools/list with valid schemas, resources and prompts'] = async ({ h }) => {
  const dir = workdir('init');
  const c = client(dir);
  try {
    const init = await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    h.assert(init.result && init.result.protocolVersion === '2025-06-18', 'echoes a supported version');
    h.assert(init.result.serverInfo.name === 'justedit' && init.result.capabilities.tools, 'server info and capabilities');
    c.notify('notifications/initialized', {});
    const old = await c.req('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    h.assert.equal(old.result.protocolVersion, '2024-11-05', 'older version accepted');
    const fut = await c.req('initialize', { protocolVersion: '2099-01-01', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    h.assert.equal(fut.result.protocolVersion, '2025-06-18', 'unknown version → our latest');
    const tl = await c.req('tools/list', {});
    const names = tl.result.tools.map((t) => t.name);
    ['design_new', 'design_read', 'design_apply', 'design_check', 'design_render', 'design_find', 'catalog_search', 'design_make', 'design_validate', 'design_link_status', 'notes_read', 'notes_resolve']
      .forEach((n) => h.assert(names.includes(n), 'tool ' + n));
    tl.result.tools.forEach((t) => { const bad = schemaOk(t.inputSchema, t.name); h.assert(!bad, bad); h.assert(t.description && t.description.length > 40, t.name + ' has a real description'); });
    const rl = await c.req('resources/list', {});
    const uris = rl.result.resources.map((r) => r.uri);
    h.assert(uris.includes('justedit://docs/format') && uris.includes('justedit://schema/design-1.json') && uris.some((u) => /examples\/hello-world/.test(u)), 'resources: ' + uris.join(', '));
    const rr = await c.req('resources/read', { uri: 'justedit://schema/design-1.json' });
    const legacy = await c.req('resources/read', { uri: 'localeditor://schema/design-1.json' });
    h.assert.equal(legacy.result.contents[0].text, rr.result.contents[0].text, 'existing resource URLs still resolve');
    h.assert(JSON.parse(rr.result.contents[0].text).$schema, 'schema readable');
    const missing = await c.req('resources/read', { uri: 'justedit://nope' });
    h.assert(missing.error && missing.error.code === -32002, 'unknown resource is an error');
    const pl = await c.req('prompts/list', {});
    h.assert(pl.result.prompts.length >= 2, 'prompts');
    const pg = await c.req('prompts/get', { name: 'design_from_brief', arguments: { brief: 'A bake sale poster' } });
    h.assert(/bake sale/.test(pg.result.messages[0].content.text), 'prompt text');
    h.assert.equal((await c.req('ping', {})).result && 'ok', 'ok', 'ping');
  } finally { await c.close(); }
};

cases['malformed JSON-RPC is answered with proper error objects'] = async ({ h }) => {
  const dir = workdir('bad');
  const c = client(dir);
  try {
    const pe = await c.raw('{ not json', null);
    h.assert(pe.error && pe.error.code === -32700 && pe.id === null, 'parse error');
    const ir = await c.raw(JSON.stringify({ jsonrpc: '1.0', id: 7, method: 'tools/list' }), 7);
    h.assert(ir.error && ir.error.code === -32600, 'invalid request');
    const mn = await c.req('nope/nothing', {});
    h.assert(mn.error && mn.error.code === -32601, 'method not found');
    const ip = await c.req('tools/call', { name: 'no_such_tool', arguments: {} });
    h.assert(ip.error && ip.error.code === -32602, 'unknown tool → invalid params');
    const bp = await c.raw(JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/list', params: [1, 2] }), 9);
    h.assert(bp.error && bp.error.code === -32602, 'array params refused');
    const badArgs = await c.call('design_read', { path: 'x.jedesign.json', colour: 'red' });
    h.assert(badArgs.isError && /Unknown argument/.test(badArgs.content[0].text), 'tool argument errors are tool results with isError');
    const batch = await c.raw(JSON.stringify([{ jsonrpc: '2.0', id: 'a', method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }]), 'batch');
    h.assert(Array.isArray(batch) && batch.length === 1 && batch[0].id === 'a', 'batch: one answer for the one request');
    const still = await c.req('ping', {});
    h.assert(still.result, 'server still alive after bad input');
  } finally { await c.close(); }
};

cases['every tool end to end over stdio; render returns an image block; notes round trip'] = async ({ h }) => {
  const dir = workdir('tools');
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    c.notify('notifications/initialized', {});
    let r = await c.call('design_new', { path: 'poster.jedesign.json', preset: 'instagram-portrait', name: 'Poster' });
    h.assert(!r.isError && c.data(r).file === 'poster.jedesign.json', 'design_new: ' + r.content[0].text);
    r = await c.call('catalog_search', { kind: 'fonts', query: 'display' });
    h.assert(!r.isError && c.data(r).items.length > 0, 'catalog fonts');
    r = await c.call('catalog_search', { kind: 'icons', query: 'heart', limit: 5 });
    h.assert(c.data(r).items.length > 0 && c.data(r).items.length <= 5, 'catalog icons with a limit');
    r = await c.call('design_apply', { path: 'poster.jedesign.json', ops: [
      { op: 'page.background', background: '#14213D' },
      { op: 'add', layer: { id: 'title', type: 'text', text: 'Bake sale', font: 'Anton', size: 160, color: '#FFFFFF', x: 'center', y: 100, w: '86%', h: 240, fit: 'shrink', align: 'center' } },
      { op: 'add', layer: { id: 'badge', type: 'shape', shape: 'ellipse', fill: '#E0B354', x: 800, y: 1100, w: 200, h: 200 } }
    ], render: true });
    h.assert(!r.isError, 'design_apply: ' + r.content[0].text.slice(0, 300));
    const d = c.data(r);
    h.assert(d.applied === 3 && d.rev, 'applied with a rev');
    const img = r.content.find((x) => x.type === 'image');
    h.assert(img && img.mimeType === 'image/png' && Buffer.from(img.data, 'base64').length > 1000, 'render:true returns an image block');
    r = await c.call('design_read', { path: 'poster.jedesign.json' });
    h.assert.equal(c.data(r).outline.pages[0].layers.map((l) => l.id).join(','), 'title,badge', 'design_read outline');
    const rev = c.data(r).rev;
    r = await c.call('design_read', { path: 'poster.jedesign.json', mode: 'full' });
    h.assert(JSON.parse(c.data(r).text).format === 'justedit-design', 'design_read full');
    /* "file", as the HTTP API and the command line say it, works for "path"; a missing one says both names. */
    r = await c.call('design_read', { file: 'poster.jedesign.json' });
    h.assert(!r.isError && c.data(r).rev === rev, '"file" is accepted for "path": ' + r.content[0].text.slice(0, 200));
    r = await c.call('design_read', {});
    h.assert(r.isError && /"path".*"file"/.test(JSON.parse(r.content[0].text).message), 'the error names both: ' + r.content[0].text);
    /* A batch with several mistakes answers with every one of them, each at its operation; nothing is written. */
    r = await c.call('design_apply', { path: 'poster.jedesign.json', ops: [
      { op: 'update', id: 'titel', set: { size: 100 } },
      { op: 'update', id: 'title', set: { colour: '#FFFFFF', size: 'big' } },
      { op: 'add', layer: { id: 'neg', type: 'shape', shape: 'rectangle', fill: '#000000', x: 0, y: 0, w: -5, h: 10 } }
    ] });
    const bad = JSON.parse(r.content[0].text);
    const paths = (bad.errors || []).map((e) => e.path).join(' ');
    h.assert(r.isError && /Did you mean "title"/.test(bad.errors[0].message), 'a typo in an id names the layer meant: ' + r.content[0].text.slice(0, 400));
    h.assert(/\/ops\/1\/set\/size/.test(paths) && /\/ops\/1\/set\/colour/.test(paths) && /\/ops\/2\/layer\/w/.test(paths), 'every mistake, with its path: ' + paths + ' ' + r.content[0].text.slice(0, 900));
    h.assert(bad.errors.some((e) => /Did you mean "color"/.test(e.message)), 'colour → color');
    h.assert(!(bad.results || []).some((x) => x.ok), 'no operation reads as applied when nothing was written: ' + JSON.stringify(bad.results));
    r = await c.call('design_read', { path: 'poster.jedesign.json' });
    h.assert.equal(c.data(r).rev, rev, 'nothing was written');
    r = await c.call('design_find', { path: 'poster.jedesign.json', query: 'bake' });
    h.assert.equal(c.data(r).matches[0].id, 'title', 'design_find');
    r = await c.call('design_check', { path: 'poster.jedesign.json' });
    h.assert(!r.isError && c.data(r).problems.length === 0, 'design_check clean: ' + r.content[0].text.slice(0, 300));
    r = await c.call('design_render', { path: 'poster.jedesign.json', max_edge: 512, save_to: 'out/poster.png' });
    const block = r.content.find((x) => x.type === 'image');
    h.assert(block && block.mimeType === 'image/png', 'design_render returns an image block');
    const buf = Buffer.from(block.data, 'base64');
    h.assert.equal(h.imageInfo(buf).h, 512, 'downscaled to max_edge');
    h.assert.equal(h.imageInfo(fs.readFileSync(path.join(dir, 'root', 'out', 'poster.png'))).h, 1350, 'save_to writes full size');
    /* A film is written to disk; the answer has its facts and a still picture. */
    const film = await c.call('design_render', { path: 'poster.jedesign.json', max_edge: 256, save_to: 'out/poster.gif', size: 'small', animate: 'rise' });
    const ff = c.data(film).saved[0], gif = fs.readFileSync(path.join(dir, 'root', 'out', 'poster.gif'));
    h.assert(ff.length >= 2 && ff.frames > 1 && ff.bytes === gif.length && ff.height === gif.readUInt16LE(8) && film.content.every((x) => x.type !== 'image' || x.mimeType === 'image/png') && JSON.stringify(film).length < 200000, JSON.stringify(ff));
    const set = c.data(await c.call('design_render', { path: 'poster.jedesign.json', max_edge: 256, save_to: 'out/set.jpg', sizes: ['ig-post', '1200x628'], max_bytes: '60 KB' })).saved;
    h.assert(set.length === 2 && set[0].file === 'out/set-1080x1080.jpg' && set.every((x) => x.bytes <= 60000), JSON.stringify(set));
    const sv = c.data(r);
    h.assert(sv.saved.length === 1 && sv.saved[0].file === 'out/poster.png' && sv.saved[0].height === 1350 && sv.saved[0].pages === 1 && sv.preview.height === 512 && sv.height === undefined, 'the saved file and the preview report their own sizes: ' + JSON.stringify(sv));
    r = await c.call('design_apply', { path: 'poster.jedesign.json', ops: [{ op: 'update', id: 'title', set: { x: 0 } }], if_rev: 'stale0000000000' });
    h.assert(r.isError && c.data(r).code === 'conflict', 'if_rev conflict');
    r = await c.call('design_apply', { path: 'poster.jedesign.json', ops: [{ op: 'update', id: 'title', set: { color: '#FEFEFE' } }], if_rev: rev });
    h.assert(!r.isError, 'if_rev current works');
    r = await c.call('design_apply', { path: 'poster.jedesign.json', ops: [{ op: 'remove', id: 'ghost' }] });
    h.assert(r.isError && c.data(r).errors[0].path === '/ops/0/id', 'operation errors name the op');
    r = await c.call('design_validate', { text: JSON.stringify({ format: 'justedit-design', version: 1, pages: [{ layers: [{ id: 'x', type: 'text', text: '<script>' }] }] }) });
    h.assert(!c.data(r).ok && c.data(r).errors[0].path === '/pages/0/layers/0/text', 'design_validate text');
    r = await c.call('design_validate', { path: 'poster.jedesign.json' });
    h.assert(c.data(r).ok, 'design_validate file');
    r = await c.call('catalog_search', { kind: 'makers' });
    r = await c.call('catalog_search', { kind: 'makers', query: c.data(r).items[0].id });
    const maker = c.data(r).items[0];
    const values = {};
    maker.inputs.forEach((i) => { if (i.type === 'text' || i.type === 'longtext') values[i.key] = 'Hi'; });
    r = await c.call('design_make', { maker: maker.id, path: 'made.jedesign.json', values });
    h.assert(!r.isError && fs.existsSync(path.join(dir, 'root', 'made.jedesign.json')), 'design_make: ' + r.content[0].text.slice(0, 300));
    /* A note the person pinned (written into the file as the bridge does), read and resolved by the agent. */
    const f = path.join(dir, 'root', 'poster.jedesign.json');
    const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
    doc.notes = [{ id: 'note-1', text: 'Make the badge bigger', layer: 'badge', status: 'open', by: 'person' }];
    fs.writeFileSync(f, JSON.stringify(doc, null, 2));
    r = await c.call('notes_read', { path: 'poster.jedesign.json' });
    h.assert(c.data(r).notes.length === 1 && c.data(r).notes[0].layer === 'badge', 'notes_read');
    r = await c.call('notes_resolve', { path: 'poster.jedesign.json', id: 'note-1', reply: 'Done, 260 px now' });
    h.assert(!r.isError, 'notes_resolve: ' + r.content[0].text);
    r = await c.call('notes_read', { path: 'poster.jedesign.json', status: 'all' });
    h.assert(c.data(r).notes[0].status === 'done' && c.data(r).notes[0].reply.untrusted === true && /260/.test(c.data(r).notes[0].reply.text), 'note done with reply (marked untrusted)');
    r = await c.call('design_link_status', { path: 'poster.jedesign.json' });
    h.assert(!r.isError && c.data(r).linked === false, 'link status without a link');
  } finally { await c.close(); }
  h.assert.equal(fs.readdirSync(path.join(dir, 'tmp')).filter((x) => x.startsWith('localeditor-engine-')).length, 0, 'engine profile removed when the client closes stdin');
};

cases['the sandbox root is enforced: traversal, absolute paths and symlink escapes are refused'] = async ({ h }) => {
  const dir = workdir('sandbox');
  fs.writeFileSync(path.join(dir, 'outside.jedesign.json'), JSON.stringify({ format: 'justedit-design', version: 1, pages: [{ layers: [] }] }));
  fs.symlinkSync(dir, path.join(dir, 'root', 'escape'), 'junction');   /* a junction on Windows needs no admin rights; the type is ignored elsewhere */
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    for (const p of ['../outside.jedesign.json', path.join(dir, 'outside.jedesign.json'), 'escape/outside.jedesign.json', 'escape/new.jedesign.json']) {
      const r = await c.call(p.endsWith('new.jedesign.json') ? 'design_new' : 'design_read', { path: p });
      h.assert(r.isError && c.data(r).code === 'sandbox', p + ' refused: ' + r.content[0].text.slice(0, 200));
    }
    h.assert(!fs.existsSync(path.join(dir, 'new.jedesign.json')), 'nothing written outside the root');
    await c.call('design_new', { path: 'x.jedesign.json' });
    const r = await c.call('design_render', { path: 'x.jedesign.json', save_to: '../x.png' });
    h.assert(r.isError && c.data(r).code === 'sandbox' && !fs.existsSync(path.join(dir, 'x.png')), 'outputs outside the root refused too');
  } finally { await c.close(); }
};

cases['stock photos: catalog_search kind photos, "stock:<id>" in design_apply, layout problems in design_check'] = async ({ h }) => {
  const dir = workdir('photos');
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    let r = await c.call('catalog_search', { kind: 'photos', query: 'coffee', limit: 3 });
    const items = c.data(r).items;
    h.assert(!r.isError && items.length === 3 && items.every((i) => /^stock:/.test(i.ref) && !i.file), 'photos listed without local paths: ' + r.content[0].text.slice(0, 300));
    await c.call('design_new', { path: 'p.jedesign.json', width: 400, height: 400 });
    r = await c.call('design_apply', { path: 'p.jedesign.json', ops: [
      { op: 'add', layer: { id: 'ph', type: 'image', src: items[0].ref, fit: 'cover', x: 0, y: 0, w: 400, h: 400 } },
      { op: 'add', layer: { id: 'over', type: 'text', text: 'One', font: 'Inter', size: 40, color: '#ffffff', x: 20, y: 20, w: 200, h: 50 } },
      { op: 'add', layer: { id: 'under', type: 'text', text: 'Two', font: 'Inter', size: 40, color: '#ffffff', x: 30, y: 30, w: 200, h: 50 } }
    ] });
    h.assert(!r.isError, 'design_apply with a stock photo: ' + r.content[0].text.slice(0, 300));
    const d = JSON.parse(fs.readFileSync(path.join(dir, 'root', 'p.jedesign.json'), 'utf8'));
    h.assert(d.pages[0].layers[0].src === 'assets/stock/' + items[0].ref.slice(6) + '.webp' && fs.existsSync(path.join(dir, 'root', 'assets', 'stock', items[0].ref.slice(6) + '.webp')), 'copied next to the design, kept as a relative path');
    r = await c.call('design_check', { path: 'p.jedesign.json' });
    const probs = c.data(r).problems;
    h.assert(probs.some((p) => p.kind === 'text-overlap' && p.layer === 'under' && p.fix) && !probs.some((p) => p.kind === 'missing-image'), 'design_check: ' + JSON.stringify(probs));
  } finally { await c.close(); }
};

cases['design_new takes size like the command line; design_apply takes a label; design_render at full size and a PDF of every page'] = async ({ h }) => {
  const dir = workdir('args');
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    c.notify('notifications/initialized', {});
    let r = await c.call('design_new', { path: 'a.ledesign.json', size: '1200x628' });
    h.assert(!r.isError, 'size WxH: ' + r.content[0].text);
    r = await c.call('design_read', { path: 'a.ledesign.json' });
    let pg = c.data(r).outline.pages[0];
    h.assert(pg.width === 1200 && pg.height === 628, 'the page is 1200×628: ' + JSON.stringify(pg).slice(0, 200));
    r = await c.call('design_new', { path: 'b.ledesign.json', size: 'instagram-portrait' });
    h.assert(!r.isError, 'size as a preset name: ' + r.content[0].text);
    r = await c.call('design_read', { path: 'b.ledesign.json' });
    pg = c.data(r).outline.pages[0];
    h.assert(pg.width === 1080 && pg.height === 1350, 'the preset size: ' + pg.width + '×' + pg.height);
    const tools = (await c.req('tools/list', {})).result.tools;
    const props = (n) => Object.keys(tools.find((t) => t.name === n).inputSchema.properties);
    h.assert(props('design_new').includes('size') && props('design_apply').includes('label') && props('design_render').includes('scale'), 'the schemas list size, label and scale');
    r = await c.call('design_apply', { path: 'a.ledesign.json', label: 'Hero block', ops: [
      { op: 'page.add', page: { id: 'two', width: 1200, height: 628, background: '#ffffff' } },
      { op: 'add', page: 0, layer: { id: 'go', type: 'text', text: 'Go', size: 60, color: '#111111', x: 40, y: 40, w: 300, link: { url: '#page-two' } } }
    ] });
    h.assert(!r.isError && c.data(r).applied === 2, 'design_apply with a label: ' + r.content[0].text.slice(0, 300));
    /* full size: scale 1 returns the page's own pixels (max_edge would downscale to 1024) */
    r = await c.call('design_render', { path: 'a.ledesign.json', scale: 1 });
    let d = c.data(r);
    h.assert(!r.isError && d.width === 1200 && d.height === 628, 'scale 1 is full size: ' + JSON.stringify(d));
    r = await c.call('design_render', { path: 'a.ledesign.json', max_edge: 2400, scale: 2 });
    d = c.data(r);
    h.assert(d.width === 2400, 'scale 2 within max_edge 2400: ' + d.width);
    r = await c.call('design_render', { path: 'a.ledesign.json' });
    h.assert.equal(c.data(r).width, 1024, 'the default is still downscaled to 1024');
    r = await c.call('design_render', { path: 'a.ledesign.json', save_to: 'a.pdf' });
    h.assert(!r.isError && c.data(r).saved.length === 1, 'saved one PDF: ' + r.content[0].text);
    const sv = c.data(r);
    h.assert(sv.saved[0].file === 'a.pdf' && sv.saved[0].pages === 2 && sv.saved[0].width === 1200 && sv.saved[0].height === 628 && sv.preview.width === 1024, 'the PDF reports its pages and size: ' + JSON.stringify(sv));
    h.assert(sv.saved[0].paper === '318 x 166 mm' && sv.saved[0].text === 'selectable', 'and its paper and text: ' + JSON.stringify(sv.saved[0]));
    const PL = require(path.join(ROOT, 'assets', 'vendor', 'pdf-lib.min.js'));
    const doc = await PL.PDFDocument.load(fs.readFileSync(path.join(dir, 'root', 'a.pdf')));
    h.assert.equal(doc.getPageCount(), 2, 'the PDF has both pages');
    const annots = doc.getPages()[0].node.Annots();
    h.assert(annots && annots.size() === 1, 'and the page link is clickable');
  } finally { await c.close(); }
};

cases['pdf_tools, design_bulk and page.sizes over stdio, inside the sandbox'] = async ({ h }) => {
  const dir = workdir('pdftools'), R = path.join(dir, 'root');
  ['invoice.pdf', 'offer-letter.pdf'].forEach((f) => fs.copyFileSync(path.join(ROOT, 'assets', 'samples', 'pdf', f), path.join(R, f)));
  fs.writeFileSync(path.join(dir, 'outside.pdf'), '%PDF-1.4\n');
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    const names = (await c.req('tools/list', {})).result.tools.map((t) => t.name);
    h.assert(names.includes('pdf_tools') && names.includes('design_bulk'), names.join());
    let res = await c.call('pdf_tools', { action: 'merge', inputs: ['invoice.pdf', 'offer-letter.pdf'], out: 'all.pdf' });
    let d = c.data(res);
    h.assert(!res.isError && d.files[0].file === 'all.pdf' && d.files[0].pages === 2, JSON.stringify(d));
    res = await c.call('pdf_tools', { action: 'compress', inputs: ['all.pdf'], preset: 'email', out: 'small.pdf' });
    h.assert(!res.isError, JSON.stringify(c.data(res)));
    res = await c.call('pdf_tools', { action: 'protect', inputs: ['all.pdf'], password: 'pw-123', out: 'locked.pdf' });
    h.assert(!res.isError && !/pw-123/.test(JSON.stringify(res)), 'protect, and the password is not echoed');
    res = await c.call('pdf_tools', { action: 'merge', inputs: ['../outside.pdf', 'all.pdf'], out: 'x.pdf' });
    h.assert(res.isError && c.data(res).code === 'sandbox', JSON.stringify(c.data(res)));
    res = await c.call('pdf_tools', { action: 'merge', inputs: ['all.pdf', 'invoice.pdf'], out: '../x.pdf' });
    h.assert(res.isError && c.data(res).code === 'sandbox', 'output outside the root: ' + JSON.stringify(c.data(res)));
    res = await c.call('design_new', { path: 'cert.jedesign.json', from_example: 'certificate' });
    h.assert(!res.isError, JSON.stringify(c.data(res)));
    res = await c.call('design_bulk', { path: 'cert.jedesign.json', rows: [{ name: 'Ana' }, { name: 'Ben' }, { name: 'Chen' }], output: 'png', out: 'certs.zip', name: '{{name}}' });
    d = c.data(res);
    h.assert(!res.isError && d.count === 3 && d.file.file === 'certs.zip', JSON.stringify(d));
    res = await c.call('design_apply', { path: 'cert.jedesign.json', ops: [{ op: 'page.sizes', sizes: ['1080x1080'] }] });
    d = c.data(res);
    h.assert(!res.isError && d.results[0].pages[0].ids.recipient === 'recipient-2', JSON.stringify(d.results));
    res = await c.call('design_render', { path: 'cert.jedesign.json', page: 1, max_edge: 256 });
    h.assert(!res.isError && res.content[1].type === 'image', 'renders the new page');
  } finally { await c.close(); }
};

cases['photos_batch and catalog_search shapegen over stdio'] = async ({ h }) => {
  const dir = workdir('batch'), R = path.join(dir, 'root');
  fs.mkdirSync(path.join(R, 'shots'));
  ['travel-01.jpg', 'travel-02.jpg'].forEach((f) => fs.copyFileSync(path.join(ROOT, 'assets', 'photos', 'collage', f), path.join(R, 'shots', f)));
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    let res = await c.call('photos_batch', { inputs: ['shots/travel-01.jpg', 'shots/travel-02.jpg'], recipe: 'golden-hour', fx: [{ type: 'exposure', p: { ev: 0.2 } }], max_edge: 300, format: 'jpg', out: 'edited' });
    let d = c.data(res);
    h.assert(!res.isError && d.count === 2 && d.files[0].file === 'edited/travel-01.jpg', JSON.stringify(d));
    res = await c.call('photos_batch', { inputs: ['shots/travel-01.jpg'], recipe: 'golden-hour', out: '../out' });
    h.assert(res.isError && c.data(res).code === 'sandbox', JSON.stringify(c.data(res)));
    res = await c.call('catalog_search', { kind: 'shapegen', query: 'bauhaus' });
    d = c.data(res);
    h.assert(!res.isError && d.mixes && d.mixes[0].id === 'mix-bauhaus-burst', JSON.stringify(d).slice(0, 300));
    /* photos_cutout: the background removed on this computer (skips the run when the model file is not on disk) */
    const tools = (await c.req('tools/list', {})).result.tools.map((t) => t.name);
    h.assert(tools.indexOf('photos_cutout') >= 0, tools.join(' '));
    if (!fs.existsSync(path.join(ROOT, 'assets', 'models', 'u2netp.onnx'))) { console.log('skip: u2netp.onnx not on disk (photos_cutout run)'); return; }
    res = await c.call('photos_cutout', { inputs: ['shots/travel-01.jpg'], out: 'cut', max_edge: 400 });
    d = c.data(res);
    h.assert(!res.isError && d.files[0].file === 'cut/travel-01.png' && d.files[0].cutout && d.files[0].cutout.model === 'u2netp' && d.files[0].cutout.verdict, JSON.stringify(d).slice(0, 400));
    res = await c.call('photos_cutout', { inputs: ['shots/travel-01.jpg'], out: 'cut', model: 'nope', overwrite: true });
    h.assert(res.isError && /u2netp/.test(c.data(res).message), JSON.stringify(c.data(res)).slice(0, 300));
  } finally { await c.close(); }
};

/* A maker never hands over its example details as if they were the person's. */
cases['design_make refuses missing details, drafts name every placeholder, design_check finds example words'] = async ({ h }) => {
  const dir = workdir('make-missing');
  const c = client(dir);
  const file = (n) => path.join(dir, 'root', n);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    let r = await c.call('design_make', { maker: 'menu', path: 'menu.jedesign.json', values: { title: 'Lunch', titel: 'x' } });
    let e = JSON.parse(r.content[0].text);
    h.assert(r.isError && !fs.existsSync(file('menu.jedesign.json')), 'refused, nothing written: ' + r.content[0].text.slice(0, 300));
    const biz = e.errors.find((x) => x.path === '/values/business');
    h.assert(biz && /is needed\. Example: "/.test(biz.message) && biz.label && biz.required, 'the missing field, its label and an example: ' + JSON.stringify(e.errors));
    h.assert(e.errors.some((x) => x.path === '/values/titel' && /Did you mean “title”/.test(x.message)), 'and the unknown field in the same answer');
    r = await c.call('design_make', { maker: 'review', path: 'r.jedesign.json', values: {} });
    e = JSON.parse(r.content[0].text);
    h.assert.equal(e.errors.map((x) => x.path).sort().join(' '), '/values/name /values/review', 'every required field at once');
    r = await c.call('design_make', { maker: 'review', path: 'r.jedesign.json', values: {}, placeholders: true });
    h.assert(!r.isError && fs.existsSync(file('r.jedesign.json')), 'a draft is written: ' + r.content[0].text.slice(0, 300));
    h.assert.equal(c.data(r).placeholders.map((x) => x.key).sort().join(' '), 'name review', 'the draft lists its example words');
    r = await c.call('design_make', { maker: 'menu', path: 'menu.jedesign.json', values: { business: 'Asha Sweets' } });
    h.assert(!r.isError && c.data(r).unfilled.includes('items') && /Asha Sweets/.test(c.data(r).outline), 'made, with what was left empty: ' + r.content[0].text.slice(0, 400));
    r = await c.call('design_check', { path: 'menu.jedesign.json' });
    const p = c.data(r).problems.find((x) => x.kind === 'placeholder-text');
    h.assert(p && p.severity === 'error' && p.message === 'This is example text: "Your first dish". Fill in "items".', 'check says it is example text: ' + JSON.stringify(c.data(r).problems));
    r = await c.call('design_apply', { path: 'menu.jedesign.json', ops: [{ op: 'make', maker: 'review', values: { name: 'Ana' } }] });
    e = JSON.parse(r.content[0].text);
    h.assert(r.isError && e.errors[0].path === '/ops/0/values/review' && /is needed/.test(e.errors[0].message), 'the same refusal inside design_apply: ' + JSON.stringify(e.errors));
    r = await c.call('design_make', { maker: 'review', path: 'ok.jedesign.json', values: { review: 'Lovely cakes', name: 'Ana' } });
    h.assert(!r.isError && !c.data(r).placeholders && !c.data(r).problems.length, 'real details: no placeholders: ' + r.content[0].text.slice(0, 300));
  } finally { await c.close(); }
};

/* A certificate that says "For {{course}}" used to lose the line without a word. */
cases['design_bulk: words around a field survive, a field without a column stops with a map, allow_blank and dry_run say what is empty'] = async ({ h }) => {
  const dir = workdir('bulk-map');
  const c = client(dir);
  const file = (n) => path.join(dir, 'root', n);
  const rows = [{ name: 'Ana', course: 'Maths' }, { name: 'Ben', course: 'Art' }];
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    let r = await c.call('design_make', { maker: 'certificate', path: 'cert.jedesign.json', values: { name: '{{name}}', reason: 'For {{course}}' } });
    h.assert(!r.isError, r.content[0].text.slice(0, 300));
    r = await c.call('design_bulk', { path: 'cert.jedesign.json', rows, dry_run: true });
    h.assert(!r.isError && c.data(r).first.reason === 'For Maths' && c.data(r).mapping.course === 'course', 'the dry run shows the first design: ' + r.content[0].text.slice(0, 500));
    r = await c.call('design_bulk', { path: 'cert.jedesign.json', rows, output: 'pdf', out: 'certs.pdf' });
    h.assert(!r.isError && c.data(r).count === 2, r.content[0].text.slice(0, 300));
    /* the design's own field is "reason", the list calls it "course" */
    r = await c.call('design_new', { path: 'c2.jedesign.json', size: '800x600' });
    r = await c.call('design_apply', { path: 'c2.jedesign.json', ops: [{ op: 'add', layer: { id: 'who', type: 'text', text: '{{name}}', x: 50, y: 50, w: 700, h: 90 } }, { op: 'add', layer: { id: 'why', type: 'text', text: 'For {{reason}}', x: 50, y: 250, w: 700, h: 90 } }] });
    h.assert(!r.isError, r.content[0].text.slice(0, 300));
    r = await c.call('design_bulk', { path: 'c2.jedesign.json', rows, output: 'pdf', out: 'no.pdf' });
    const e = JSON.parse(r.content[0].text);
    h.assert(r.isError && !fs.existsSync(file('no.pdf')), 'stopped, nothing written');
    h.assert(/Nothing fills "reason" \(For \{\{reason\}\}\)\. Columns not used: course\./.test(e.message) && e.errors[0].fix.map.reason === 'course', 'what is missing and the map that mends it: ' + r.content[0].text);
    r = await c.call('design_bulk', { path: 'c2.jedesign.json', rows, output: 'pdf', out: 'mapped.pdf', map: e.errors[0].fix.map });
    h.assert(!r.isError && c.data(r).first.why === 'For Maths' && fs.existsSync(file('mapped.pdf')), 'the map works: ' + r.content[0].text.slice(0, 300));
    r = await c.call('design_bulk', { path: 'c2.jedesign.json', rows, output: 'pdf', out: 'blank.pdf', allow_blank: true });
    h.assert(!r.isError && c.data(r).blank.join() === 'reason' && c.data(r).unused.join() === 'course' && fs.existsSync(file('blank.pdf')), 'allow_blank writes and still says so: ' + r.content[0].text.slice(0, 400));
    r = await c.call('design_bulk', { path: 'c2.jedesign.json', rows, dry_run: true, map: { reason: 'cours' } });
    h.assert(r.isError && /There is no column "cours"\. Columns: name, course\./.test(JSON.parse(r.content[0].text).message), 'a wrong column name: ' + r.content[0].text.slice(0, 300));
  } finally { await c.close(); }
};

/* Default answers have a size limit: raise one only with a reason. Characters of the text a model reads. */
const LIMITS = { doctor: 3000, models_list: 4000, sessions: 3000, 'catalog_search makers': 9000, 'catalog_search templates': 6000 };
const DEFAULT_LIMIT = 9000;
cases['default answers stay short; detail and an exact id give the rest'] = async ({ h }) => {
  const dir = workdir('short');
  const c = client(dir);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    const kinds = (await c.req('tools/list', {})).result.tools.find((t) => t.name === 'catalog_search').inputSchema.properties.kind.enum;
    const calls = [['doctor', {}], ['models_list', {}], ['sessions', {}]].concat(kinds.map((kind) => ['catalog_search', { kind }]));
    for (const [name, args] of calls) {
      const r = await c.call(name, args), key = name + (args.kind ? ' ' + args.kind : ''), n = r.content[0].text.length;
      h.assert(!r.isError && n < (LIMITS[key] || DEFAULT_LIMIT), key + ' is ' + n + ' characters: ' + r.content[0].text.slice(0, 200));
      h.assert(JSON.stringify(r.structuredContent).length === n, key + ': the structured answer is the same');
    }
    let r = c.data(await c.call('doctor', {}));
    h.assert(typeof r.summary === 'string' && Array.isArray(r.warnings) && r.models.total > 0 && Array.isArray(r.models.readyFor) && /detail/.test(r.hint), 'doctor: ' + JSON.stringify(r));
    h.assert((await c.call('doctor', { detail: true })).structuredContent.models.length === r.models.total, 'doctor in full');
    r = c.data(await c.call('models_list', { tool: 'bgremove' }));
    h.assert(r.models.every((m) => m.id && m.mb > 0 && m.licence) && r.models.some((m) => m.id === 'u2netp'), 'one tool lists its files');
    r = c.data(await c.call('catalog_search', { kind: 'makers' }));
    h.assert(r.items.length === r.total && r.items.length >= 39 && r.items.every((m) => m.summary && Array.isArray(m.required)), 'every maker: ' + r.items.length + ' of ' + r.total);
    r = c.data(await c.call('catalog_search', { kind: 'makers', query: 'menu' }));
    h.assert(r.items[0].id === 'menu' && r.items[0].inputs.length > 5 && r.items[0].sample, 'an exact id gives the form');
    r = c.data(await c.call('catalog_search', { kind: 'makers', query: 'card' }));
    h.assert(r.items.length > 1 && /card/i.test(r.items[0].name) && !r.items[0].inputs, 'the best match first: ' + r.items.map((m) => m.id));
  } finally { await c.close(); }
};

cases['templates: found by words, made with the person\'s words and photo, sample details listed and found by check'] = async ({ h }) => {
  const top = workdir('templates'), dir = path.join(top, 'root');
  const c = client(top);
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    let r = c.data(await c.call('catalog_search', { kind: 'templates', query: 'diwali' }));
    h.assert(r.items.length >= 2 && r.items.every((t) => t.id && t.texts.some((x) => x.id && x.text && x.room) && t.photos.length), 'diwali: ' + JSON.stringify(r).slice(0, 400));
    let raw = await c.call('catalog_search', { kind: 'templates', query: 'sale' });
    r = c.data(raw);
    h.assert(r.items.length === 20 && r.total > 20 && r.next === 20 && raw.content[0].text.length < 6000, '20 hits in ' + raw.content[0].text.length + ' characters, then the next page');
    const second = c.data(await c.call('catalog_search', { kind: 'templates', query: 'sale', offset: 20 }));
    h.assert(second.items.length && !second.items.some((t) => r.items.some((x) => x.id === t.id)), 'the second page is other templates');
    r = c.data(await c.call('catalog_search', { kind: 'templates', query: 'sale', size: 'story' }));
    h.assert(r.items.length && r.items.every((t) => t.size === 'story'), 'by size');
    /* mistakes: every one at once, with the ids that exist, and no file */
    raw = await c.call('design_new', { path: 'party.jedesign.json', template: 'party-diwali', texts: { nope: 'x' }, photos: { photo: 'stock:no-such-photo-1' } });
    r = c.data(raw);
    h.assert(raw.isError && r.errors.length === 2 && /line-1/.test(r.errors[0].message) && !fs.existsSync(path.join(dir, 'party.jedesign.json')), 'mistakes: ' + JSON.stringify(r.errors));
    /* a photo of the person's, from another folder than the design's */
    fs.mkdirSync(path.join(dir, 'pics')); fs.mkdirSync(path.join(dir, 'out'));
    const jpg = fs.readdirSync(path.join(ROOT, 'assets', 'photos', 'collage')).find((f) => /\.jpg$/.test(f));
    fs.copyFileSync(path.join(ROOT, 'assets', 'photos', 'collage', jpg), path.join(dir, 'pics', 'our house.jpg'));
    raw = await c.call('design_new', { path: 'out/party.jedesign.json', template: 'party-diwali', texts: { title: 'Lights', 'line-1': 'SATURDAY 6 NOVEMBER · 7PM', foot: '' }, photos: { photo: 'pics/our house.jpg' } });
    r = c.data(raw);
    h.assert(!raw.isError && r.filled.join() === 'title,line-1,foot,photo' && r.notFilled.some((t) => t.id === 'line-2' && t.detail) && !r.photosLeft.length, 'made: ' + raw.content[0].text.slice(0, 600));
    const doc = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'party.jedesign.json'), 'utf8')), layers = doc.pages[0].layers;
    h.assert(layers.find((l) => l.id === 'title').text === 'Lights' && !layers.some((l) => l.id === 'foot') && layers.find((l) => l.id === 'photo').src === 'assets/our-house.jpg' && fs.existsSync(path.join(dir, 'out', 'assets', 'our-house.jpg')), 'words, photo and the layer taken away are in the file');
    r = c.data(await c.call('design_check', { path: 'out/party.jedesign.json' }));
    h.assert(r.problems.some((p) => p.kind === 'placeholder-text' && p.layer === 'line-2') && !r.problems.some((p) => p.layer === 'line-1'), 'check finds the sample address: ' + JSON.stringify(r.problems));
    /* as an operation: a new page, with a stock photo, and far too many words */
    raw = await c.call('design_apply', { path: 'out/party.jedesign.json', ops: [{ op: 'template.use', template: 'party-diwali-story', newPage: true, texts: { title: 'Lights', 'line-1': 'Word after word after word '.repeat(60) }, photos: { photo: 'stock:food' } }] });
    r = c.data(raw);
    h.assert(!raw.isError && r.results[0].op === 'template.use' && r.results[0].filled.join() === 'title.2,line-1.2,photo.2', 'template.use: ' + raw.content[0].text.slice(0, 500));
    const two = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'party.jedesign.json'), 'utf8'));
    h.assert(two.pages.length === 2 && two.pages[1].height === 1920 && /^assets\/stock\//.test(two.pages[1].layers.find((l) => l.id === 'photo.2').src), 'a second page with its photo');
    r = c.data(await c.call('design_check', { path: 'out/party.jedesign.json' }));
    h.assert(r.problems.some((p) => /^.pages.1/.test(p.path) && p.layer === 'line-1.2' && p.kind === 'overflow'), 'check reports words that do not fit: ' + JSON.stringify(r.problems));
    raw = await c.call('design_render', { path: 'out/party.jedesign.json', page: 0, scale: 0.3 });
    h.assert(!raw.isError && raw.content.some((x) => x.type === 'image'), 'it renders');
    r = c.data(await c.call('catalog_search', { kind: 'fonts', query: 'devanagari', limit: 100 }));
    h.assert(r.items.length === 17 && r.items.every((f) => f.scripts.includes('devanagari')), 'fonts by script: ' + r.items.length);
  } finally { await c.close(); }
};

cases['templates in the npm package: a file that is not here and no network answers asset-missing with the command'] = async ({ h }) => {
  const dir = workdir('tpl-missing'), site = path.join(dir, 'site');
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(site, rel)), { recursive: true }); fs.writeFileSync(path.join(site, rel), text); };
  ['assets/js/le-design.js', 'assets/js/le-files.js', 'assets/js/le-template-fill.js', 'studio/index.html'].forEach((f) => put(f, fs.readFileSync(path.join(ROOT, f))));
  const index = 'assets/data/templates/gallery/index.json';
  put('assets/data/asset-store.json', JSON.stringify({ files: { [index]: { sha256: '0'.repeat(64), bytes: 10 } } }));
  const code = 'require(' + JSON.stringify(path.join(ROOT, 'tools', 'le-cli', 'lib', 'templates.js')) + ').search("sale").then(() => console.log("{}"), (e) => console.log(JSON.stringify({ code: e.code, message: e.message })))';
  const out = require('child_process').execFileSync(process.execPath, ['-e', code], { env: Object.assign({}, process.env, { LE_SITE_ROOT: site, LE_ASSETS_DIR: path.join(dir, 'store'), LE_OFFLINE: '1' }), encoding: 'utf8' });
  const r = JSON.parse(out.trim().split('\n').pop());
  h.assert(r.code === 'asset-missing' && r.message.includes('justedit assets pull ' + index), 'the exact command: ' + out);
};

cases['pdf_tools: read the words (untrusted, a scan says so), number, photos to a PDF and back, flatten, a saved workflow'] = async ({ h }) => {
  const top = workdir('pdfagent'), dir = path.join(top, 'root'), put = (n) => path.join(dir, n);
  ['invoice.pdf', 'offer-letter.pdf', 'tenancy-agreement.pdf'].forEach((f) => fs.copyFileSync(path.join(ROOT, 'assets', 'samples', 'pdf', f), put(f)));
  const pics = fs.readdirSync(path.join(ROOT, 'assets', 'photos', 'collage')).filter((f) => /\.jpg$/.test(f)).slice(0, 2);
  pics.forEach((f, i) => fs.copyFileSync(path.join(ROOT, 'assets', 'photos', 'collage', f), put('photo' + (i + 1) + '.jpg')));
  fs.writeFileSync(put('draft.jeflow'), JSON.stringify({ format: 'justedit-flow', version: '1.0', metadata: { id: 'numbered-draft', name: 'Numbered draft' }, steps: [
    { operation: 'page-numbers', parameters: { position: 'bc', format: 'page-n-of-N' } }, { operation: 'watermark', parameters: { text: 'DRAFT', style: 'diagonal', opacity: 0.08, color: '#5E5967' } }] }));
  const c = client(top);
  const pdf = async (args) => { const r = await c.call('pdf_tools', args); return { bad: r.isError, d: c.data(r), raw: r.content[0].text }; };
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    let r = await pdf({ action: 'merge', inputs: ['invoice.pdf', 'offer-letter.pdf', 'photo1.jpg'], out: 'three.pdf' });
    h.assert(!r.bad && r.d.files[0].pages === 3, 'a picture becomes a page: ' + r.raw);
    r = await pdf({ action: 'text', inputs: ['three.pdf'] });
    const pages = r.d.report.pages;
    h.assert(pages.length === 3 && pages[0].text.untrusted === true && /INV-0042/.test(pages[0].text.text) && /Dear Sam Rivera/.test(pages[1].text.text), 'text: ' + r.raw.slice(0, 500));
    h.assert(pages[2].scanned === true && !pages[2].text && /ocr/.test(r.d.report.ocr_hint), 'a page that is a picture says so');
    r = await pdf({ action: 'text', inputs: ['invoice.pdf'], layout: 'lines' });
    h.assert(/\nNorthwind Studio\n/.test('\n' + r.d.report.pages[0].text.text), 'lines as printed');
    r = await pdf({ action: 'number', inputs: ['three.pdf'], format: 'Page n of N', out: 'numbered.pdf' });
    r = await pdf({ action: 'text', inputs: ['numbered.pdf'], pages: '2' });
    h.assert(r.d.report.pages.length === 1 && /Page 2 of 3/.test(r.d.report.pages[0].text.text), 'numbered: ' + r.raw.slice(-300));
    r = await pdf({ action: 'from-images', inputs: ['photo1.jpg', 'photo2.jpg'], paper: 'a4', out: 'photos.pdf' });
    const PL = require(path.join(ROOT, 'assets', 'vendor', 'pdf-lib.min.js'));
    const sizes = (await PL.PDFDocument.load(fs.readFileSync(put('photos.pdf')))).getPages().map((p) => p.getSize()).map((s) => [Math.round(s.width), Math.round(s.height)].sort((a, b) => a - b).join('x'));
    h.assert.equal(sizes.join(), '595x842,595x842', 'one A4 page a photo');
    r = await pdf({ action: 'to-images', inputs: ['numbered.pdf'], format: 'jpg', dpi: 150, out: 'pictures' });
    h.assert(!r.bad && r.d.files.length === 3 && r.d.files[1].file === 'pictures/numbered-page-02.jpg' && Math.abs(r.d.files[0].width - 1240) < 3 && fs.readFileSync(put('pictures/numbered-page-03.jpg'))[0] === 0xFF, 'one JPG a page: ' + r.raw);
    r = await pdf({ action: 'run', inputs: ['tenancy-agreement.pdf'], workflow: 'draft.jeflow', out: 'draft.pdf' });
    h.assert(!r.bad && r.d.report.steps.length === 2 && r.d.report.steps.every((s) => s.ok), 'workflow: ' + r.raw);
    r = await pdf({ action: 'text', inputs: ['draft.pdf'], pages: '1' });
    h.assert(/Page 1 of \d/.test(r.d.report.pages[0].text.text), 'the workflow numbered the pages');
    /* flatten: a form with one field */
    const doc = await PL.PDFDocument.create(), pg = doc.addPage([300, 200]), f = doc.getForm().createTextField('name');
    f.setText('Ana Silva'); f.addToPage(pg, { x: 20, y: 100, width: 200, height: 24 });
    fs.writeFileSync(put('form.pdf'), await doc.save());
    r = await pdf({ action: 'flatten', inputs: ['form.pdf'], out: 'flat.pdf' });
    h.assert(!r.bad && r.d.report.fields === 1, 'flatten: ' + r.raw);
    r = await pdf({ action: 'text', inputs: ['flat.pdf'] });
    h.assert(/Ana Silva/.test(r.raw), 'the answer is page text now');
    r = await pdf({ action: 'info', inputs: ['flat.pdf'] });
    h.assert(!r.d.report.files[0].fields.length, 'no field left');
    /* no message shows where on the disk something is */
    fs.writeFileSync(put('notes.txt'), 'hello');
    await c.call('design_new', { path: 'a.jedesign.json' });
    const wrong = [await c.call('pdf_tools', { action: 'text', inputs: ['notes.txt'] }), await c.call('pdf_tools', { action: 'text', inputs: ['nope.pdf'] }), await c.call('pdf_tools', { action: 'text', inputs: ['../outside.pdf'] }),
      await c.call('pdf_tools', { action: 'from-images', inputs: ['invoice.pdf'], out: 'x.pdf' }), await c.call('pdf_tools', { action: 'run', inputs: ['invoice.pdf'], workflow: 'nope.jeflow', out: 'x.pdf' }),
      await c.call('design_new', { path: 'a.jedesign.json' }), await c.call('design_read', { path: 'nope.jedesign.json' }), await c.call('design_make', { maker: 'quote', path: 'a.jedesign.json', values: { quote: 'x' } }), await c.call('file_inspect', { path: 'nope.jepack' })];
    wrong.forEach((x, i) => h.assert(x.isError && !/[A-Za-z]:[\\/]|\/tmp\/|\/home\/|\/Users\/|le-mcp-/i.test(JSON.parse(x.content[0].text).message), 'message ' + i + ': ' + x.content[0].text));
  } finally { await c.close(); }
};

/* The engine holds one design: what one batch adds, the next one can use (it kept a second copy that went stale). */
cases['a photo added in one batch is cropped, cut out, put behind text and filled in the next; pages can move in between'] = async ({ h }) => {
  const dir = workdir('one-design'), c = client(dir), photos = path.join(ROOT, 'assets', 'img', 'home');
  const model = fs.existsSync(path.join(ROOT, 'assets', 'models', 'u2netp.onnx'));
  fs.copyFileSync(path.join(photos, 'people-08.webp'), path.join(dir, 'root', 'p0.webp'));
  fs.copyFileSync(path.join(ROOT, 'assets', 'photos', 'collage', 'people-01.jpg'), path.join(dir, 'root', 'p1.jpg'));
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    await c.call('design_new', { path: 'a.jedesign.json', size: '1080x1080' });
    const apply = async (ops) => { const r = await c.call('design_apply', { path: 'a.jedesign.json', ops }); h.assert(!r.isError, JSON.stringify(ops).slice(0, 90) + ': ' + r.content[0].text.slice(0, 500)); return c.data(r); };
    await apply([{ op: 'add', layer: { id: 'title', type: 'text', text: 'Hello {{name}}', size: 160, x: 90, y: 300, w: 900 } }]);
    await apply([{ op: 'add', layer: { id: 'hero', type: 'image', src: 'p0.webp', x: 0, y: 0, w: 1080, h: 1080 }, index: 0 }]);
    await apply([{ op: 'image.crop', id: 'hero', box: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, units: 'photo' }]);
    if (model) { await apply([{ op: 'text.behind', text: 'title', photo: 'hero' }]); await apply([{ op: 'image.cutout', id: 'hero' }]); }
    await apply([{ op: 'image.fill', id: 'hero', src: 'p1.jpg' }]);
    const src = () => JSON.stringify(JSON.parse(fs.readFileSync(path.join(dir, 'root', 'a.jedesign.json'), 'utf8')).pages.map((p) => p.layers.filter((l) => l.id === 'hero').map((l) => l.src)));
    h.assert(/p1\.jpg/.test(src()), 'the new photo is in the file: ' + src().slice(0, 200));
    await apply([{ op: 'page.add', id: 'two', width: 500, height: 500 }]);
    await apply([{ op: 'page.move', page: 0, to: 1 }]);
    await apply([{ op: 'update', page: 1, id: 'title', set: { text: 'Moved {{name}}' } }]);
  } finally { await c.close(); }
};

cases['rows as objects make a menu; a wrong column, a wrong PDF field, page or file and redaction each get one clear refusal'] = async ({ h }) => {
  const dir = workdir('round2'), c = client(dir), put = (n) => path.join(dir, 'root', n);
  const PL = require(path.join(ROOT, 'assets', 'vendor', 'pdf-lib.min.js'));
  try {
    await c.req('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    const make = (items) => c.call('design_make', { maker: 'menu', path: 'm.jedesign.json', values: { business: 'Asha', items } });
    let r = await make([{ name: 'Tea', colour: 'red' }]);
    h.assert(r.isError && /"colour", which is not a column\. Columns: name, price/.test(JSON.parse(r.content[0].text).message) && !fs.existsSync(put('m.jedesign.json')), r.content[0].text.slice(0, 400));
    r = await make([{ dish: 'Tea', cost: '2.50' }, { name: 'Cake', price: 3.4 }]);
    const file = fs.readFileSync(put('m.jedesign.json'), 'utf8');
    h.assert(!r.isError && /Tea/.test(file) && /2\.50/.test(file) && /Cake/.test(file) && !/object Object/.test(file), r.content[0].text.slice(0, 400));
    r = c.data(await c.call('catalog_search', { kind: 'makers', query: 'menu' }));
    h.assert(r.items[0].id === 'menu' && r.items[0].inputs.find((i) => i.key === 'items').columns.includes('price'), 'the catalogue lists the columns: ' + JSON.stringify(r).slice(0, 300));
    const doc = await PL.PDFDocument.create(), pg = doc.addPage([300, 200]); doc.addPage([300, 200]);
    doc.getForm().createTextField('FullName').addToPage(pg, { x: 20, y: 100, width: 200, height: 24 });
    const bytes = await doc.save(); fs.writeFileSync(put('form.pdf'), bytes); fs.writeFileSync(put('broken.pdf'), bytes.slice(0, 200));
    const jpg = fs.readFileSync(path.join(ROOT, 'assets', 'photos', 'collage', 'people-01.jpg')); fs.writeFileSync(put('half.jpg'), jpg.slice(0, 900));
    const bad = async (a, say) => { const x = await c.call('pdf_tools', Object.assign({ out: 'no.pdf' }, a)); h.assert(x.isError && say.test(JSON.parse(x.content[0].text).message) && !fs.existsSync(put('no.pdf')), JSON.stringify(a) + ': ' + x.content[0].text.slice(0, 400)); };
    await bad({ action: 'fill', inputs: ['form.pdf'], values: { Name: 'Ana' } }, /There is no field "Name"\. Did you mean "FullName"\?/);
    await bad({ action: 'extract', inputs: ['form.pdf'], pages: '0' }, /There is no page 0\. The PDF has 2 pages/);
    await bad({ action: 'extract', inputs: ['form.pdf'], pages: '1-9' }, /goes past the last page/);
    await bad({ action: 'merge', inputs: ['form.pdf', 'broken.pdf'] }, /broken\.pdf is damaged/);
    await bad({ action: 'from-images', inputs: ['half.jpg'] }, /half\.jpg is damaged/);
    r = await c.call('pdf_tools', { action: 'info', inputs: ['broken.pdf'] });
    h.assert(r.isError && /broken\.pdf is damaged/.test(r.content[0].text), r.content[0].text);
    r = JSON.stringify(await c.call('pdf_tools', { action: 'redact', inputs: ['form.pdf'], out: 'no.pdf' }).catch((e) => ({ e: e.message })));
    h.assert(/redact-pdf/.test(r) && /not redaction/.test(r), 'redact says who does it: ' + r);
    r = await c.call('catalog_search', { kind: 'templates', query: 'sale', size: 'banana' });
    h.assert(r.isError && /no template size "banana"\. Sizes: ig-post/.test(JSON.parse(r.content[0].text).message), r.content[0].text.slice(0, 300));
  } finally { await c.close(); }
};

module.exports = cases;
