# 把 /tmp/ic/*.png 拼成一張 assets/icons.webp（6 欄，每格 144 像素）
import glob, json, sys
from PIL import Image
f = sorted(glob.glob('/tmp/ic/*.png')); n = len(f); C = 6; S = 144; R = (n + C - 1) // C; im = Image.new('RGBA', (C * S, R * S))
for i, p in enumerate(f): im.paste(Image.open(p), ((i % C) * S, (i // C) * S))
im.save(sys.argv[1] + '/assets/icons.webp', quality=88, method=6); bg = Image.new('RGB', im.size, (110, 140, 120)); bg.paste(im, (0, 0), im); bg.save('/tmp/icons.jpg'); print(n, im.size, [p.split('_')[-1][:-4] for p in f])
