'use strict';
/* The Lighting tab of /recipes/studio/ (docs/LIGHTING.md): the planner (le-lighting.js), its five effects
   (fx/le-fx-lighting.js) and the tab (le-lighting-ui.js). Most cases draw synthetic pictures with synthetic scene maps, so
   they need no model; the tab case uses the model files on disk and prints "skip: ..." without them. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const EFFECTS = ['area-light', 'person-light', 'sky-light', 'sun-light', 'lamp-light'];
/* Every look, most striking first (ORDER in le-lighting.js), and the groups in the order the chips show them. */
const LOOKS = ['golden-rim', 'afterglow', 'long-shadows', 'golden-street', 'blue-hour', 'sunbeams', 'last-light', 'lantern', 'autumn', 'moonlight', 'studio-key', 'neon', 'teal-film', 'warm-window', 'emerald', 'cool-lamps', 'balanced'];
const GROUPS = ['best', 'all', 'sun', 'sky', 'night', 'studio', 'film', 'day'];
const cases = {};

/* In the page: window.LT makes pictures, scene maps and renders them the way the page does (forRender + LE.fx.apply). */
function helpers() {
  const T = window.LT = {};
  const AREAS = window.LE.lighting.AREAS;
  T.canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  /* fn(x, y) with x, y in 0..1 -> [r, g, b] */
  T.paint = (w, h, fn) => {
    const c = T.canvas(w, h), x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = fn((i + 0.5) / w, (j + 0.5) / h), k = (j * w + i) * 4; d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = 255; }
    x.putImageData(img, 0, 0); return c;
  };
  /* area(x, y) -> one of AREAS; depth(x, y) -> 0 far .. 1 near. Planes are opaque and add up to 255.
     figure(x, y) -> 0..5 (a figure) or anything else (none): sets d (figures 0-2) and e (3-5), one figure to a channel. */
  T.maps = (w, h, area, depth, figure) => {
    const sets = [0, 1, 2].map((s) => T.paint(w, h, (x, y) => { const i = AREAS.indexOf(area(x, y)); return [0, 1, 2].map((k) => (i === s * 3 + k ? 255 : 0)); }));
    const d = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[j * w + i] = depth ? depth((i + 0.5) / w, (j + 0.5) / h) : 0.5;
    const out = { a: sets[0], b: sets[1], c: sets[2], depth: window.LE.maps.pack.depth({ depth: d, width: w, height: h }) };
    if (figure) {
      const seen = new Set();
      ['d', 'e'].forEach((key, s) => { out[key] = T.paint(w, h, (x, y) => { const i = figure(x, y); if (i >= 0) seen.add(i); return [0, 1, 2].map((k) => (i === s * 3 + k ? 255 : 0)); }); });
      out.people = [...seen].sort().map((i) => ({ id: i, name: 'Person' }));
    }
    return out;
  };
  /* A true ground plane seen by a level camera (focal length 0.95 of the long side, camera height 1) with people standing on it.
     yh: horizon as a fraction of the height; people: [{ z: distance, X: to the side, H: height, R: half width, id }], all lengths
     in camera heights. Disparity is 0.05 + 1.5 / z, endless (the sky) 0.05. Needs w >= h. */
  T.world = (w, h, yh, people) => {
    const f = 0.95, ay = h / w, horizon = yh * ay;
    const list = people.map((p, i) => Object.assign({ H: 1.1, R: 0.15, id: i }, p));
    const who = (x, y, pad) => {
      const px = x - 0.5, py = y * ay;
      let best = null;
      list.forEach((p) => {
        const s = f / p.z, m = pad || 0;
        if (Math.abs(px - p.X * s) < p.R * s + m && py < horizon + s + m && py > horizon - (p.H - 1) * s - m && (!best || p.z < best.z)) best = p;
      });
      return best;
    };
    const area = (x, y) => (who(x, y) ? 'person' : y < yh ? 'sky' : 'ground');
    const depth = (x, y) => { const p = who(x, y); return p ? 0.05 + 1.5 / p.z : 0.05 + 1.5 * Math.max(0, y * ay - horizon) / f; };
    const figure = (x, y) => { const p = who(x, y); return p ? p.id : -1; };
    return { w, h, f, ay, yh: horizon, people: list, who, maps: T.maps(w, h, area, depth, figure) };
  };
  T.entry = (type, p) => ({ type, on: true, amount: 1, blend: 'normal', mask: null, p });
  T.render = (pic, maps, fx) => {
    const how = maps ? window.LE.lighting.forRender(maps) : {};
    how.fx = fx; how.box = { w: pic.width, h: pic.height };
    return window.LE.fx.apply(pic, how);
  };
  T.data = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  /* Mean colour of the rectangle x0..x1, y0..y1 (fractions). */
  T.mean = (c, x0, y0, x1, y1) => {
    const w = c.width, d = T.data(c), s = [0, 0, 0]; let n = 0;
    for (let j = Math.round(y0 * c.height); j < Math.round(y1 * c.height); j++) for (let i = Math.round(x0 * w); i < Math.round(x1 * w); i++) { for (let k = 0; k < 3; k++) s[k] += d[(j * w + i) * 4 + k]; n++; }
    return s.map((v) => v / n);
  };
  T.diff = (a, b) => {
    if (a.width !== b.width || a.height !== b.height) return { mean: 999, max: 999, size: a.width + 'x' + a.height + ' / ' + b.width + 'x' + b.height };
    const p = T.data(a), q = T.data(b); let sum = 0, max = 0, n = 0;
    for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) { const v = Math.abs(p[i + k] - q[i + k]); sum += v; n++; if (v > max) max = v; }
    return { mean: sum / n, max };
  };
  T.down = (c, w, h) => { const o = T.canvas(w, h), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h); return o; };
  /* A scene with every kind of area: sky over a building and plants, a person in front, water and ground, a lamp. */
  T.area = (x, y) => {
    if (((x - 0.45) / 0.09) ** 2 + ((y - 0.42) / 0.12) ** 2 < 1 || (Math.abs(x - 0.45) < 0.14 && y > 0.52 && y < 0.92)) return 'person';
    if ((x - 0.85) ** 2 + (y - 0.4) ** 2 < 0.0016) return 'lamp';
    if (y < 0.3) return 'sky';
    if (y < 0.55) return x < 0.3 ? 'plants' : x > 0.65 ? 'building' : 'mountain';
    if (y < 0.75) return x > 0.65 ? 'water' : x < 0.15 ? 'object' : 'ground';
    return 'ground';
  };
  T.colours = { person: [96, 70, 58], sky: [170, 200, 235], plants: [70, 105, 55], ground: [132, 112, 92], water: [80, 120, 150], building: [150, 140, 130], mountain: [100, 110, 130], lamp: [255, 214, 150], object: [120, 90, 70] };
  /* The scene's picture at w x h: flat colours per area with smooth shading and some detail, the same at every size. */
  T.scene = (w, h, o) => {
    o = o || {};
    return T.paint(w, h, (x, y) => {
      const a = T.area(x, y), k = 0.85 + 0.3 * x * (1 - y) + 0.08 * Math.sin(x * 60) * Math.sin(y * 45);
      return T.colours[a].map((v, i) => Math.max(0, Math.min(255, v * k * (o.night && a !== 'lamp' ? [0.4, 0.27, 0.16][i] : 1))));
    });
  };
  T.depthOf = (x, y) => ({ sky: 0.02, mountain: 0.12, building: 0.35, plants: 0.4, water: 0.45, lamp: 0.6, object: 0.65, person: 0.85 }[T.area(x, y)] ?? 0.3 + 0.6 * y);
}
/* The recipe page with the planner, the maps module and the renderer in, and no photo open. */
async function lab(h, browser, base) {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  await page.waitForFunction(() => window.LERecipesPage && window.LERecipesPage.light);
  await page.evaluate(() => window.LERecipesPage.light.lib().then(() => window.LE.fxBoot.load()).then(() => window.LE.fx._load('lighting-draw')).then(() => null));
  await page.addScriptTag({ content: '(' + helpers.toString() + ')()' });
  return page;
}

