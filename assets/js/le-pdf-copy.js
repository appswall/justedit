/* JustEdit PDF pages, copied well. le-pdf.js loads this with the writer (LE.pdf.ready()); nothing here touches the page.
   pdf-lib's copyPages() copies everything a page points at, once per call. Called page by page it stores every shared font
   and picture once per page; and a link, a bookmark or a form field that points at a page you did not ask for brings that
   page along, words and all, where nobody sees it. This file copies pages the way a person expects:

     LE.pdfCopy.carrier(out, slots)   slots[k] = { src: PDFDocument, index, copy } in the order of the new file (null for a
                                      page with no source; copy: false when the page is drawn as a picture but links to it
                                      must still work). One copier per source: shared parts are stored once.
       .prepare()                     await it before the first page: finds the pictures only a left-out page shows.
       .page(k)                       copies slot k, adds it to `out` and returns the PDFPage. Calling it again for the
                                      same slot replaces the page (a retry).
       .blank(k, [w, h])              adds an empty page in slot k's place.
       .target(src, index)            the new page of a source page, or null.
       .own(page)                     call before drawing on a page: its font and picture lists become its own.
       .behind(page)                  moves what was drawn on the page so far under what the page shows.
       .copier(src)                   the source's copier, for other parts of it (form resources).
     LE.pdfCopy.subset(src, indexes)   a new document of these pages: links, bookmarks, title and labels kept.
     LE.pdfCopy.combine([{ src, indexes, name }])   the same from several files, each file's bookmarks under its name.
     LE.pdfCopy.carryForms / carryOutline / carryLabels / carryLayers, .infoText(src), .outlineOf(src), .setOutline(doc, nodes)
     LE.pdfCopy.sweep(doc)            deletes every object nothing points to. Run it last: what is gone is gone. */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  if (LE.pdfCopy) return;

  function PL() { return global.PDFLib; }
  function N(s) { return PL().PDFName.of(s); }
  function now() { return global.performance && performance.now ? performance.now() : Date.now(); }
  function breath() { return new Promise(function (r) { setTimeout(r, 0); }); }

  /* ---------- reading a source ---------- */

  var info = new WeakMap();   /* PDFDocument -> { pages, at: Map(ref -> index), dests } */
  function infoOf(src) {
    var it = info.get(src);
    var pages = src.getPages();
    if (it && it.pages === pages) return it;
    it = { pages: pages, at: new Map(), dests: null };
    pages.forEach(function (p, i) { it.at.set(p.ref, i); });
    info.set(src, it);
    return it;
  }
  function textOf(o) {
    var P = PL();
    if (o instanceof P.PDFString || o instanceof P.PDFHexString) { try { return o.decodeText(); } catch (e) { return ''; } }
    if (o instanceof P.PDFName) return o.decodeText ? o.decodeText() : String(o).slice(1);
    return null;
  }
  /* Every named destination of a source: name -> destination array. */
  function namedDests(src) {
    var it = infoOf(src), P = PL();
    if (it.dests) return it.dests;
    var map = it.dests = new Map();
    function put(name, v) {
      if (v instanceof P.PDFDict) v = v.lookup(N('D'));
      if (name != null && v instanceof P.PDFArray && !map.has(name)) map.set(name, v);
    }
    try {
      var old = src.catalog.lookup(N('Dests'));
      if (old instanceof P.PDFDict) old.entries().forEach(function (e) { put(textOf(e[0]), old.lookup(e[0])); });
      var names = src.catalog.lookup(N('Names'));
      var root = names instanceof P.PDFDict ? names.lookup(N('Dests')) : null;
      var queue = root instanceof P.PDFDict ? [root] : [], seen = new Set();
      while (queue.length && map.size < 100000) {
        var node = queue.pop();
        if (seen.has(node)) continue;
        seen.add(node);
        var list = node.lookup(N('Names')), kids = node.lookup(N('Kids')), i;
        if (list instanceof P.PDFArray) for (i = 0; i + 1 < list.size(); i += 2) put(textOf(list.lookup(i)), list.lookup(i + 1));
        if (kids instanceof P.PDFArray) for (i = 0; i < kids.size(); i++) { var kid = kids.lookup(i); if (kid instanceof P.PDFDict) queue.push(kid); }
      }
    } catch (e) { /* a damaged name tree: those links have nowhere to go */ }
    return map;
  }
  /* Where a destination goes in its source: { index, view: [the rest of the array] } or null. */
  function resolveDest(src, dest) {
    var P = PL(), it = infoOf(src);
    if (dest instanceof P.PDFRef) dest = src.context.lookup(dest);
    if (dest instanceof P.PDFDict) dest = dest.lookup(N('D'));
    var name = textOf(dest);
    if (name != null) dest = namedDests(src).get(name);
    if (!(dest instanceof P.PDFArray) || !dest.size()) return null;
    var first = dest.get(0), index = null;
    if (first instanceof P.PDFRef) index = it.at.get(first);
    else if (first instanceof P.PDFNumber) index = first.asNumber();
    if (index == null || !it.pages[index]) return null;
    var view = [];
    for (var i = 1; i < dest.size(); i++) { var v = dest.lookup(i); view.push(v instanceof P.PDFName || v instanceof P.PDFNumber ? v : P.PDFNull); }
    return { index: index, view: view };
  }
  /* The place inside the document a link or bookmark opens: undefined when it is not that kind (a web address...). */
  function destOf(src, dict) {
    var P = PL(), dest = dict.get(N('Dest'));
    if (dest) return resolveDest(src, dest);
    var act = dict.lookup(N('A'));
    if (act instanceof P.PDFDict && String(act.lookup(N('S'))) === '/GoTo') return resolveDest(src, act.get(N('D')));
    return undefined;
  }

  /* ---------- copying ---------- */

  /* opts.at: put the pages into `out` from this place on, instead of at the end. */
  function carrier(out, slots, opts) {
    var P = PL(), ctx = out.context, at0 = opts && opts.at != null ? opts.at : null, placed = {}, onPage = {};
    var refs = slots.map(function () { return ctx.nextRef(); });
    var state = new Map();   /* source -> { uses: { index: [slots] }, passes: [] } */
    var turn = [];           /* slot -> which use of its page it is */
    slots.forEach(function (s, k) {
      if (!s || !s.src) return;
      var st = state.get(s.src);
      if (!st) state.set(s.src, st = { uses: {}, passes: [], first: k });
      var list = st.uses[s.index] = st.uses[s.index] || [];
      turn[k] = list.length;
      list.push(k);
    });

    function annotsOf(src, i) {
      var a = infoOf(src).pages[i].node.Annots(), list = [];
      for (var k = 0; a && k < a.size(); k++) list.push(a.get(k));
      return list;
    }

    /* One copier for the n-th use of a source's pages. The second use of a page gets its own marks and form fields, so
       drawing on one does not show on the other; fonts and pictures are still the ones already copied. */
    function pass(src, n) {
      var st = state.get(src), same = src === out;   /* same: a page doubled inside one document */
      if (st.passes[n] && !st.passes[n].broken) return st.passes[n];
      var it = infoOf(src);
      var copier = P.PDFObjectCopier.for(src.context, ctx), done = copier.traversedObjects;
      var kept = new Set();
      it.pages.forEach(function (p, i) {
        var use = st.uses[i], to = use ? (use[n] != null ? use[n] : use[0]) : null;
        done.set(p.ref, same ? p.ref : to == null ? P.PDFNull : refs[to]);
        if (use && use[n] != null && slots[use[n]].copy !== false) annotsOf(src, i).forEach(function (r) { kept.add(r); });
      });
      /* marks and form fields of the pages that do not come along stay behind too (a field's parent lists them all) */
      if (!same) it.pages.forEach(function (p, i) {
        var use = st.uses[i];
        if (use && use[n] != null && slots[use[n]].copy !== false) return;
        annotsOf(src, i).forEach(function (r) { if (r instanceof P.PDFRef && !kept.has(r)) done.set(r, P.PDFNull); });
      });
      (st.unseen || []).forEach(function (r) { done.set(r, P.PDFNull); });
      /* Nothing may lead out of a page into the rest of the document: a page left over from an earlier version of the file,
         the page tree, or the reading structure, which holds every page's words. */
      var byRef = copier.copyPDFIndirectObject;
      copier.copyPDFIndirectObject = function (ref) {
        if (same && !kept.has(ref)) return ref;
        if (!done.has(ref)) {
          var o = src.context.lookup(ref);
          var type = o instanceof P.PDFDict ? String(o.get(N('Type'))) : '';
          if (o instanceof P.PDFPageLeaf || type === '/Page' || type === '/Pages' || type === '/Catalog' || type === '/StructElem' || type === '/StructTreeRoot') done.set(ref, P.PDFNull);
        }
        return byRef(ref);
      };
      /* pdf-lib copies the bytes of every stream; they never change, so both documents can read the same ones. */
      var byStream = copier.copyPDFStream;
      copier.copyPDFStream = function (s) {
        if (!(s instanceof P.PDFRawStream) || done.has(s)) return byStream(s);
        var c = P.PDFRawStream.of(s.dict.clone(ctx), s.contents);
        done.set(s, c);
        s.dict.entries().forEach(function (e) { c.dict.set(e[0], copier.copy(e[1])); });
        return c;
      };
      return (st.passes[n] = { copier: copier, done: done });
    }
    /* Many programs give every page one shared list of all the pictures in the file. When some pages stay behind, the
       pictures only they show stay behind too: a deleted page's photo must not travel inside another page's list. */
    async function prepare() {
      var last = now(), list = Array.from(state.entries());
      for (var a = 0; a < list.length; a++) {
        var src = list[a][0], st = list[a][1], pages = infoOf(src).pages, left = new Set(), used = new Map(), i;
        var comes = function (i) { return (st.uses[i] || []).some(function (k) { return slots[k].copy !== false; }); };
        for (i = 0; i < pages.length; i++) if (!comes(i)) { var r = pages[i].node.Resources(); if (r) left.add(r.lookup(N('XObject'))); }
        left.delete(undefined);
        if (!left.size) continue;
        for (i = 0; i < pages.length; i++) {
          if (!comes(i)) continue;
          var res = pages[i].node.Resources(), xo = res && res.lookup(N('XObject'));
          if (!(xo instanceof P.PDFDict) || !left.has(xo)) continue;
          var names = used.get(xo);
          if (names === undefined) used.set(xo, names = new Set());
          if (!names) continue;
          if (!drawnNames(pages[i].node.Contents(), xo, names)) used.set(xo, null);   /* unreadable: leave the list whole */
          if (now() - last > 40) { await breath(); last = now(); }
        }
        st.unseen = [];
        used.forEach(function (names, xo) {
          if (names) xo.entries().forEach(function (e) { if (!names.has(e[0]) && e[1] instanceof P.PDFRef) st.unseen.push(e[1]); });
        });
        used.forEach(function (names, xo) { if (names) st.unseen = st.unseen.filter(function (r) { return !xo.entries().some(function (e) { return e[1] === r && names.has(e[0]); }); }); });
      }
    }
    function drawnNames(content, xo, names) {
      try {
        var parts = content instanceof P.PDFArray ? content.asArray().map(function (r) { return content.context.lookup(r); }) : [content];
        parts.forEach(function (c) {
          if (!c) return;
          var bytes = c instanceof P.PDFRawStream ? P.decodePDFRawStream(c).decode() : c.getContents(), text = '';
          for (var i = 0; i < bytes.length; i += 8192) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
          (text.match(/\/[^\s<>\[\]()\/%{}]+(?=\s+Do\b)/g) || []).forEach(function (m) {
            var name = N(m.slice(1));
            if (names.has(name)) return;
            names.add(name);
            var o = xo.lookup(name);   /* a form without a list of its own reads this one */
            if (o instanceof P.PDFRawStream && String(o.dict.lookup(N('Subtype'))) === '/Form' && !o.dict.lookup(N('Resources'))) { if (!drawnNames(o, xo, names)) throw new Error('unreadable'); }
          });
        });
        return true;
      } catch (e) { return false; }
    }
    function shareParts(src, i, from, to) {
      var res = infoOf(src).pages[i].node.Resources();
      if (!(res instanceof P.PDFDict)) return;
      function share(r) { if (r instanceof P.PDFRef && from.done.has(r) && !to.done.has(r)) to.done.set(r, from.done.get(r)); }
      var c = infoOf(src).pages[i].node.Contents();   /* what is written on the page never changes; only the list of parts does */
      if (c instanceof P.PDFArray) c.asArray().forEach(share); else share(infoOf(src).pages[i].node.get(N('Contents')));
      res.entries().forEach(function (e) {
        var group = res.lookup(e[0]);
        if (!(group instanceof P.PDFDict)) return;
        group.entries().forEach(function (x) { share(x[1]); });
      });
    }

    function add(k, page) {
      ctx.assign(refs[k], page.node);
      var i = placed[k];
      if (i != null) out.removePage(i); else i = placed[k] = at0 == null ? out.getPageCount() : at0 + k;
      out.insertPage(i, page);
      return page;
    }
    function page(k) {
      var s = slots[k], src = s.src, it = infoOf(src), n = turn[k];
      var ps = pass(src, n);
      if (n && src !== out && state.get(src).passes[0]) shareParts(src, s.index, state.get(src).passes[0], ps);
      /* links whose page is gone are not copied at all */
      var direct = new Set();
      annotsOf(src, s.index).forEach(function (r, at) {
        var a = r instanceof P.PDFRef ? src.context.lookup(r) : r;
        if (!(a instanceof P.PDFDict) || String(a.lookup(N('Subtype'))) !== '/Link') return;
        var to = destOf(src, a);
        if (to === undefined || (to && target(src, to.index, n))) return;
        if (r instanceof P.PDFRef) ps.done.set(r, P.PDFNull); else direct.add(at);
      });
      var leaf;
      try { leaf = ps.copier.copy(it.pages[s.index].node); } catch (e) { ps.broken = true; throw e; }
      leaf.delete(N('B'));   /* article threads: they run through other pages */
      /* the page's own lists, never shared with another page: drawing on the page adds to them */
      var c = leaf.Contents();
      if (c instanceof P.PDFArray) leaf.set(N('Contents'), c.clone(ctx));
      var annots = leaf.Annots();
      if (annots) {
        var list = [];
        for (var i = 0; i < annots.size(); i++) {
          var r = annots.get(i), a = ctx.lookup(r);
          if (!(a instanceof P.PDFDict) || direct.has(i)) continue;
          if (String(a.lookup(N('Subtype'))) === '/Link') fixLink(src, a, annotsOf(src, s.index)[i], n);
          list.push(r);
        }
        if (list.length) leaf.set(N('Annots'), ctx.obj(list)); else leaf.delete(N('Annots'));
      }
      return add(k, P.PDFPage.of(leaf, refs[k], out));
    }
    function own(page) {
      if (page._leOwn) return;
      page._leOwn = true;
      var res = page.node.Resources();
      if (!(res instanceof P.PDFDict)) return;
      res = res.clone(ctx);
      ['Font', 'XObject', 'ExtGState'].forEach(function (k) { var d = res.lookup(N(k)); if (d instanceof P.PDFDict) res.set(N(k), d.clone(ctx)); });
      page.node.set(N('Resources'), res);
    }
    function behind(page) {
      var c = page.node.Contents();
      if (!(c instanceof P.PDFArray) || !page.contentStreamRef) return;
      var list = c.asArray().filter(function (r) { return r !== page.contentStreamRef; });
      page.node.set(N('Contents'), ctx.obj([page.contentStreamRef].concat(list)));
      page.resetPosition();   /* what is drawn next gets a part of its own, on top */
    }
    /* A copied link says where it goes by page, not by a name the new file does not have. */
    function fixLink(src, a, was, n) {
      var orig = was instanceof P.PDFRef ? src.context.lookup(was) : was;
      if (!(orig instanceof P.PDFDict)) return;
      var to = destOf(src, orig);
      if (!to) return;
      var ref = target(src, to.index, n);
      if (!ref) return;
      var dest = ctx.obj([ref].concat(to.view));
      if (orig.get(N('Dest'))) { a.set(N('Dest'), dest); return; }
      var act = a.lookup(N('A'));
      if (act instanceof P.PDFDict) { act.set(N('D'), dest); act.delete(N('SD')); }
    }
    function target(src, index, n) {
      var st = state.get(src), use = st && st.uses[index];
      if (!use) return null;
      return refs[n != null && use[n] != null ? use[n] : use[0]];
    }
    return {
      slots: slots,
      refs: refs,
      prepare: prepare,
      page: page,
      own: own,
      behind: behind,
      blank: function (k, size) {
        var leaf = P.PDFPageLeaf.withContextAndParent(ctx, P.PDFRef.of(-1));
        var pg = P.PDFPage.of(leaf, refs[k], out);
        pg.setSize(size[0], size[1]);
        return add(k, pg);
      },
      target: function (src, index) { return target(src, index); },
      copier: function (src) { return pass(src, 0).copier; },
      sources: function () { return Array.from(state.keys()); }
    };
  }

  /* A field whose boxes were on a page that is gone leaves with its value. `root` is a top field of the new document;
     answers false when nothing of it is left. */
  function pruneField(ctx, root) {
    var P = PL(), seen = new Set();
    function walk(ref) {
      var f = ctx.lookup(ref);
      if (!(f instanceof P.PDFDict) || seen.has(f)) return false;
      seen.add(f);
      var kids = f.lookup(N('Kids'));
      if (!(kids instanceof P.PDFArray)) return true;
      var keep = [];
      for (var i = 0; i < kids.size(); i++) { var k = kids.get(i); if (walk(k)) keep.push(k); }
      if (!keep.length) return false;
      if (keep.length !== kids.size()) f.set(N('Kids'), ctx.obj(keep));
      return true;
    }
    return walk(root);
  }

  /* Form fields survive a rebuild. Copying a page copies its boxes and their fields but not the document's list of fields
     (AcroForm), so without this a fillable PDF that was reordered or merged came out with dead boxes. The fields go into
     the list of the new document, with the fonts their sources name for typed answers. */
  function carryForms(out, car) {
    var P = PL(), ctx = out.context, roots = [], seen = {}, had = null;
    try {
      had = out.catalog.lookupMaybe(N('AcroForm'), P.PDFDict);
      var hadList = had && had.lookup(N('Fields'));
      if (hadList instanceof P.PDFArray) hadList.asArray().forEach(function (r) { seen[r.toString()] = 1; });
    } catch (e) { had = null; }
    out.getPages().forEach(function (pg) {
      var annots = pg.node.Annots();
      if (!annots) return;
      for (var i = 0; i < annots.size(); i++) {
        var ref = annots.get(i), a = ctx.lookup(ref);
        if (!(a instanceof P.PDFDict) || String(a.get(N('Subtype'))) !== '/Widget') continue;
        var curRef = ref, cur = a, guard = 0;
        while (guard++ < 32) {
          var par = cur.get(N('Parent'));
          if (!(par instanceof P.PDFRef)) break;
          var pd = ctx.lookup(par);
          if (!(pd instanceof P.PDFDict)) break;
          curRef = par; cur = pd;
        }
        if (!(curRef instanceof P.PDFRef) || (!cur.get(N('T')) && !cur.get(N('FT')))) continue;
        var k = curRef.toString();
        if (seen[k]) continue;
        seen[k] = 1;
        roots.push(curRef);
      }
    });
    if (!roots.length) return 0;
    var acro = out.catalog.getOrCreateAcroForm(), dr = had && had.lookupMaybe(N('DR'), P.PDFDict), da = had && had.get(N('DA'));
    roots.forEach(function (r) { if (pruneField(ctx, r)) acro.addField(r); });
    car.sources().forEach(function (src) {
      var af = src === out ? null : src.catalog.lookupMaybe(N('AcroForm'), P.PDFDict);
      if (!af) return;
      if (!da && af.get(N('DA'))) da = car.copier(src).copy(af.get(N('DA')));
      var sdr = af.lookupMaybe(N('DR'), P.PDFDict);
      if (!sdr) return;
      var copied = car.copier(src).copy(sdr);
      if (!dr) { dr = copied; return; }
      var fonts = copied.lookupMaybe(N('Font'), P.PDFDict), mine = dr.lookupMaybe(N('Font'), P.PDFDict);
      if (fonts && mine) fonts.entries().forEach(function (e) { if (!mine.has(e[0])) mine.set(e[0], e[1]); });
      else if (fonts && !mine) dr.set(N('Font'), fonts);
    });
    if (dr) acro.dict.set(N('DR'), dr);
    if (da) acro.dict.set(N('DA'), da);
    return roots.length;
  }

  /* ---------- what nothing points to ---------- */

  function eachRef(P, obj, fn) {
    if (!obj) return;
    if (obj instanceof P.PDFRef) { fn(obj); return; }
    if (obj instanceof P.PDFDict) { obj.entries().forEach(function (kv) { eachRef(P, kv[1], fn); }); return; }
    if (obj instanceof P.PDFArray) { for (var i = 0; i < obj.size(); i++) eachRef(P, obj.get(i), fn); return; }
    if (obj.dict instanceof P.PDFDict) eachRef(P, obj.dict, fn);
  }
  /* `lib`: another build of pdf-lib (the encryption one) when the document is its own. Answers how many objects went. */
  async function sweep(doc, lib) {
    var P = lib || PL(), ctx = doc.context, reach = new Set(), queue = [], last = now(), n = 0;
    function visit(r) { if (!reach.has(r.tag)) { reach.add(r.tag); queue.push(r); } }
    ['Root', 'Info', 'Encrypt'].forEach(function (k) { eachRef(P, ctx.trailerInfo[k], visit); });
    while (queue.length) {
      eachRef(P, ctx.lookup(queue.pop()), visit);
      if (++n % 200 === 0 && now() - last > 40) { await breath(); last = now(); }
    }
    var dropped = 0;
    ctx.enumerateIndirectObjects().forEach(function (pair) { if (!reach.has(pair[0].tag)) { ctx.delete(pair[0]); dropped++; } });
    return dropped;
  }

  /* ---------- bookmarks ---------- */

  /* The bookmarks of a source: [{ title, index (page, null when it opens none), view, uri, open, color, flags, kids }] */
  function outlineOf(src) {
    var P = PL(), count = 0, seen = new Set();
    function level(parent, depth) {
      var list = [], ref = parent.get(N('First'));
      while (ref && count < 20000 && depth < 40) {
        var it = src.context.lookup(ref);
        if (!(it instanceof P.PDFDict) || seen.has(it)) break;
        seen.add(it);
        count++;
        var to = null, act = null, n = it.lookup(N('Count')), c = it.lookup(N('C')), f = it.lookup(N('F'));
        try { to = destOf(src, it); act = it.lookup(N('A')); } catch (e) { to = null; }
        list.push({
          dict: it,
          title: textOf(it.lookup(N('Title'))) || '',
          index: to ? to.index : null,
          lost: to === null,   /* it had a place in the document that does not exist */
          view: to ? to.view : null,
          uri: act instanceof P.PDFDict && String(act.lookup(N('S'))) === '/URI' ? textOf(act.lookup(N('URI'))) : null,
          open: n instanceof P.PDFNumber ? n.asNumber() > 0 : true,
          color: c instanceof P.PDFArray && c.size() === 3 ? [0, 1, 2].map(function (i) { var v = c.lookup(i); return v instanceof P.PDFNumber ? v.asNumber() : 0; }) : null,
          flags: f instanceof P.PDFNumber ? f.asNumber() : 0,
          kids: level(it, depth + 1)
        });
        ref = it.get(N('Next'));
      }
      return list;
    }
    try {
      var root = src.catalog.lookup(N('Outlines'));
      return root instanceof P.PDFDict ? level(root, 0) : [];
    } catch (e) { return []; }
  }
  /* Writes bookmarks: nodes = [{ title, page: PDFPage | ref: PDFRef, view, uri, open, color, flags, children }].
     max: the longest title. Answers how many there are. */
  function setOutline(doc, nodes, max) {
    var lib = PL(), ctx = doc.context;
    if (!nodes || !nodes.length) return 0;
    var count = 0;
    function title(s) { s = String(s == null || s === '' ? 'Untitled' : s); return max && s.length > max ? s.slice(0, max - 1) + '…' : s; }
    function build(list, parentRef) {
      var refs = list.map(function () { return ctx.nextRef(); });
      var visible = list.length;
      list.forEach(function (n, i) {
        count++;
        var dict = ctx.obj({ Title: lib.PDFHexString.fromText(title(n.title)), Parent: parentRef });
        var to = n.ref || (n.page && n.page.ref);
        if (to) dict.set(N('Dest'), ctx.obj([to].concat(n.view && n.view.length ? n.view : [N('Fit')])));
        else if (n.uri) dict.set(N('A'), ctx.obj({ S: 'URI', URI: lib.PDFString.of(String(n.uri).replace(/([\\()])/g, '\\$1')) }));
        if (n.color) dict.set(N('C'), ctx.obj(n.color));
        if (n.flags) dict.set(N('F'), lib.PDFNumber.of(n.flags));
        if (i > 0) dict.set(N('Prev'), refs[i - 1]);
        if (i < list.length - 1) dict.set(N('Next'), refs[i + 1]);
        if (n.children && n.children.length) {
          var sub = build(n.children, refs[i]);
          dict.set(N('First'), sub.first);
          dict.set(N('Last'), sub.last);
          dict.set(N('Count'), lib.PDFNumber.of(n.open === false ? -sub.visible : sub.visible));
          if (n.open !== false) visible += sub.visible;
        }
        ctx.assign(refs[i], dict);
      });
      return { first: refs[0], last: refs[refs.length - 1], visible: visible };
    }
    var root = ctx.nextRef();
    var top = build(nodes, root);
    ctx.assign(root, ctx.obj({ Type: 'Outlines', First: top.first, Last: top.last, Count: lib.PDFNumber.of(top.visible) }));
    doc.catalog.set(N('Outlines'), root);
    doc.catalog.set(N('PageMode'), N('UseOutlines'));
    return count;
  }
  /* The bookmarks of the pages that came along. One whose page is gone leaves; what was under it moves up. With several
     files that have bookmarks, each file's are under its name. nameOf(src) gives the name; rename(title, slot) may answer
     another title. */
  function carriedNodes(car, rename) {
    var groups = [];
    car.sources().forEach(function (src) {
      function level(list) {
        var nodes = [];
        list.forEach(function (o) {
          var kids = level(o.kids);
          var ref = o.index == null ? null : car.target(src, o.index);
          var title = rename ? rename(o.title, ref ? car.refs.indexOf(ref) : -1) : o.title;
          if (ref) nodes.push({ title: title, ref: ref, view: o.view, open: o.open, color: o.color, flags: o.flags, children: kids });
          else if (o.uri || (!o.lost && o.index == null && (kids.length || !o.kids.length))) nodes.push({ title: title, uri: o.uri, open: o.open, color: o.color, flags: o.flags, children: kids });
          else nodes = nodes.concat(kids);
        });
        return nodes;
      }
      var nodes = level(outlineOf(src));
      if (nodes.length) groups.push({ src: src, nodes: nodes });
    });
    return groups;
  }
  function carryOutline(out, car, opts) {
    opts = opts || {};
    var groups = carriedNodes(car, opts.rename);
    if (!groups.length) return 0;
    if (groups.length === 1) return setOutline(out, groups[0].nodes);
    return setOutline(out, groups.map(function (g) {
      var first = 0;
      while (first < car.slots.length && !(car.slots[first] && car.slots[first].src === g.src)) first++;
      return { title: (opts.nameOf && opts.nameOf(g.src)) || 'Document', ref: car.refs[first], open: true, children: g.nodes };
    }));
  }

  /* ---------- page labels, title, author ---------- */

  /* The number a reader shows for each page (i, ii, 1, 2, A-1...), kept when every page comes from one file. */
  function carryLabels(out, car) {
    var P = PL(), srcs = car.sources(), ctx = out.context;
    if (srcs.length !== 1) return false;
    var src = srcs[0], root = src.catalog.lookup(N('PageLabels'));
    if (!(root instanceof P.PDFDict)) return false;
    var starts = [], queue = [root], guard = 0;
    while (queue.length && guard++ < 5000) {
      var node = queue.shift(), nums = node.lookup(N('Nums')), kids = node.lookup(N('Kids')), i;
      if (nums instanceof P.PDFArray) for (i = 0; i + 1 < nums.size(); i += 2) { var at = nums.lookup(i), d = nums.lookup(i + 1); if (at instanceof P.PDFNumber && d instanceof P.PDFDict) starts.push([at.asNumber(), d]); }
      if (kids instanceof P.PDFArray) for (i = 0; i < kids.size(); i++) { var kd = kids.lookup(i); if (kd instanceof P.PDFDict) queue.push(kd); }
    }
    if (!starts.length) return false;
    starts.sort(function (a, b) { return a[0] - b[0]; });
    var list = [], prev = null;
    car.slots.forEach(function (s, k) {
      var cur = { style: '/D', prefix: '', n: k + 1 };
      if (s && s.src) {
        var hit = null;
        starts.forEach(function (x) { if (x[0] <= s.index) hit = x; });
        if (hit) {
          var st = hit[1].lookup(N('St')), sty = hit[1].lookup(N('S'));
          cur = { style: sty ? String(sty) : '', prefix: textOf(hit[1].lookup(N('P'))) || '', n: (st instanceof P.PDFNumber ? st.asNumber() : 1) + s.index - hit[0] };
        } else cur.n = s.index + 1;
      }
      if (!prev || prev.style !== cur.style || prev.prefix !== cur.prefix || (cur.style && prev.n + 1 !== cur.n)) {
        var dict = ctx.obj({});
        if (cur.style) dict.set(N('S'), N(cur.style.slice(1)));
        if (cur.prefix) dict.set(N('P'), P.PDFHexString.fromText(cur.prefix));
        if (cur.style && cur.n !== 1) dict.set(N('St'), P.PDFNumber.of(cur.n));
        list.push(k, dict);
      }
      prev = cur;
    });
    out.catalog.set(N('PageLabels'), ctx.obj({ Nums: list }));
    return true;
  }
  /* Layers (drawings with parts switched off) and how the file opens. Without this a hidden layer shows in the copy. */
  function carryLayers(out, car) {
    car.sources().some(function (src) {
      var oc = src.catalog.get(N('OCProperties'));
      if (oc) out.catalog.set(N('OCProperties'), car.copier(src).copy(oc));
      return !!oc;
    });
    var first = car.sources()[0];
    if (!first) return;
    ['ViewerPreferences', 'PageLayout'].forEach(function (k) {
      var v = first.catalog.get(N(k));
      if (v && !out.catalog.get(N(k))) out.catalog.set(N(k), car.copier(first).copy(v));
    });
  }
  /* Title, author, subject and keywords of a source, as text (only the ones it has), and its language. */
  function infoText(src) {
    var P = PL(), o = {}, d = src.context.lookup(src.context.trailerInfo.Info);
    if (d instanceof P.PDFDict) [['title', 'Title'], ['author', 'Author'], ['subject', 'Subject'], ['keywords', 'Keywords']].forEach(function (k) {
      var v = textOf(d.lookup(N(k[1])));
      if (v) o[k[0]] = v;
    });
    var lang = textOf(src.catalog.lookup(N('Lang')));
    if (lang) o.lang = lang;
    return o;
  }
  function setLang(out, lang) { if (lang) out.catalog.set(N('Lang'), PL().PDFHexString.fromText(String(lang))); }

  /* ---------- redaction: what must not survive in a bookmark or a title ---------- */

  var SMALL = /^(the|and|for|with|from|this|that|are|was|not|you|your|all|any|has|have|its|our|page|pages|chapter|part|section)$/;
  function wordsOf(s) {
    return String(s || '').toLowerCase().split(/[\s.,;:!?()[\]{}"'“”‘’<>|/\\–—-]+/).filter(function (w) {
      return !SMALL.test(w) && (w.length > 2 || /\d\d|[^\u0000-\u024f]{2}/.test(w));
    });
  }
  /* The words of a pdf.js page under `rects` (page points, as the page is seen in `viewport`): { words, text }; text is
     false on a page without any text (a scan), where nobody can tell what was covered. */
  async function coveredWords(page, viewport, rects) {
    var got = {}, content = await page.getTextContent(), any = false;
    content.items.forEach(function (it) {
      if (!it.str || !it.str.trim()) return;
      any = true;
      var t = it.transform, len = Math.hypot(t[0], t[1]) || 1, n = it.str.length;
      function at(along, up) { return viewport.convertToViewportPoint(t[4] + t[0] / len * along - t[1] / len * up, t[5] + t[1] / len * along + t[0] / len * up); }
      var h = it.height || len, first = -1, last = -1;
      for (var i = 0; i < n; i++) {
        var a = at(it.width * i / n, -h * 0.25), b = at(it.width * (i + 1) / n, h);
        var x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
        if (rects.some(function (r) { return x1 > r.x && x0 < r.x + r.w && y1 > r.y && y0 < r.y + r.h; })) { if (first < 0) first = i; last = i; }
      }
      if (first < 0) return;
      while (first > 0 && !/\s/.test(it.str.charAt(first - 1))) first--;
      while (last < n - 1 && !/\s/.test(it.str.charAt(last + 1))) last++;
      wordsOf(it.str.slice(first, last + 1)).forEach(function (w) { got[w] = 1; });
    });
    return { words: got, text: any };
  }
  function hasWord(s, words) { return wordsOf(s).some(function (w) { return Object.prototype.hasOwnProperty.call(words, w); }); }

  /* A new document made of these pages, in this order, with what belongs to them. parts: [{ src, indexes (all when left
     out), name }]; the title, author and language are the first file's. */
  async function combine(parts) {
    var P = PL(), out = await P.PDFDocument.create(), last = now(), slots = [];
    parts.forEach(function (p) { (p.indexes || p.src.getPageIndices()).forEach(function (i) { slots.push({ src: p.src, index: i }); }); });
    var car = carrier(out, slots);
    await car.prepare();
    for (var k = 0; k < slots.length; k++) {
      car.page(k);
      if (now() - last > 50) { await breath(); last = now(); }
    }
    carryForms(out, car);
    carryLayers(out, car);
    carryOutline(out, car, { nameOf: function (src) { return (parts.filter(function (p) { return p.src === src; })[0] || {}).name; } });
    carryLabels(out, car);
    var meta = infoText(parts[0].src);
    if (meta.title) out.setTitle(meta.title);
    if (meta.author) out.setAuthor(meta.author);
    if (meta.subject) out.setSubject(meta.subject);
    if (meta.keywords) out.setKeywords([meta.keywords]);
    setLang(out, meta.lang);
    out.setCreator('JustEdit');
    out.setProducer('JustEdit');
    await sweep(out);
    return out;
  }
  function subset(src, indexes) { return combine([{ src: src, indexes: indexes }]); }

  /* All pages of `other` into `doc` from place `at` on. */
  async function join(doc, other, at) {
    var car = carrier(doc, other.getPageIndices().map(function (i) { return { src: other, index: i }; }), { at: at }), last = now();
    var before = doc.getPages().map(function (p) { return p.ref; }), mine = outlineOf(doc);
    for (var k = 0; k < car.slots.length; k++) {
      car.page(k);
      if (now() - last > 50) { await breath(); last = now(); }
    }
    carryForms(doc, car);
    var added = carriedNodes(car);
    if (added.length) setOutline(doc, (function base(list) {
      return list.map(function (n) { return Object.assign({}, n, { ref: n.index == null ? null : before[n.index], children: base(n.kids) }); });
    })(mine).concat(added[0].nodes));
    await sweep(doc);
  }

  /* ---------- pictures as they are ---------- */

  /* What a JPEG says about itself: { w, h, bits, parts (colour channels), turn (EXIF, 1 = upright), icc: [profile pieces] } */
  function jpegInfo(b) {
    if (!b || b[0] !== 0xff || b[1] !== 0xd8) return null;
    var out = { w: 0, h: 0, bits: 8, parts: 0, turn: 1, icc: [] }, i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      var m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3], at = i + 4;
      if (m === 0xff) { i++; continue; }
      if (m === 0xda || len < 2) break;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        if (m > 0xc2) return null;   /* kinds that PDF readers do not promise to show */
        out.bits = b[at]; out.h = (b[at + 1] << 8) | b[at + 2]; out.w = (b[at + 3] << 8) | b[at + 4]; out.parts = b[at + 5];
      } else if (m === 0xe1 && b[at] === 0x45 && b[at + 1] === 0x78 && b[at + 2] === 0x69 && b[at + 3] === 0x66) {
        try {
          var dv = new DataView(b.buffer, b.byteOffset + at + 6, len - 8), le = dv.getUint8(0) === 0x49, ifd = dv.getUint32(4, le);
          for (var k = 0, n = dv.getUint16(ifd, le); k < n; k++) if (dv.getUint16(ifd + 2 + k * 12, le) === 0x112) out.turn = dv.getUint16(ifd + 10 + k * 12, le) || 1;
        } catch (e) { /* broken notes: taken as upright, as the browser does */ }
      } else if (m === 0xe2 && String.fromCharCode.apply(null, b.subarray(at, at + 11)) === 'ICC_PROFILE') out.icc[b[at + 12] - 1] = b.subarray(at + 14, i + 2 + len);
      i += 2 + len;
    }
    return out.w && out.h ? out : null;
  }
  function pngInfo(b) {
    if (!b || b.length < 45 || b[0] !== 0x89 || b[1] !== 0x50) return null;
    var dv = new DataView(b.buffer, b.byteOffset, b.byteLength), out = { w: dv.getUint32(16), h: dv.getUint32(20), bits: b[24], type: b[25], woven: b[28], data: [], palette: null, odd: false }, i = 8, srgb = false, tint = false;
    while (i + 12 <= b.length) {
      var len = dv.getUint32(i), name = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]), body = b.subarray(i + 8, i + 8 + len);
      if (name === 'IDAT') out.data.push(body);
      else if (name === 'PLTE') out.palette = body;
      else if (name === 'tRNS' || name === 'iCCP') out.odd = true;   /* see-through colours or a colour profile: the browser reads those */
      else if (name === 'sRGB') srgb = true;
      else if (name === 'gAMA') tint = tint || Math.abs(dv.getUint32(i + 8) - 45455) > 50;
      else if (name === 'cHRM') tint = tint || dv.getUint32(i + 16) !== 64000;
      else if (name === 'IEND') { out.odd = out.odd || (tint && !srgb); return out; }
      i += 12 + len;
    }
    return null;
  }
  /* The picture inside a JPEG, bit for bit, without its notes: where and when a photo was taken, the camera, a second picture
     behind the first. Null when the file does not end as it should. */
  function bareJpeg(b) {
    var parts = [b.subarray(0, 2)], i = 2;
    while (i + 3 < b.length) {
      if (b[i] !== 0xff) return null;
      var m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0xd9) { parts.push(b.subarray(i, i + 2)); return join8(parts); }
      var end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
      if (m === 0xda) {   /* the pixels: up to the next marker that is not part of them */
        for (;;) {
          end = b.indexOf(0xff, end);
          if (end < 0 || end + 1 >= b.length) return null;
          var next = b[end + 1];
          if (next === 0 || (next >= 0xd0 && next <= 0xd7)) end += 2; else break;
        }
      }
      if (!((m >= 0xe1 && m <= 0xed) || m === 0xef || m === 0xfe)) parts.push(b.subarray(i, end));
      if (end + 1 < b.length && m === 0xda && b[end + 1] === 0xd9) { parts.push(b.subarray(end, end + 2)); return join8(parts); }
      i = end;
    }
    return null;
  }
  /* A JPEG or PNG put into the PDF without drawing it again: { ref, w, h }, or null when it has to be drawn (a photo stored
     turned, print colours, a see-through PNG...). */
  function rawPicture(doc, b) {
    var P = PL(), ctx = doc.context, dict = { Type: 'XObject', Subtype: 'Image' }, body, j = jpegInfo(b), g = j ? null : pngInfo(b);
    if (j) {
      if (j.turn > 1 || j.bits !== 8 || (j.parts !== 3 && j.parts !== 1)) return null;
      var plain = j.parts === 3 ? 'DeviceRGB' : 'DeviceGray', pieces = j.icc.filter(Boolean);
      dict.ColorSpace = plain;
      if (j.parts === 3 && pieces.length && pieces.length === j.icc.length) dict.ColorSpace = ctx.obj(['ICCBased', ctx.register(ctx.flateStream(join8(pieces), { N: 3, Alternate: plain }))]);
      dict.Filter = 'DCTDecode'; dict.BitsPerComponent = 8; body = bareJpeg(b);
      if (!body) return null;
    } else if (g) {
      if (g.odd || g.woven || !g.data.length || (g.type !== 0 && g.type !== 2 && !(g.type === 3 && g.palette))) return null;
      dict.ColorSpace = g.type === 2 ? 'DeviceRGB' : g.type === 0 ? 'DeviceGray' : ctx.obj(['Indexed', 'DeviceRGB', g.palette.length / 3 - 1, P.PDFHexString.of(Array.from(g.palette, function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join(''))]);
      dict.Filter = 'FlateDecode'; dict.BitsPerComponent = g.bits; body = join8(g.data);
      dict.DecodeParms = { Predictor: 15, Colors: g.type === 2 ? 3 : 1, BitsPerComponent: g.bits, Columns: g.w };
    } else return null;
    dict.Width = (j || g).w; dict.Height = (j || g).h;
    return { ref: ctx.register(P.PDFRawStream.of(ctx.obj(dict), body)), w: dict.Width, h: dict.Height };
  }
  /* A see-through PNG (what a canvas saves) put in without drawing it: { ref, w, h }, or null. PDF keeps colours and
     see-through apart, and a PNG's row filters work on each channel by itself, so every row is only dealt into two piles; the
     browser unpacks and packs them off the page's thread. An alpha that is solid everywhere is left out. */
  async function clearPng(doc, b, stop) {
    var g = pngInfo(b), P = PL(), ctx = doc.context;
    if (!g || g.odd || g.woven || g.type !== 6 || g.bits !== 8 || typeof DecompressionStream !== 'function' || typeof CompressionStream !== 'function') return null;
    var inn = new Blob(g.data).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    var colour = packer(), clear = packer(), W = g.w, row = W * 4 + 1, held = null, y = 0, solid = true, last = now();
    try {
      for (;;) {
        if (stop) stop();
        var got = await inn.read();
        if (got.done) break;
        var data = held && held.length ? join8([held, got.value]) : got.value, rows = Math.min(Math.floor(data.length / row), g.h - y), at = 0;
        while (rows > 0) {
          var n = Math.min(rows, Math.max(1, Math.floor(200000 / W))), rgb = new Uint8Array(n * (W * 3 + 1)), alpha = new Uint8Array(n * (W + 1)), r = 0, a = 0;
          for (var k = 0; k < n; k++, y++) {
            var kind = data[at++];
            rgb[r++] = alpha[a++] = kind;
            /* what a solid row looks like once filtered: its first pixel, then the others */
            var first = kind === 0 || kind === 1 || !y ? 255 : kind === 3 ? 128 : 0, rest = kind === 0 || (kind === 2 && !y) ? 255 : kind === 3 && !y ? 128 : 0;
            for (var x = 0; x < W; x++, at += 4) {
              rgb[r++] = data[at]; rgb[r++] = data[at + 1]; rgb[r++] = data[at + 2];
              var v = alpha[a++] = data[at + 3];
              if (v !== (x ? rest : first)) solid = false;
            }
          }
          rows -= n;
          await Promise.all([colour.put(rgb), clear.put(alpha)]);
          if (now() - last > 40) { if (stop) stop(); await breath(); last = now(); }
        }
        held = data.slice(at);
      }
      if (y !== g.h) throw new Error('short');
      var piles = await Promise.all([colour.end(), clear.end()]);
    } catch (e) {
      try { inn.cancel().catch(function () {}); } catch (x) {}
      colour.drop(); clear.drop();
      if (e && e.cancelled) throw e;
      return null;
    }
    function image(space, parts, body, mask) {
      var dict = { Type: 'XObject', Subtype: 'Image', Width: W, Height: g.h, ColorSpace: space, BitsPerComponent: 8, Filter: 'FlateDecode', DecodeParms: { Predictor: 15, Colors: parts, BitsPerComponent: 8, Columns: W } };
      if (mask) dict.SMask = mask;
      return ctx.register(P.PDFRawStream.of(ctx.obj(dict), body));
    }
    return { ref: image('DeviceRGB', 3, piles[0], solid ? null : image('DeviceGray', 1, piles[1])), w: W, h: g.h };
  }
  function packer() {
    var z = new CompressionStream('deflate'), w = z.writable.getWriter(), out = new Response(z.readable).arrayBuffer();
    out.catch(function () {});
    return {
      put: function (x) { return w.write(x); },
      end: function () { return w.close().then(function () { return out; }).then(function (b) { return new Uint8Array(b); }); },
      drop: function () { try { w.abort().catch(function () {}); } catch (e) {} }
    };
  }
  function join8(list) {
    if (list.length === 1) return list[0];
    var out = new Uint8Array(list.reduce(function (n, x) { return n + x.length; }, 0)), at = 0;
    list.forEach(function (x) { out.set(x, at); at += x.length; });
    return out;
  }

  LE.pdfCopy = {
    rawPicture: rawPicture,
    clearPng: clearPng,
    jpegInfo: jpegInfo,
    pngInfo: pngInfo,
    join: join,
    carrier: carrier,
    combine: combine,
    subset: subset,
    sweep: sweep,
    carryForms: carryForms,
    carryLayers: carryLayers,
    outlineOf: outlineOf,
    setOutline: setOutline,
    carryOutline: carryOutline,
    carryLabels: carryLabels,
    infoText: infoText,
    coveredWords: coveredWords,
    hasWord: hasWord,
    setLang: setLang
  };
})(typeof window !== 'undefined' ? window : globalThis);
