"""Puts the three calligraphy fonts into the app, from dist/ (run build.py first; run this again after
tools/typefoundry/build_all.py or build_display.py, which rewrite the shared list without them):

  assets/fonts/originals/<slug>/          woff2, woff, family.json, LICENSE
  assets/data/fonts-originals.json        entries with "set": "calligraphy" are replaced, the rest is left alone
  assets/js/le-fonts-originals.js         the same entries in the list of the first block (ORIGINALS)
  fonts/index.html                        the cards between the calligraphy markers

Then: node scripts/font-name-pics.js, the build, and node tests/run.js fonts."""
import html
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'typefoundry'))
SET_ID = 'calligraphy'
SLUGS = ('swanloop', 'quillmere', 'ravenpsalm')
# The app's font styles are sans, serif, display, handwriting and mono.
CATEGORY = {'swanloop': 'handwriting', 'quillmere': 'handwriting', 'ravenpsalm': 'display'}
KEYS = ('family', 'slug', 'source', 'version', 'set', 'intent', 'collection', 'genre', 'feel', 'tags', 'categories',
        'description', 'sample', 'uses', 'category', 'weights', 'italic', 'styles', 'license', 'files', 'bytes')
COMPACT = ('family', 'slug', 'intent', 'feel', 'description', 'category', 'weights', 'files', 'tags', 'categories', 'genre', 'sample')


def read(*p):
    with open(os.path.join(ROOT, *p), encoding='utf-8', newline='') as f:
        return f.read()


def write(text, *p):
    with open(os.path.join(ROOT, *p), 'w', encoding='utf-8', newline='') as f:
        f.write(text)


def main():
    fams = []
    for s in SLUGS:
        src, dst = os.path.join(HERE, 'dist', s), os.path.join(ROOT, 'assets', 'fonts', 'originals', s)
        os.makedirs(dst, exist_ok=True)
        for n in (s + '-400.woff2', s + '-400.woff', 'LICENSE'):
            shutil.copyfile(os.path.join(src, n), os.path.join(dst, n))
        with open(os.path.join(src, 'family.json'), encoding='utf-8') as f:
            m = json.load(f)
        m['set'] = SET_ID
        m['collection'] = 'JustEdit originals'
        m['category'] = CATEGORY[s]
        m['styles'] = [{'key': '400', 'style': 'Regular', 'weight': 400, 'italic': False}]
        with open(os.path.join(dst, 'family.json'), 'w', encoding='utf-8', newline='\n') as f:
            f.write(json.dumps(m, indent=1, ensure_ascii=False) + '\n')
        fams.append({k: m[k] for k in KEYS})

    path = ('assets', 'data', 'fonts-originals.json')
    text = read(*path)
    data = json.loads(text)
    data['families'] = [f for f in data['families'] if f.get('set') != SET_ID] + fams
    out = json.dumps(data, indent=1, ensure_ascii=False) + '\n'
    write(out.replace('\n', '\r\n') if '\r\n' in text else out, *path)

    path = ('assets', 'js', 'le-fonts-originals.js')
    text = read(*path)
    m = re.search(r'var ORIGINALS = (\[.*?\]);(?=\s*/\* END originals manifest)', text, re.S)
    rows = [f for f in json.loads(m.group(1)) if f['slug'] not in SLUGS] + [{k: f[k] for k in COMPACT} for f in fams]
    write(text[:m.start(1)] + json.dumps(rows, separators=(',', ':'), ensure_ascii=False) + text[m.end(1):], *path)

    import page
    path = ('fonts', 'index.html')
    text = read(*path)
    a, b, after = '<!-- BEGIN originals calligraphy -->', '<!-- END originals calligraphy -->', '<!-- END originals set-2 -->'
    if a not in text:
        k = text.index(after) + len(after)
        text = text[:k] + '\n' + a + '\n' + b + text[k:]
    cards = ''.join(page.card(dict(f, name=f['family'], intent='display')) for f in fams)
    body = ('        <section class="fo-group" id="calligraphy" aria-labelledby="fo-calligraphy">\n'
            '          <div class="fo-group-head"><p class="eyebrow">Calligraphy</p><h2 id="fo-calligraphy">%s</h2><p>%s</p></div>\n'
            '          <ul class="fo-grid">\n%s          </ul>\n        </section>\n'
            % (html.escape('Three hands, drawn as pen strokes.'),
               html.escape('A pointed-pen copperplate for weddings and names, a broad-nib italic for menus and poems, and a blackletter '
                           'for diplomas and labels.'), cards))
    i, j = text.index(a) + len(a), text.index(b)
    write(text[:i] + '\n' + body + text[j:], *path)
    print('Installed ' + ', '.join(f['family'] for f in fams) + ': %d originals' % len(data['families']))


if __name__ == '__main__':
    main()