cases['plans: every look gives known effects with every value in range, at any setting'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const L = LE.lighting, T = LT, W = 192, H = 128;
    const scenes = {
      day: [T.scene(W, H), T.maps(W, H, T.area, T.depthOf)],
      night: [T.scene(W, H, { night: true }), T.maps(W, H, T.area, T.depthOf)],
      plain: [T.paint(W, H, () => [128, 128, 128]), T.maps(W, H, () => 'object')],
      pair: [T.scene(W, H), T.maps(W, H, T.area, T.depthOf, (x, y) => (T.area(x, y) !== 'person' ? -1 : x < 0.45 ? 0 : 3))]
    };
    const bad = [], counts = { plans: 0, entries: 0, most: 0 };
    const finite = (v) => (typeof v === 'number' ? Number.isFinite(v) : v && typeof v === 'object' ? Object.values(v).every(finite) : v !== undefined);
    function check(list, where) {
      counts.plans++; counts.most = Math.max(counts.most, list.length);
      if (list.length > 12) bad.push(where + ': ' + list.length + ' entries');
      list.forEach((e) => {
        counts.entries++;
        const d = LE.fx.get(e.type);
        if (!d) { bad.push(where + ': unknown effect ' + e.type); return; }
        if (!(e.amount >= 0 && e.amount <= 1)) bad.push(where + ' ' + e.type + ': amount ' + e.amount);
        Object.keys(e.p).forEach((k) => {
          const s = d.params[k], v = e.p[k];
          if (!s) bad.push(where + ' ' + e.type + ': unknown param ' + k);
          else if (!finite(v)) bad.push(where + ' ' + e.type + '.' + k + ': not a number ' + JSON.stringify(v));
          else if (s.type === 'number' && !(v >= s.min && v <= s.max)) bad.push(where + ' ' + e.type + '.' + k + ': ' + v + ' outside ' + s.min + '..' + s.max);
        });
        const c = LE.fx.validate({ type: e.type, amount: e.amount, p: e.p });
        c.warnings.concat(c.errors).forEach((w) => bad.push(where + ' ' + e.type + ': ' + w.path + ' ' + w.message));
      });
    }
    const zero = [];
    Object.keys(scenes).forEach((name) => {
      const an = L.analyse(scenes[name][0], scenes[name][1]);
      L.looks.forEach((look) => {
        check(L.plan(look.id, an), look.id + ' ' + name);
        [0, 150].forEach((strength) => [-100, 100].forEach((warmth) => [-2, 2].forEach((subject) => [-2, 2].forEach((background) => [0, 200].forEach((fx) => {
          const o = { strength, warmth, subject, background, skyLight: background, rays: fx, haze: fx, shadows: fx, softness: fx ? 100 : 0, place: warmth < 0 ? (fx ? 'behind' : 'near') : (fx ? 'ahead' : null), sun: { x: fx / 200, y: 0 }, areas: { person: { light: subject, warmth, colour: warmth }, lamp: { light: background, colour: -warmth } }, people: { 0: { light: subject * 3, warmth: warmth * 2, colour: -warmth }, 3: { light: background } } };
          check(L.plan(look.id, an, o), look.id + ' ' + name + ' ' + [strength, warmth, subject, background, fx].join('/'));
        })))));
        const z = L.plan(look.id, an, { strength: 0 });
        if (z.length) zero.push(look.id + ' ' + name + ': ' + z.map((e) => e.type).join(','));
        const own = L.plan(look.id, an, { strength: 0, warmth: 30 });
        if (own.length !== 1 || own[0].type !== 'area-light') zero.push(look.id + ' ' + name + ' own warmth at strength 0: ' + own.map((e) => e.type).join(','));
      });
    });
    /* one line per look, effect and problem */
    const one = new Map(bad.map((m) => [m.replace(/ (day|night|plain)( [\d/-]+)? /, ' '), m]));
    return { looks: L.looks.map((l) => l.id), groups: L.groups.map((g) => g.id), grouped: L.looks.every((l) => L.groups.some((g) => g.id === l.group)), bad: [...one.values()].slice(0, 8), zero: zero.slice(0, 6), counts };
  });
  h.assert.equal(r.looks.join(), LOOKS.join(), 'seventeen looks, most striking first');
  h.assert.equal(r.groups.join(), GROUPS.join(), 'the groups in order');
  h.assert(r.grouped, 'every look is in a group that has a chip');
  h.assert(!r.bad.length, r.bad.join(' | '));
  h.assert(!r.zero.length, 'strength 0: ' + r.zero.join(' | '));
  h.assert(r.counts.plans > 1300 && r.counts.entries > r.counts.plans, 'plans were made: ' + JSON.stringify(r.counts));
  h.assert.noErrors(page);
};

cases['effects: without a scene map the five lighting effects leave every pixel as it was'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate((ids) => {
    const pic = LT.scene(160, 120), plain = LT.render(pic, null, []), maps = LT.maps(160, 120, LT.area, LT.depthOf, (x, y) => (LT.area(x, y) === 'person' ? 0 : -1));
    const out = {};
    ids.forEach((id) => {
      const e = LT.entry(id, LE.fx.get(id).agent.example.p);
      out[id] = { without: LT.diff(plain, LT.render(pic, null, [e])).max, with: LT.diff(plain, LT.render(pic, maps, [e])).max };
    });
    return out;
  }, EFFECTS);
  EFFECTS.forEach((id) => {
    h.assert.equal(r[id].without, 0, id + ' without a map changes pixels');
    h.assert(r[id].with > 3, id + ' with a map does something (so the check above means something): ' + r[id].with);
  });
  h.assert.noErrors(page);
};

cases['area-light: lights the person only, darkens below zero and clips nothing'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const pic = LT.paint(160, 80, () => [128, 128, 128]), maps = LT.maps(160, 80, (x) => (x < 0.5 ? 'person' : 'ground'));
    const at = (v) => { const o = LT.render(pic, maps, [LT.entry('area-light', { personLight: v })]); const d = LT.data(o); let max = 0; for (let i = 0; i < d.length; i += 4) max = Math.max(max, d[i], d[i + 1], d[i + 2]); return { person: LT.mean(o, 0.05, 0.1, 0.45, 0.9), rest: LT.mean(o, 0.55, 0.1, 0.95, 0.9), max }; };
    return { up: at(1), down: at(-1), top: at(4) };
  });
  const msg = JSON.stringify(r);
  h.assert(r.up.person.every((v) => v > 148), 'personLight 1 brightens the person: ' + msg);
  h.assert(r.down.person.every((v) => v < 108), 'personLight -1 darkens the person: ' + msg);
  [r.up, r.down, r.top].forEach((s) => h.assert(s.rest.every((v) => Math.abs(v - 128) <= 2), 'the other area stays: ' + msg));
  h.assert(r.up.max < 250 && r.top.max < 255, 'a mid grey never clips to white: ' + msg);
  h.assert.noErrors(page);
};

