"""Turns the pictures from tools/site_shots.js into the web images used by the marketing pages (img/site).
   python3 tools/site_img.py <folder with the .png shots>"""
import os, sys
from PIL import Image
S, O = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'img', 'site')
os.makedirs(O, exist_ok=True)
def go(k, out, w, box=None, q=80):
    im = Image.open(os.path.join(S, k + '.png')).convert('RGB')
    if box: im = im.crop(tuple(int(b * 2) for b in box))
    im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(os.path.join(O, out + '.webp'), quality=q, method=6)
for k in ['dashboard', 'sales', 'payroll', 'leave', 'stock', 'bank', 'pl', 'statfiles', 'bs', 'multi', 'firm', 'fcal', 'fmonth', 'consol']:
    go(k, k, 1440)
go('einv', 'einv', 1440, (240, 230, 1200, 830))
# phones get a readable part of the screen instead of the whole screen made tiny
part = {'dashboard': (236, 70), 'sales': (236, 70), 'einv': (250, 320), 'payroll': (236, 70), 'leave': (236, 70), 'stock': (236, 70), 'bank': (236, 70), 'pl': (236, 70), 'statfiles': (236, 70), 'bs': (236, 70), 'multi': (0, 0)}
for k, (x, y) in part.items(): go(k, k + '-s', 900, (x, y, x + 720, y + 560))
for k in ['firm', 'fcal', 'fmonth', 'consol']: t = 0 if k in ('firm', 'fmonth') else 90; go(k, k + '-s', 900, (246, t, 1046, t + 620))
for k in ['m-dashboard', 'm-sales', 'm-leave']: go(k, k, 780)
