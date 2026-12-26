# 把中文字轉成方塊用的點陣：python3 tools/glyphs.py <fontsource 資料夾> → tools/glyphs.json
# 像素字：Fusion Pixel 12px（OFL）；標題大字：Chiron GoRound TC（OFL）
import sys, os, json, io, re
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont
base = sys.argv[1]
SMALL = '家和萬事興平安即是福風調雨順颱天守春車庫前請勿停車泡麵電'
TITLE = '颱風天守家'
maps = {}
def load(css, wt, ch, size):                                   # 從 CSS 的 unicode-range 找出是哪個分檔
    key = (css, wt)
    if key not in maps:
        maps[key] = []; t = open(css).read()
        for m in re.finditer(r'url\(\./files/([^)]+?\.woff2)\)[^}]*?unicode-range:\s*([^;}]+)', t):
            rs = []
            for r in m[2].split(','):
                a = r.strip()[2:].split('-'); rs.append((int(a[0].replace('?', '0'), 16), int((a[1] if len(a) > 1 else a[0]).replace('?', 'F'), 16)))
            maps[key].append((os.path.join(os.path.dirname(css), 'files', m[1]), rs))
    for f, rs in maps[key]:
        if any(a <= ord(ch) <= b for a, b in rs):
            if (f, size) not in fonts:
                t = TTFont(f); t.flavor = None; b = io.BytesIO(); t.save(b); b.seek(0); fonts[f, size] = (ImageFont.truetype(b, size), t.getBestCmap())
            if ord(ch) in fonts[f, size][1]: return fonts[f, size][0]
    raise SystemExit('缺字 ' + ch)
fonts = {}
def bits(font, ch, thr, pad=4):
    s = font.size + pad * 2; im = Image.new('L', (s * 2, s * 2)); ImageDraw.Draw(im).text((pad, pad), ch, font=font, fill=255); b = im.getbbox(); im = im.crop(b); w, h = im.size; p = im.load()
    return {'w': w, 'h': h, 'x': b[0] - pad, 'y': b[1] - pad, 'r': [''.join('#' if p[x, y] >= thr else '.' for x in range(w)) for y in range(h)]}
px = base + '/fusion-pixel-12px-proportional-tc/400.css'; go = base + '/chiron-goround-tc/900.css'
out = {'px': {}, 'title': {}}; cache = {}
for c in sorted(set(SMALL)):
    out['px'][c] = bits(load(px, 400, c, 12), c, 128)
for c in TITLE: out['title'][c] = bits(load(go, 900, c, 40), c, 120)
json.dump(out, open(os.path.join(os.path.dirname(__file__), 'glyphs.json'), 'w'), ensure_ascii=False)
for c in '風家':
    print('\n'.join(out['px'][c]['r'])); print()
print('\n'.join(out['title']['颱']['r']))