cases['sky-light repaints the sky and not a person; lamp-light takes an orange cast off a grey surface'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const where = (x, y) => (y < 0.5 ? 'sky' : 'person');
    const pic = LT.paint(128, 128, () => [150, 150, 150]), maps = LT.maps(128, 128, where);
    const s = LT.render(pic, maps, [LT.entry('sky-light', { amount: 1, zenith: '#c03020', horizon: '#c03020', level: 0.5, clouds: 1 })]);
    /* grey 0.3 in linear light under the colour of #ffb066 */
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const enc = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
    const under = [0xff, 0xb0, 0x66].map((v) => enc(lin(v) * 0.3));
    const lit = LT.paint(128, 128, () => under);
    const l = LT.render(lit, LT.maps(128, 128, () => 'ground'), [LT.entry('lamp-light', { cast: '#ffb066', neutral: 0.85 })]);
    return { sky: LT.mean(s, 0.1, 0.05, 0.9, 0.4), person: LT.mean(s, 0.1, 0.6, 0.9, 0.95), before: under, after: LT.mean(l, 0.1, 0.1, 0.9, 0.9) };
  });
  const msg = JSON.stringify(r), spread = (p) => Math.max(...p) - Math.min(...p);
  h.assert(r.sky[0] - r.sky[2] > 60, 'the sky takes the new colour: ' + msg);
  h.assert(r.person.every((v) => Math.abs(v - 150) <= 2), 'the person keeps its colour: ' + msg);
  h.assert(spread(r.before) > 50 && spread(r.after) < spread(r.before) * 0.3, 'the grey is near neutral again: ' + msg);
  h.assert.noErrors(page);
};

cases['sun-light: moving the sun from left to right moves the brighter side'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const pic = LT.paint(160, 100, () => [110, 110, 110]), maps = LT.maps(160, 100, () => 'ground');
    return [0.05, 0.95].map((x) => {
      const o = LT.render(pic, maps, [LT.entry('sun-light', { sun: { x, y: 0.1 }, intensity: 1, temperature: 4000, shade: 0.3, haze: 0.3, spread: 0.6 })]);
      const sum = (p) => p[0] + p[1] + p[2];
      return { left: sum(LT.mean(o, 0, 0, 0.3, 1)) / 3, right: sum(LT.mean(o, 0.7, 0, 1, 1)) / 3 };
    });
  });
  const msg = JSON.stringify(r);
  h.assert(r[0].left - r[0].right > 8, 'sun on the left, left is brighter: ' + msg);
  h.assert(r[1].right - r[1].left > 8, 'sun on the right, right is brighter: ' + msg);
  h.assert.noErrors(page);
};

/* Measured in headless Chromium, mean difference of 255 between the 400 px render and the 1200 px render scaled down:
   0.38 to 0.54 for thirteen looks and 0.97 for teal-film (its film grain). Limit 2. */
cases['preview equals download: every look at 400 px and at 1200 px agrees'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(async () => {
    await LE.fx._load('analyze');   /* both renders with the same statistics code (see the next case) */
    const L = LE.lighting, maps = LT.maps(384, 256, LT.area, LT.depthOf), big = LT.scene(1200, 800), small = LT.down(big, 400, 267);
    const an = L.analyse(small, maps), out = {};
    for (const look of L.looks) {
      const fx = L.plan(look.id, an).map((e) => Object.assign(LT.entry(e.type, e.p), { amount: e.amount }));
      const a = LT.render(small, maps, fx), b = LT.down(LT.render(big, maps, fx), 400, 267);
      out[look.id] = { mean: Math.round(LT.diff(a, b).mean * 100) / 100, did: Math.round(LT.diff(a, small).mean * 10) / 10 };
    }
    return out;
  });
  const worst = Object.keys(r).filter((id) => r[id].mean > 2);
  if (process.env.TEST_VERBOSE) console.log('  preview/download ' + JSON.stringify(r));
  h.assert(!worst.length, 'preview and download differ by more than 2 of 255: ' + worst.map((id) => id + ' ' + r[id].mean).join(', '));
  h.assert(Object.values(r).every((v) => v.did > 1.5), 'every look changes the picture: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['the drawing code loads on first use: LE.fx.needs waits for it, and a render without it draws again'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  await page.waitForFunction(() => window.LERecipesPage);
  const r = await page.evaluate(async () => {
    await LE.fxBoot.load();
    const fx = [{ type: 'area-light', on: true, amount: 100, blend: 'normal', p: { personLight: 1 } }], got = () => performance.getEntriesByType('resource').some((e) => /le-fx-lighting-draw/.test(e.name));
    const out = { known: !!LE.fx.get('sun-light') && !!LE.fx.get('person-light'), kept: LE.fx.clean ? LE.fx.clean(fx).fx.length : 1, before: got(), other: LE.fx.needsCode([{ type: 'vignette' }]).join(), needs: LE.fx.needsCode(fx).join() };
    await LE.fx.needs(fx);
    out.after = got(); out.ready = !!LE.fx._lightDraw && !!LE.fx.sceneGeometry; out.left = LE.fx.needsCode(fx).join();
    return out;
  });
  h.assert.equal(JSON.stringify(r), JSON.stringify({ known: true, kept: 1, before: false, other: '', needs: 'lighting-draw', after: true, ready: true, left: '' }));
  h.assert.noErrors(page);
};

cases['the same plan draws the same before and after the statistics code arrives'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(async () => {
    const maps = LT.maps(384, 256, LT.area, LT.depthOf);
    const pic = LT.paint(480, 320, (x, y) => (LT.area(x, y) === 'person' ? [150, 120, 100] : [225, 232, 238]));
    const fx = [LT.entry('sun-light', { sun: { x: 0.9, y: 0.05 }, intensity: 0.85, temperature: 3000, rim: 2.2, haze: 0.27 })];
    const had = !!LE.fx._stats;
    await LE.fx.needs(fx);   /* what the page and the studio wait for before they draw */
    const first = LT.render(pic, maps, fx);
    await LE.fx._load('analyze');
    const second = LT.render(pic, maps, fx);
    return Object.assign({ had }, LT.diff(first, second));
  });
  h.assert(r.max <= 2, 'the first render and the next one differ (max ' + r.max + ', mean ' + r.mean.toFixed(2) + ', statistics loaded before: ' + r.had + ')');
  h.assert.noErrors(page);
};

cases['geo: turned, flipped and cropped maps, the figure sets d and e too, line up with the same steps on the picture'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(async () => {
    const pic = LT.paint(203, 131, (x, y) => [x * 255, y * 255, (x < 0.3 && y < 0.3) ? 255 : 40]);
    const rot = (degrees) => ({ operation: 'rotate', parameters: { degrees } }), flip = (axis) => ({ operation: 'flip', parameters: { axis } });
    const crop = (x, y, w, h) => ({ operation: 'crop', parameters: { x, y, w, h } });
    const sets = { r90: [rot(90)], r180: [rot(180)], r270: [rot(270)], fh: [flip('horizontal')], fv: [flip('vertical')], crop: [crop(0.11, 0.2, 0.63, 0.5)], all: [rot(90), flip('horizontal'), flip('vertical'), crop(0.1, 0, 0.8, 1)] };
    const out = {};
    for (const k of Object.keys(sets)) {
      const want = (await LE.applySteps(pic, sets[k])).canvas, got = LE.lighting.geo({ a: pic, b: pic, c: pic, d: pic, e: pic, depth: pic, share: 1 }, sets[k]);
      out[k] = { a: LT.diff(got.a, want), depth: LT.diff(got.depth, want).mean, rest: Math.max(...['b', 'c', 'd', 'e'].map((q) => LT.diff(got[q], want).mean)), kept: got.share };
    }
    out.none = LE.lighting.geo({ a: pic }, []).a === pic;
    return out;
  });
  h.assert(r.none, 'no steps: the maps as they are');
  delete r.none;
  Object.keys(r).forEach((k) => h.assert(r[k].a.mean < 2 && r[k].depth < 2 && r[k].rest < 2 && r[k].kept === 1, k + ' does not line up: ' + JSON.stringify(r[k])));
  h.assert.noErrors(page);
};

cases['analyse: finds back light, the bright side for the sun and where the sky ends'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const where = (x, y) => (Math.abs(x - 0.5) < 0.15 && y > 0.4 ? 'person' : y < 0.6 ? 'sky' : 'ground');
    const maps = LT.maps(192, 128, where);
    const one = (spot, personAt) => LE.lighting.analyse(LT.paint(192, 128, (x, y) => {
      const a = where(x, y);
      if (a === 'person') return personAt;
      if (spot != null && (x - spot) ** 2 + (y - 0.15) ** 2 < 0.006) return [255, 250, 235];
      return a === 'sky' ? [190, 205, 225] : [150, 140, 120];
    }), maps);
    const back = one(0.82, [40, 32, 28]), left = one(0.18, [40, 32, 28]), front = one(null, [225, 200, 180]);
    const pick = (a) => ({ backlit: a.backlit, sun: a.sun, horizon: a.horizon, subject: a.subject, night: a.night, found: a.found.map((f) => f.id) });
    return { back: pick(back), left: pick(left), front: pick(front) };
  });
  const msg = JSON.stringify(r);
  h.assert(r.back.subject === 'person' && r.back.backlit === true && !r.back.night, 'a dark person on a bright sky is back lit: ' + msg);
  h.assert(r.front.backlit === false, 'a bright person is not: ' + msg);
  h.assert(r.back.sun.x > 0.6 && r.left.sun.x < 0.4, 'the sun is on the bright side: ' + msg);
  h.assert(Math.abs(r.back.horizon - 0.6) < 0.03, 'the horizon is where the sky ends: ' + msg);
  h.assert(['person', 'sky', 'ground'].every((a) => r.back.found.indexOf(a) >= 0) && r.back.found.length === 3, 'the areas found: ' + msg);
  h.assert.noErrors(page);
};

