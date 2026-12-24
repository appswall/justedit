/* JustEdit: downloads for assistants (module "agentexport", loaded the first time one is asked for).

     LE.agentExport.motion(c, docs, { format: 'gif' | 'mp4', size, loop, animate, signal, onProgress })  → the finished film
     LE.agentExport.fit(draw, { format, maxBytes, quality })                                             → a picture under a file size
     LE.agentExport.bytes('300 KB')                                                                      → 300000
     LE.agentExport.choices()                                                                            → what can move (catalog "animations")

   Browser agent mode (LEAgent.export) and the command line's page (tools/le-cli/lib/page-adapter.js) both call it, so an
   answer is the same in both. Errors carry { code, path } and say what to ask for instead. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var SIZE = { small: 's', medium: 'm', full: 'l', s: 's', m: 'm', l: 'l', large: 'l' };
  /* An operation that works on this very page: its front text, or its front layer. */
  function example(d) {
    var l = (d.layers || []).filter(function (x) { return x.visible !== false && !x.groupId && x.type !== 'adjust'; }).reverse();
    l = l.filter(function (x) { return x.type === 'text'; })[0] || l[0];
    return l ? '{"op":"update","id":"' + l.id + '","set":{"anim":{"in":"rise"}}}' : '{"op":"add","layer":{"id":"title","type":"text","text":"Hello","x":"center","y":"center","w":"80%","anim":{"in":"rise"}}}';
  }
  function fail(code, path, message) { return Object.assign(new Error(message), { code: code, path: path }); }
  function r2(v) { return Math.round(v * 100) / 100; }
  function size(b) { return b >= 1e6 ? Math.ceil(b / 1e5) / 10 + ' MB' : Math.ceil(b / 1e3) + ' KB'; }

  function bytes(v) {
    var m = /^\s*(\d+(?:\.\d+)?)\s*(b|bytes|kb|k|mb|m)?\s*$/i.exec(String(v)), n = m ? Number(m[1]) * (/^k/i.test(m[2] || '') ? 1e3 : /^m/i.test(m[2] || '') ? 1e6 : 1) : 0;
    if (!(n >= 1000)) throw fail('invalid', '/maxBytes', 'maxBytes is the largest file in bytes, 1000 or more: 300000, "300 KB" or "2 MB".');
    return Math.floor(n);
  }
  /* The format to use with maxBytes: JPG when none was asked for. Only JPG and WebP can be made to fit. */
  function fitFormat(f) {
    if (!f) return 'jpeg';
    if (f === 'jpg') f = 'jpeg';
    if (f !== 'jpeg' && f !== 'webp') throw fail('invalid', '/maxBytes', 'maxBytes works with jpeg or webp, not ' + String(f).slice(0, 8) + '. Leave the format out for a JPG.');
    return f;
  }
  function fit(draw, o) {
    return LE.modules.need('sizeencode').then(function () {
      var type = o.format === 'webp' ? 'image/webp' : 'image/jpeg';
      return window.LESize.fitPage(draw, { bytes: o.maxBytes, type: type, quality: o.quality || 0.92 });
    }).then(function (r) {
      if (!r.under || r.blob.size > o.maxBytes) throw fail('too-large', '/maxBytes', 'maxBytes ' + o.maxBytes + ' is too small for this page. The smallest it gets is about ' + size(r.blob.size) + ' (' + r.w + ' x ' + r.h + '): ask for maxBytes ' + Math.ceil(r.blob.size / 1000) * 1000 + ' or more.');
      return { blob: r.blob, width: r.w, height: r.h, quality: r2(r.q), format: r.blob.type === 'image/webp' ? 'webp' : 'jpeg' };
    });
  }

  function animate() { return LE.modules.need('animate').then(function () { return window.LEStudioAnimate; }); }
  /* exact: the caller asked for this page size (sizes), so an MP4 is made at it (short side up to 1080) unless "size" says otherwise. A film that is
     smaller than its page (a GIF, or size "small") says so in "note", and is named by its true size. */
  function motion(c, docs, o) {
    var page = docs[0] || {};
    if (o.exact && o.size == null && o.format !== 'gif') o = Object.assign({}, o, { size: 'full' });
    var gif = o.format === 'gif', z = SIZE[String(o.size == null ? 'medium' : o.size).toLowerCase()], loop = 0;
    if (!z) return Promise.reject(fail('invalid', '/size', 'size is "small", "medium" (the default) or "full".'));
    if (o.loop === false || o.loop === 'once') loop = 1;   /* the encoder's word for once */
    else if (o.loop != null && o.loop !== true && o.loop !== 'forever') {
      loop = Number(o.loop);
      if (!(loop >= 0 && loop <= 1000)) return Promise.reject(fail('invalid', '/loop', 'loop is true (again and again, the default), false (play once) or how many times a GIF plays.'));
    }
    return animate().then(function (A) {
      if (o.animate != null && A.styles.indexOf(o.animate) < 0) throw fail('invalid', '/animate', 'animate is a page style: ' + A.styles.join(', ') + '.');
      if (o.animate != null) docs = docs.map(function (d) { return A.moves(d) ? d : A.withStyle(d, o.animate); });
      if (!docs.some(A.moves)) throw fail('invalid', '/format', 'Nothing on this page moves yet, so there is no film to make. Ask again with animate: "rise" (--animate rise on the command line; the design is not changed), or give a layer an entrance first: ' + example(docs[0]) + '. The catalogue "animations" lists the entrances and page styles.');
      return A.ready().then(function () {
        if (!gif && !A.formats().some(function (f) { return f.label === 'MP4'; })) throw fail('mp4-unavailable', '/format', 'This browser cannot write MP4 video. Use format "gif", or open the design in Chrome, Edge or Safari.');
        var job = { docs: docs, size: z, loop: loop, container: 'mp4', format: gif ? 'gif' : 'video', signal: o.signal, onProgress: o.onProgress };
        return gif ? A.gif(c, job) : A.video(c, job);
      }).then(function (r) {
        if (!gif && r.ext !== 'mp4') throw fail('mp4-unavailable', '/format', 'This browser could not write MP4 video here. Use format "gif".');
        var out = { blob: r.blob, mime: r.mime, format: r.ext, width: r.width, height: r.height, length: r2(r.duration), frames: r.frames || r.frameCount || undefined };
        if (o.exact && (Math.abs(r.width - page.width) > 2 || Math.abs(r.height - page.height) > 2)) out.note = 'The ' + (gif ? 'GIF' : 'film') + ' for ' + page.width + 'x' + page.height + ' is ' + r.width + 'x' + r.height + (z === 'l' ? ', the largest it can be made here.' + (gif ? ' An MP4 can be larger.' : '') : '. For a larger one, size "full" (--size full).');
        return out;
      });
    });
  }
  function choices() {
    return animate().then(function (A) {
      return A.list.entrances.map(function (x) { return { id: x.id, name: x.name, kind: 'entrance', example: { op: 'update', id: 'title', set: { anim: { in: x.id, delay: 0.3, dur: x.dur } } } }; })
        .concat(A.list.styles.map(function (x) { return { id: x.id, name: x.name, kind: 'page style', use: 'format gif or mp4 with animate: "' + x.id + '"' }; }));
    });
  }
  LE.agentExport = { motion: motion, fit: fit, fitFormat: fitFormat, bytes: bytes, choices: choices };
})();
