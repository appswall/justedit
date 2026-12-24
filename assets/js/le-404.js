/* The "Page not found" page: reads the words in the address that was tried (/compress-jpg/) and offers up to four tools for
   them, found with the site's own search (IT.findApps, assets/js/le-find.js). Nothing is sent anywhere. */
(function () {
  'use strict';
  var box = document.getElementById('nf-near'), list = document.getElementById('nf-list');
  if (!box || !list || !window.IT || !IT.findApps) return;
  var words = '';
  try { words = decodeURIComponent(location.pathname); } catch (e) { words = location.pathname; }
  words = words.replace(/\.[a-z]{2,5}$/i, '').replace(/(^|\/)(index|404)(?=\/|$)/gi, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 80);
  if (words.length < 3) return;
  IT.findApps().then(function (ix) {
    var r = window.LEFind.search(ix, words, { limit: 30 });
    r.items.filter(function (e) { return e.kind !== 'guide' && e.kind !== 'feature' && !/^https?:/.test(e.href); }).slice(0, 4).forEach(function (e) {
      var a = document.createElement('a'), t = document.createElement('span'), h = document.createElement('h3'), p = document.createElement('p');
      a.className = 'tool-card'; a.href = '/' + e.href; h.textContent = e.name; p.textContent = e.desc;
      t.appendChild(h); t.appendChild(p); a.appendChild(t); list.appendChild(a);
    });
    box.hidden = !list.children.length;
  }).catch(function () { /* the fixed list below stays */ });
})();