cases['ready-made cards: every look has its two pictures, made from the plan as it is now'] = async ({ h }) => {
  const win = {};
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'assets/js/le-lighting.js'), 'utf8'), { window: win });
  const L = win.LE.lighting;
  const sha = (...b) => { const x = crypto.createHash('sha1'); b.forEach((v) => x.update(v)); return x.digest('hex').slice(0, 8); };
  h.assert.equal(L.looks.map((l) => l.id).join(), LOOKS.join(), 'seventeen looks, most striking first');
  const bad = [];
  L.looks.forEach((look) => {
    const p = L.pics[look.id];
    if (!p) { bad.push(look.id + ': no entry'); return; }
    const files = ['.webp', '@2x.webp'].map((s) => path.join(ROOT, 'assets/photos/lighting', look.id + s));
    if (!files.every((f) => fs.existsSync(f))) { bad.push(look.id + ': picture missing'); return; }
    const bytes = files.map((f) => fs.readFileSync(f));
    if (bytes.some((b) => b.slice(8, 12).toString() !== 'WEBP')) bad.push(look.id + ': not WebP');
    if (p[0] !== sha(bytes[0], bytes[1])) bad.push(look.id + ': version does not match the files');
    if (!fs.existsSync(path.join(ROOT, 'assets/photos/collage', p[1] + '.jpg'))) bad.push(look.id + ': sample photo ' + p[1] + ' missing');
    if (p[3] !== sha(look.plan.toString().replace(/\r/g, ''))) bad.push(look.id + ': the look changed since its picture');
  });
  h.assert(!bad.length, bad.join(', ') + ' (run node scripts/lighting-samples.js)');
};

/* Two horizons, two people at 3 and 5 camera heights. */
cases['scene geometry: a ground plane gives back the horizon and the distances of two people'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => [0.375, 0.5].map((yh) => {
    const w = LT.world(384, 256, yh, [{ z: 3, X: -0.7 }, { z: 5, X: 0.9 }]);
    const g = LE.fx.sceneGeometry(w.maps, [0, 0, 1, 1], [w.w, w.h]);
    return { want: yh, got: g.yh / g.ay, ground: g.ground, z: g.figures.filter(Boolean).map((f) => Math.round(f.z * 100) / 100), main: g.main };
  }));
  const msg = JSON.stringify(r);
  r.forEach((s) => {
    h.assert(s.ground && s.z.length === 2, 'ground and two figures found: ' + msg);
    h.assert(Math.abs(s.got - s.want) <= 0.03, 'the horizon within 0.03: ' + msg);
    h.assert(Math.abs(s.z[0] / s.z[1] / (3 / 5) - 1) <= 0.1, 'the ratio of the distances within 10%: ' + msg);
  });
  h.assert.noErrors(page);
};

/* One person, 5 camera heights away and 0.6 tall, on a flat grey picture. A shadow pixel is one the shadows darken by at least half
   of the deepest darkening. It is put back on the ground (Z = f / (y - yh), X = px Z / f). A ray to the sun at elevation e leaves
   the shadow of the head H cot(e) from the feet, away from the sun; sunDir in the effect is (x, y, +-1) with
   x = (sun.x - 0.5) / f and y = (yh - sun.y ay) / f, so cot(e) = sqrt(x x + 1) / y. Measured length against that: within 20%. */
