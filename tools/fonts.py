# 介面字型：只留遊戲用到的字。python3 tools/fonts.py <fontsource 資料夾> → assets/ui-700.woff2、ui-900.woff2（Chiron GoRound TC，OFL）
import sys, re, os, io, glob, tempfile
from fontTools.ttLib import TTFont
from fontTools import subset, merge
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); base = sys.argv[1] + '/chiron-goround-tc/'
txt = open(root + '/index.html').read() + open(root + '/css/ui.css').read() + ''.join(open(f).read() for f in glob.glob(root + '/js/*.js'))
txt = re.sub(r'//.*', '', txt); need = set(map(ord, txt)) | set(range(32, 127)) | set(map(ord, '，。、！？：；「」（）・…—～')); need = {c for c in need if c >= 32}
for w in (700, 900):
    parts, got = [], set(); css = open(base + f'{w}.css').read(); tmp = tempfile.mkdtemp()
    for m in re.finditer(r'url\(\./files/([^)]+?\.woff2)\)[^}]*?unicode-range:\s*([^;}]+)', css):
        rs = []
        for r in m[2].split(','):
            a = r.strip()[2:].split('-'); rs.append((int(a[0].replace('?', '0'), 16), int((a[1] if len(a) > 1 else a[0]).replace('?', 'F'), 16)))
        want = {c for c in need - got if any(a <= c <= b for a, b in rs)}
        if not want: continue
        f = TTFont(base + 'files/' + m[1]); have = want & set(f.getBestCmap())
        if not have: continue
        o = subset.Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; o.name_IDs = [1, 2]; o.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'BASE', 'vhea', 'vmtx', 'VORG', 'STAT', 'DSIG']
        s = subset.Subsetter(o); s.populate(unicodes=have); s.subset(f); f.flavor = None; p = f'{tmp}/{len(parts)}.ttf'; f.save(p); parts.append(p); got |= have
    f = merge.Merger().merge(parts) if len(parts) > 1 else TTFont(parts[0]); f.flavor = 'woff2'; out = f'{root}/assets/ui-{w}.woff2'; f.save(out)
    print(w, len(parts), '個分檔', len(got), '字', os.path.getsize(out) // 1024, 'KB', '缺：' + ''.join(chr(c) for c in sorted(need - got))[:60])