cases['sun-light shadows: towards you with the sun ahead, away with it behind, longer when low, softer far from the feet'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const H = 0.6, Z = 5, W = 384, Ht = 256;
    const w = LT.world(W, Ht, 0.375, [{ z: Z, X: 0, H }]);
    const pic = LT.paint(W, Ht, () => [140, 140, 140]);
    const draw = (p) => LT.render(pic, w.maps, [LT.entry('sun-light', Object.assign({ intensity: 1, temperature: 5000, shade: 0, rim: 0, haze: 0, rays: 0, relief: 1 }, p))]);
    const bare = (p) => LT.data(draw(Object.assign({}, p, { shadows: 0 })));
    const feet = w.yh + w.f / Z;
    /* darkening 0..1 of every ground pixel that is not on or right beside the figure */
    const drops = (p) => {
      const a = bare(p), b = LT.data(draw(p)), out = [];
      for (let j = 0; j < Ht; j++) for (let i = 0; i < W; i++) {
        const x = (i + 0.5) / W, y = (j + 0.5) / Ht, py = y * w.ay;
        if (py <= w.yh + 0.01 || w.who(x, y, 0.006)) continue;
        const k = (j * W + i) * 4;
        out.push({ px: x - 0.5, py, j, d: Math.max(0, 1 - b[k + 1] / a[k + 1]) });
      }
      return out;
    };
    const shape = (sunY, sunX, place) => {
      const p = { sun: { x: sunX, y: sunY }, place, shadows: 1, softness: 0 };
      const all = drops(p), top = all.map((q) => q.d).sort((a, b) => a - b)[Math.floor(all.length * 0.998)];
      const dark = all.filter((q) => q.d > top * 0.5);
      const x = (sunX - 0.5) / w.f, y = (w.yh - sunY * w.ay) / w.f, z = place === 'behind' ? -1 : 1, hl = Math.hypot(x, z);
      const along = dark.map((q) => { const Zq = w.f / (q.py - w.yh), Xq = q.px * Zq / w.f; return (Xq * -x + (Zq - Z) * -z) / hl; }).sort((a, b) => a - b);
      const mean = (k) => dark.reduce((s, q) => s + q[k], 0) / (dark.length || 1);
      return { top, n: dark.length, px: mean('px'), py: mean('py'), feet, length: along[Math.floor((along.length - 1) * 0.99)] || 0, want: H * hl / y };
    };
    /* Half shadow width in one row: pixels darkened between 15% and 85% of that row's darkest. */
    const edge = (softness) => {
      const all = drops({ sun: { x: 0.5, y: 0 }, place: 'ahead', shadows: 1, softness });
      const cot = w.f / w.yh;   /* sun straight ahead at sun.y 0: the shadow comes straight towards the viewer */
      const row = (t) => {
        const j = Math.round((w.yh + w.f / (Z - t)) / w.ay * Ht - 0.5), line = all.filter((q) => q.j === j && Math.abs(q.px) < 0.15), top = Math.max(...line.map((q) => q.d));
        return { soft: line.filter((q) => q.d > top * 0.15 && q.d < top * 0.85).length, top };
      };
      const len = H * cot;
      return { near: row(len * 0.2), far: row(len * 0.75) };
    };
    const same = LT.diff(draw({ sun: { x: 0.8, y: 0 }, shadows: 0 }), draw({ sun: { x: 0.8, y: 0 } })).max;
    const noFig = Object.assign({}, w.maps, { d: null, e: null });
    const off = LT.diff(draw({ sun: { x: 0.8, y: 0 }, shadows: 0 }), LT.render(pic, noFig, [LT.entry('sun-light', { sun: { x: 0.8, y: 0 }, intensity: 1, temperature: 5000, shade: 0, rim: 0, haze: 0, rays: 0, relief: 1, shadows: 0 })])).max;
    return { aheadR: shape(0, 0.8, 'ahead'), aheadL: shape(0, 0.2, 'ahead'), behindR: shape(0, 0.8, 'behind'), behindL: shape(0, 0.2, 'behind'), high: shape(-0.3, 0.8, 'ahead'), same, off, hard: edge(0), soft: edge(0.5) };
  });
  if (process.env.TEST_VERBOSE) console.log('  shadows ' + JSON.stringify(r));
  const msg = JSON.stringify(r);
  h.assert.equal(r.same, 0, 'shadows 0 is the same as no shadows given');
  h.assert.equal(r.off, 0, 'shadows 0 is the same as a map without figures');
  ['aheadR', 'aheadL', 'behindR', 'behindL', 'high'].forEach((k) => h.assert(r[k].top > 0.1 && r[k].n > 30, k + ': there is a shadow: ' + msg));
  h.assert(r.aheadR.py > r.aheadR.feet && r.aheadL.py > r.aheadL.feet, 'sun ahead: the shadow falls towards the viewer, below the feet: ' + msg);
  h.assert(r.behindR.py < r.behindR.feet && r.behindL.py < r.behindL.feet, 'sun behind: the shadow falls away, above the feet: ' + msg);
  h.assert(r.aheadR.px < -0.02 && r.behindR.px < -0.02 && r.aheadL.px > 0.02 && r.behindL.px > 0.02, 'away from the side the sun is on: ' + msg);
  h.assert(r.aheadR.length > r.high.length * 1.4, 'a lower sun gives a longer shadow: ' + msg);
  ['aheadR', 'aheadL', 'behindR', 'behindL', 'high'].forEach((k) => h.assert(Math.abs(r[k].length / r[k].want - 1) <= 0.2, k + ': length ' + r[k].length.toFixed(2) + ' against H cot(elevation) ' + r[k].want.toFixed(2)));
  h.assert(r.soft.far.soft >= r.soft.near.soft * 1.5 && r.soft.far.soft >= r.hard.far.soft + 3, 'with softness the edge widens away from the feet: ' + msg);
  h.assert.noErrors(page);
};

/* A lamp close by and three people, one behind the other. The gain of each is its mean light over the unlit picture. */
cases['sun-light near: the person closer to the lamp gets more light, falling off with distance'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const w = LT.world(384, 256, 0.375, [{ z: 3, X: -0.8 }, { z: 4.5, X: 0 }, { z: 7, X: 1.6 }]);
    const pic = LT.paint(384, 256, () => [90, 90, 90]);
    return [0.3, 0.7].map((sunX) => {
      const o = LT.render(pic, w.maps, [LT.entry('sun-light', { sun: { x: sunX, y: 0.2 }, place: 'near', intensity: 1.5, temperature: 6500, shadows: 0, shade: 0, rim: 0, haze: 0, rays: 0, relief: 1 })]);
      return w.people.map((p) => {
        const s = w.f / p.z, cx = 0.5 + p.X * s, top = (w.yh - (p.H - 1) * s) / w.ay, bot = (w.yh + s) / w.ay;
        return LT.mean(o, cx - p.R * s * 0.5, top + (bot - top) * 0.15, cx + p.R * s * 0.5, bot - (bot - top) * 0.15)[1] / 90;
      });
    });
  });
  const msg = JSON.stringify(r);
  r.forEach((g) => h.assert(g[0] > g[1] + 0.03 && g[1] > g[2] + 0.03 && g[2] >= 0.99, 'the nearer to the lamp, the more light: ' + msg));
  h.assert.noErrors(page);
};

/* Four people, so both figure sets are used (0-2 in d, 3 in e). */
cases['person-light: only the chosen person changes'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(() => {
    const w = LT.world(384, 256, 0.375, [{ z: 4, X: -1.4 }, { z: 4, X: -0.5 }, { z: 4, X: 0.5 }, { z: 4, X: 1.4 }]);
    const pic = LT.paint(384, 256, (x, y) => [110 + 40 * x, 100, 90 + 40 * y]);
    const plain = LT.data(LT.render(pic, w.maps, []));
    const one = (p) => {
      const o = LT.data(LT.render(pic, w.maps, [LT.entry('person-light', p)])), sum = [0, 0, 0, 0], n = [0, 0, 0, 0];
      let rest = 0;
      for (let j = 0; j < 256; j++) for (let i = 0; i < 384; i++) {
        const x = (i + 0.5) / 384, y = (j + 0.5) / 256, k = (j * 384 + i) * 4, who = w.who(x, y);
        const d = Math.max(...[0, 1, 2].map((c) => Math.abs(o[k + c] - plain[k + c])));
        if (who) { sum[who.id] += o[k + 1] - plain[k + 1]; n[who.id]++; }
        const chosen = Object.keys(p).map((q) => +q[1] - 1);
        if (!who || chosen.indexOf(who.id) < 0) rest = Math.max(rest, d);
      }
      return { gain: sum.map((v, i) => v / n[i]), rest };
    };
    return { first: one({ p1Light: 1 }), last: one({ p4Light: 1 }), down: one({ p2Light: -1 }) };
  });
  const msg = JSON.stringify(r);
  h.assert(r.first.gain[0] > 20 && r.last.gain[3] > 20 && r.down.gain[1] < -20, 'the chosen person changes: ' + msg);
  h.assert(r.first.rest <= 1 && r.last.rest <= 1 && r.down.rest <= 1, 'the others and the background stay within 1 level: ' + msg);
  h.assert.noErrors(page);
};

/* compose(src, analysis) is what a batch does for each of its photos, so one person's light must not be in it. The open photo and
   the next one, which need a real reading, are in the tab case. */
cases['per-person light stays with its photo: not in a batch of others and stripped from an opened recipe'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(async () => {
    const P = window.LERecipesPage, L = LE.lighting;
    await P.openSample('people-07', true);
    const w = LT.world(384, 256, 0.375, [{ z: 4, X: -0.6 }, { z: 4, X: 0.6 }]);
    const an = L.analyse(LT.paint(384, 256, () => [120, 120, 120]), w.maps);
    P.state.light = { look: null, on: true, opts: Object.assign(L.defaults(), { peopleOf: P.state.photoKey, people: { 0: { light: 1 } } }) };
    const planned = L.plan(null, an, P.state.light.opts).map((e) => e.type);
    const batch = (P.compose(null, an).fx || []).map((e) => e.type);
    const wf = { format: 'justedit-recipe', version: '2.0', metadata: { id: 'two-people', name: 'Two people', description: '', author: 'A friend', category: 'personal', difficulty: 'beginner', tags: [], license: 'Free to use and share' }, compatibility: { minimumEditorVersion: '2.0', mobileSupported: true }, parameters: [{ id: 'intensity', label: 'Strength', type: 'slider', min: 0, max: 100, default: 100 }], steps: [], export: { format: 'jpeg', quality: 90 }, fx: [{ type: 'person-light', on: true, amount: 1, blend: 'normal', mask: null, p: { p1Light: 1 } }, { type: 'vignette', on: true, amount: 1, blend: 'normal', mask: null, p: { amount: -20 } }] };
    const v = LE.recipes.validate(wf);
    P.state.light = null;
    await P.chooseLook(v.ok ? v.workflow : wf, 'shared');
    return { planned, batch, valid: v.ok || v.errors, kept: (v.workflow && v.workflow.fx || []).map((e) => e.type), opened: P.state.fx.map((e) => e.type), composed: (P.compose().fx || []).map((e) => e.type) };
  });
  const msg = JSON.stringify(r);
  h.assert.equal(r.planned.join(), 'person-light', 'the plan itself carries the person light: ' + msg);
  h.assert(!r.batch.length, 'a batch photo does not get it: ' + msg);
  h.assert(r.valid === true && r.kept.join() === 'person-light,vignette', 'the shared recipe is valid and carries person-light: ' + msg);
  h.assert(r.opened.join() === 'vignette' && r.composed.join() === 'vignette', 'opening it loses person-light and keeps the rest: ' + msg);
  h.assert.noErrors(page);
};

/* 768 x 512 drawn whole and again in tiles of 256 (LE.fx.configure), with every shadow path used: figures on the ground and a lamp. */
cases['sun shadows: a picture drawn in tiles is the same as drawn whole, without seams'] = async ({ browser, base, h }) => {
  const page = await lab(h, browser, base);
  const r = await page.evaluate(async () => {
    await LE.fx._load('analyze');
    const w = LT.world(768, 512, 0.375, [{ z: 3, X: -0.7 }, { z: 5, X: 0.6, id: 3 }]);
    const pic = LT.paint(768, 512, (x, y) => [100 + 60 * x, 110, 90 + 60 * y]);
    return ['ahead', 'behind', 'near'].map((place) => {
      const fx = [LT.entry('sun-light', { sun: { x: 0.8, y: 0.05 }, place, intensity: 1, temperature: 3400, shadows: 1, softness: 0.4, rim: 1.4, haze: 0.2, rays: 0.3, shade: 0.4 })];
      const whole = LT.render(pic, w.maps, fx);
      const without = LT.render(pic, w.maps, [LT.entry('sun-light', Object.assign({}, fx[0].p, { shadows: 0 }))]);
      LE.fx.configure({ tile: 256 });
      const tiled = LT.render(pic, w.maps, fx);
      const used = LE.fx.configure({}).tile;
      LE.fx.configure({ tile: 0 });
      return Object.assign({ place, used, shadows: LT.diff(whole, without).max }, LT.diff(whole, tiled));
    });
  });
  const msg = JSON.stringify(r);
  r.forEach((s) => h.assert(s.used === 256 && s.shadows > 10 && s.mean < 0.5 && s.max <= 4, 'tiled and whole differ: ' + msg));
  h.assert.noErrors(page);
};

/* No em dash in any words of the tab, and every button says what it is in words. */
function words(page) {
  return page.evaluate(() => {
    const roots = [document.querySelector('.rx-tab[data-tab="lighting"]'), document.getElementById('rx-lighting'), document.querySelector('.rx-lt-sun')].filter(Boolean);
    const all = roots.flatMap((r) => [r, ...r.querySelectorAll('*')]);
    const text = all.map((n) => [n.getAttribute('title'), n.getAttribute('aria-label'), n.getAttribute('alt'), n.getAttribute('aria-valuetext'), ...[...n.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent)].join(' ')).join(' ');
    const buttons = all.filter((n) => n.tagName === 'BUTTON');
    return { dash: (text.match(/.{0,30}\u2014.{0,30}/) || [''])[0], silent: buttons.filter((b) => !/[A-Za-z]{2}/.test(b.textContent)).map((b) => b.outerHTML.slice(0, 120)), buttons: buttons.length };
  });
}
function wordsOk(h, w, where) {
  h.assert(!w.dash, where + ': an em dash: ' + w.dash);
  h.assert(!w.silent.length, where + ': buttons without words: ' + w.silent.join(' | '));
  h.assert(w.buttons > 3, where + ': buttons seen: ' + w.buttons);
}

cases['the tab before a photo: labelled buttons, ready-made cards, no em dash'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  await page.waitForFunction(() => window.LERecipesPage);
  await page.click('.rx-tab[data-tab="lighting"]');
  await page.waitForFunction(() => document.querySelectorAll('#rx-lt-looks .rx-tile.is-ready').length >= 6, null, { timeout: 20000 });
  const shown = () => page.locator('#rx-lt-looks .rx-tile').evaluateAll((l) => l.map((t) => t.dataset.id).join());
  h.assert.equal(await shown(), LOOKS.slice(0, 6).join(), 'only the six most striking looks at first');
  h.assert(await page.isHidden('#rx-lt-steps') && await page.isHidden('#rx-lt-tune'), 'no steps and no sliders before a photo');
  h.assert.equal((await page.textContent('#rx-lt-more')).trim(), 'See all ' + LOOKS.length + ' looks');
  await page.click('#rx-lt-more');
  h.assert.equal(await shown(), LOOKS.join(), 'then a card for each look, most striking first');
  await page.click('#rx-lt-more');
  h.assert.equal(await shown(), LOOKS.slice(0, 6).join(), 'Show fewer goes back');
  wordsOk(h, await words(page), 'before a photo');
  h.assert(/never leaves your device|sample photo/.test(await page.textContent('#rx-lt-size')), 'it says what happens to a photo');
  h.assert.noErrors(page);
};

/* The after canvas as a short fingerprint, once the page is not busy and two looks 250 ms apart agree. */
async function settled(page) {
  const read = () => page.evaluate(() => {
    if (document.getElementById('rx-stage').classList.contains('is-busy') || document.querySelector('#rx-lt-looks [aria-busy], #rx-lt-wait:not([hidden])')) return null;
    const c = document.querySelector('#rx-compare canvas.is-after'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let a = 2166136261;
    for (let i = 0; i < d.length; i += 4) a = Math.imul(a ^ (d[i] | (d[i + 1] << 8) | (d[i + 2] << 16)), 16777619);
    return c.width + 'x' + c.height + ':' + (a >>> 0);
  });
  const end = Date.now() + 40000;
  let last = null;
  for (;;) {
    const v = await read();
    if (v && v === last) return v;
    last = v;
    if (Date.now() > end) throw new Error('the picture did not settle');
    await page.waitForTimeout(250);
  }
}

cases['the tab: find the light, choose a look, move the sun, undo, save as a recipe, next photo (real models)'] = async ({ browser, base, h }) => {
  const missing = ['scene_areas.onnx', 'depth_anything_v2_small_q4.onnx'].filter((f) => !fs.existsSync(path.join(ROOT, 'assets/models/maps', f)));
  if (missing.length) { console.log('  skip: assets/models/maps/' + missing.join(', ') + ' not on disk'); return; }
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  await page.waitForFunction(() => window.LERecipesPage);
  await page.evaluate(() => window.LERecipesPage.openSample('people-07', true));
  await page.click('.rx-tab[data-tab="lighting"]');
  await page.waitForSelector('#rx-lt-go:visible, #rx-lt-found:visible');
  if (await page.isVisible('#rx-lt-go')) await page.click('#rx-lt-go');
  await page.waitForSelector('#rx-lt-found:visible', { timeout: 60000 });
  h.assert(/4 people/.test(await page.textContent('#rx-lt-list')), 'the family portrait has four people in it: ' + await page.textContent('#rx-lt-list'));
  const original = await settled(page);
  await page.click('#rx-lt-looks .rx-tile[data-id="golden-rim"]');
  await page.waitForFunction(() => window.LERecipesPage.state.light && window.LERecipesPage.state.light.look === 'golden-rim');
  const lit = await settled(page);
  h.assert(lit !== original, 'the look changes the picture');
  wordsOk(h, await words(page), 'with a look');

  /* Undo gives the photo back exactly, redo the look exactly. */
  await page.click('#rx-undo');
  await page.waitForFunction(() => !window.LERecipesPage.state.light);
  h.assert.equal(await settled(page), original, 'undo restores the photo');
  await page.click('#rx-redo');
  await page.waitForFunction(() => !!window.LERecipesPage.state.light);
  h.assert.equal(await settled(page), lit, 'redo restores the look');

  /* The Sun button answers the arrow keys. */
  const sunNow = () => page.evaluate(() => { const s = window.LERecipesPage.compose().fx.filter((e) => e.type === 'sun-light')[0]; return s.p.sun; });
  h.assert.equal((await page.textContent('.rx-lt-sun')).trim(), 'Sun');
  const was = await sunNow(), key = was.x > 0.5 ? 'ArrowLeft' : 'ArrowRight', dir = was.x > 0.5 ? -1 : 1;
  await page.focus('.rx-lt-sun');
  await page.keyboard.press(key);
  let now = await sunNow();
  h.assert(Math.abs(now.x - was.x - dir * 0.02) < 0.011, key + ' moves the sun a step: ' + was.x + ' -> ' + now.x);
  await page.keyboard.press('Shift+' + key);
  const far = await sunNow();
  h.assert(Math.abs(far.x - now.x - dir * 0.1) < 0.011, 'Shift moves it further: ' + now.x + ' -> ' + far.x);
  await page.keyboard.press('ArrowDown');
  h.assert((await sunNow()).y > far.y, 'ArrowDown lowers the sun');
  h.assert(await page.evaluate(() => document.activeElement.classList.contains('rx-lt-sun')), 'the Sun button keeps the focus');

  /* The recipe as saved. */
  const wf = await page.evaluate(() => { const w = window.LERecipesPage.current(); return w && { version: w.version, types: w.fx.map((e) => e.type), ok: window.LE.recipes.validate(w).ok }; });
  h.assert(wf && wf.ok && wf.version === '2.0' && wf.types.indexOf('area-light') >= 0, 'a valid 2.0 recipe with area-light: ' + JSON.stringify(wf));

  await page.click('#rx-lt-looks .rx-tile[data-id=""]');
  await page.waitForFunction(() => !window.LERecipesPage.state.light);
  h.assert.equal(await settled(page), original, 'Original takes the lighting off');
  h.assert(await page.isHidden('.rx-lt-sun'), 'and the Sun button with it');

  /* Another photo with the lighting on is read again. */
  await page.click('#rx-lt-looks .rx-tile[data-id="golden-rim"]');
  await page.waitForFunction(() => !!window.LERecipesPage.state.light);
  await settled(page);
  const first = await page.evaluate(() => { const n = window.LERecipesPage.light.now(); window.__first = n.maps; return n.key; });
  await page.evaluate(() => window.LERecipesPage.openSample('street-03', true));
  await page.waitForFunction((k) => { const n = window.LERecipesPage.light.now(); return n && n.key !== k; }, first, { timeout: 60000 });
  await settled(page);
  const second = await page.evaluate(() => {
    const P = window.LERecipesPage, n = P.light.now(), c = document.querySelector('#rx-compare canvas.is-after'), b = document.querySelector('#rx-compare canvas.is-before');
    const sum = (q) => { const d = q.getContext('2d').getImageData(0, 0, q.width, q.height).data; let s = 0; for (let i = 0; i < d.length; i += 16) s += d[i] - d[i + 2]; return s; };
    return { key: n.key === P.state.photoKey, maps: n.maps !== window.__first, look: P.state.light && P.state.light.look, lit: sum(c) !== sum(b) };
  });
  h.assert(second.key && second.maps && second.look === 'golden-rim' && second.lit, 'the second photo is read and lit: ' + JSON.stringify(second));
  h.assert.noErrors(page);
};

cases['the wait: one steady figure, the photo stays usable, Stop works, nothing is fetched before use'] = async ({ browser, base, h }) => {
  const names = ['scene_areas.onnx', 'scene_figures.onnx', 'depth_anything_v2_small_q4.onnx'], missing = names.filter((f) => !fs.existsSync(path.join(ROOT, 'assets/models/maps', f)));
  if (missing.length) { console.log('  skip: assets/models/maps/' + missing.join(', ') + ' not on disk'); return; }
  const page = await h.open(browser, base, '/recipes/studio/', 'phone'), asked = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.waitForFunction(() => window.LERecipesPage);
  await page.evaluate(() => window.LERecipesPage.openSample('travel-05', true));
  h.assert.equal(asked.filter((u) => /le-lighting|scene_|depth_any/.test(u)).length, 0, 'nothing of the Lighting tab loads with the page');
  const held = [];
  await page.route(/\.onnx/, (r) => { held.push(r); });
  await page.evaluate(() => window.LERecipesPage.setTab('lighting'));
  await page.waitForSelector('#rx-lt-go:visible');
  h.assert.equal(asked.filter((u) => /\.onnx/.test(u)).length, 0, 'opening the tab downloads no model');
  await page.click('#rx-lt-go');
  await page.waitForSelector('#rx-lt-wait:visible');
  await page.waitForFunction(() => /^0 of \d\d MB$/.test(document.getElementById('rx-lt-wn').textContent));
  const end = Date.now() + 10000; while (held.length < 3 && Date.now() < end) await page.waitForTimeout(50);
  h.assert.equal(held.length, 3, 'the three models download side by side');
  h.assert.equal(await page.getAttribute('#rx-lt-bar', 'aria-valuenow'), '0');
  h.assert.equal(await page.evaluate(() => !!document.querySelector('.ld-chip:not([hidden])') && getComputedStyle(document.querySelector('.ld-chip')).display !== 'none'), false, 'one progress message, not two');
  await page.evaluate(() => window.LERecipesPage.setTab('looks'));
  h.assert(await page.isHidden('#rx-lt-wait'), 'other tabs work meanwhile');
  await page.evaluate(() => window.LERecipesPage.setTab('lighting'));
  wordsOk(h, await words(page), 'the wait');
  await page.click('#rx-lt-stop');
  await page.waitForSelector('#rx-lt-go:visible');
  h.assert.equal(await page.textContent('#rx-lt-size'), 'Stopped. Nothing was changed.');
  h.assert(await page.isHidden('#rx-lt-wait'));
  /* And it can be started again. */
  await page.unroute(/\.onnx/);
  await page.evaluate(() => { window.__p = []; new MutationObserver(() => { const v = document.getElementById('rx-lt-bar').getAttribute('aria-valuenow'); if (v != null) window.__p.push(+v); }).observe(document.getElementById('rx-lt-bar'), { attributes: true }); });
  await page.click('#rx-lt-go');
  await page.waitForSelector('#rx-lt-found:visible', { timeout: 60000 });
  h.assert(await page.evaluate(() => window.__p.every((v, i) => !i || v >= window.__p[i - 1])), 'the figure never goes back: ' + JSON.stringify(await page.evaluate(() => window.__p)));
  h.assert(await page.evaluate(() => window.LERecipesPage.light.now().maps.depth), 'with near and far');
  h.assert.noErrors(page);
};

/* travel-05 has two people in it, so each gets a chip of their own. */
cases['the tab controls: person chips, Where the light is, Cast shadows, Shadow softness and undo (real models)'] = async ({ browser, base, h }) => {
  const missing = ['scene_areas.onnx', 'scene_figures.onnx', 'depth_anything_v2_small_q4.onnx'].filter((f) => !fs.existsSync(path.join(ROOT, 'assets/models/maps', f)));
  if (missing.length) { console.log('  skip: assets/models/maps/' + missing.join(', ') + ' not on disk'); return; }
  const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
  await page.waitForFunction(() => window.LERecipesPage);
  await page.evaluate(() => window.LERecipesPage.openSample('travel-05', true));
  await page.click('.rx-tab[data-tab="lighting"]');
  await page.waitForSelector('#rx-lt-go:visible, #rx-lt-found:visible');
  if (await page.isVisible('#rx-lt-go')) await page.click('#rx-lt-go');
  await page.waitForSelector('#rx-lt-found:visible', { timeout: 60000 });
  await page.click('#rx-lt-looks .rx-tile[data-id="golden-rim"]');
  await page.waitForFunction(() => window.LERecipesPage.state.light && window.LERecipesPage.state.light.look === 'golden-rim');
  /* Step 2: one question open at a time, and every slider still there. */
  h.assert(await page.isHidden('#rx-lt-tune'), 'step 1 shows no sliders');
  await page.click('#rx-lt-make');
  h.assert(await page.isHidden('#rx-lt-looks') && await page.isVisible('#rx-lt-strength'), 'step 2 replaces step 1');
  h.assert(await page.isDisabled('#rx-lt-reset'), 'nothing to undo yet');
  const open = async (id) => {
    if (await page.getAttribute('[data-open="' + id + '"]', 'aria-expanded') !== 'true') await page.click('[data-open="' + id + '"]');
    h.assert.equal((await page.locator('.rx-lt-fb[aria-expanded="true"]').evaluateAll((l) => l.map((b) => b.dataset.open))).join(), id, 'one section open at a time');
    h.assert.equal(await page.locator('.rx-lt-fp:visible').count(), 1);
  };
  wordsOk(h, await words(page), 'step 2');
  const lit = await settled(page);
  const sunP = () => page.evaluate(() => window.LERecipesPage.compose().fx.filter((e) => e.type === 'sun-light')[0].p);
  const own = await sunP();
  const undo = async (what) => { await page.click('#rx-undo'); h.assert.equal(await settled(page), lit, 'undo restores the look after ' + what); };
  const label = (id) => page.locator('label[for="' + id + '"]').textContent();

  await open('place');
  const places = page.locator('#rx-lt-place button .rx-tile-name');
  h.assert.equal((await places.allTextContents()).join(), 'Behind the scene,Behind you,A lamp close by', 'the places');
  h.assert.equal(await page.getAttribute('#rx-lt-place', 'aria-labelledby'), 'rx-lt-placeh', 'the group is named');
  h.assert.equal((await page.textContent('#rx-lt-placeh')).trim(), 'Where the light is');
  const other = own.place === 'behind' ? 'ahead' : 'behind';
  await page.click('#rx-lt-place [data-at="' + other + '"]');
  h.assert.equal((await sunP()).place, other, 'the button moves the light');
  h.assert.equal(await page.getAttribute('#rx-lt-place [data-at="' + other + '"]', 'aria-pressed'), 'true');
  h.assert(await settled(page) !== lit, 'and the picture changes');
  await undo('Where the light is');
  h.assert.equal((await sunP()).place, own.place);

  await open('shadow');
  h.assert.equal((await page.locator('#rx-lt-shadow .rx-tile-name').allTextContents()).join(), 'None,Soft,Natural,Strong');
  h.assert.equal(await page.getAttribute('#rx-lt-shadow [data-sh="natural"]', 'aria-pressed'), 'true', 'a look starts with natural shadows');
  await page.click('#rx-lt-shadow [data-sh="none"]');
  h.assert.equal((await sunP()).shadows, 0, 'None takes the shadows off');
  h.assert.equal(await page.textContent('#rx-lt-v-shadow'), 'None', 'the closed row says what is chosen');
  h.assert(await page.isEnabled('#rx-lt-reset'));
  await undo('Shadows');
  await open('mood');
  await page.click('#rx-lt-mood [data-mood="warm"]');
  h.assert.equal(await page.textContent('#rx-lt-v-mood'), 'Warmer');
  h.assert(await settled(page) !== lit, 'Warmer changes the picture');
  await undo('Warm or cool');

  await open('main');
  h.assert.equal((await page.locator('#rx-lt-main input[type="range"]').evaluateAll((l) => l.map((i) => i.id.slice(6)))).filter((x) => ['shadows', 'softness', 'warmth', 'background'].indexOf(x) >= 0).length, 4, 'every slider is still here');
  h.assert.equal(await label('rx-lt-shadows'), 'Cast shadows');
  await page.fill('#rx-lt-shadows', '0');
  h.assert.equal((await sunP()).shadows, 0, 'Cast shadows at 0 takes the shadows off');
  await undo('Cast shadows');
  h.assert.equal((await sunP()).shadows, own.shadows);

  h.assert.equal(await label('rx-lt-softness'), 'Shadow softness');
  await page.fill('#rx-lt-softness', '80');
  h.assert.equal((await sunP()).softness, 0.8, 'Shadow softness is used');
  await undo('Shadow softness');
  h.assert.equal((await sunP()).softness, own.softness);

  await open('part');
  const chips = page.locator('#rx-lt-parts button[data-p^="fig:"]');
  const names = await chips.allTextContents();
  h.assert(names.length === 2 && names.every((n) => /^Person \d/.test(n)) && names.some((n) => /Nearest/.test(n)) && names.some((n) => /Furthest/.test(n)), 'a chip for each person: ' + names.join(' | '));
  const fig = Number((await chips.first().getAttribute('data-p')).slice(4)), key = 'p' + (fig + 1) + 'Light';
  const mine = () => page.evaluate((k) => (window.LERecipesPage.compose().fx || []).filter((e) => e.type === 'person-light').map((e) => e.p[k] || 0), key);
  const auto = await mine();
  await chips.first().click();
  h.assert.equal(await chips.first().getAttribute('aria-pressed'), 'true');
  h.assert.equal(await label('rx-lt-p-light'), 'Light');
  await page.fill('#rx-lt-p-light', '1.5');
  const set = await mine();
  h.assert(set.length === auto.length + 1 && set[set.length - 1] === 1.5, 'the light goes to that person: ' + JSON.stringify([auto, set]));
  h.assert(await settled(page) !== lit, 'and the picture changes');
  await undo('a person\'s light');
  h.assert.equal(JSON.stringify(await mine()), JSON.stringify(auto));
  await page.click('#rx-redo');
  await settled(page);

  /* Another photo: that person's light does not follow. */
  const was = await page.evaluate(() => window.LERecipesPage.light.now().key);
  await page.evaluate(() => window.LERecipesPage.openSample('people-07', true));
  await page.waitForFunction((k) => { const n = window.LERecipesPage.light.now(); return n && n.key !== k; }, was, { timeout: 60000 });
  await settled(page);
  /* This photo may get person light of the look's own (evening people out); it must be exactly that, with nothing carried over. */
  const next = await page.evaluate(() => {
    const P = window.LERecipesPage, st = P.state.light, of = (l) => JSON.stringify(l.filter((e) => e.type === 'person-light').map((e) => e.p));
    return { used: of(P.compose().fx || []), own: of(LE.lighting.plan(st.look, P.light.now().an, Object.assign({}, st.opts, { people: {} }))), kept: Object.keys(st.opts.people).length, stale: st.opts.peopleOf !== P.state.photoKey };
  });
  h.assert(next.used === next.own && (next.kept === 0 || next.stale), 'on the next photo the person light is not used: ' + JSON.stringify(next));
  wordsOk(h, await words(page), 'with a part chosen');
  h.assert.noErrors(page);
};

module.exports = cases;
