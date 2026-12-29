"""Makes the Chinese font files used in the PDFs (fonts/cjk-*.ttf, see pdfcjk.js) from Noto Sans SC.
Licence: SIL Open Font License 1.1, fonts/OFL.txt. Only needed again when the fonts must change.

  pip install fonttools
  npm pack @expo-google-fonts/noto-sans-sc@0.4.4     -> 400Regular/*.ttf as SRC/n.ttf, 700Bold/*.ttf as SRC/b.ttf
  npm pack @fontsource/noto-sans-sc@6.0.1            -> 400.css as SRC/400.css (says which characters are common)
  python tools/pdf_fonts.py SRC fonts
Then raise ?v= of the font files in pdfcjk.js.
"""
import os,re,sys
from fontTools.ttLib import TTFont
from fontTools import subset
SRC,OUT=sys.argv[1],sys.argv[2]
f=TTFont(SRC+'/n.ttf',lazy=True); C={c for c in f.getBestCmap() if c<0x10000 and not 0xe000<=c<0xf900}
css=open(SRC+'/400.css').read().replace('\n',' '); common=set()
for m in re.finditer(r'url\(\./files/noto-sans-sc-([^)]*?)-400[^{}]*?unicode-range:\s*([^;}]+)',css):
    if m[1].startswith('extra'): continue
    for p in m[2].split(','):
        a,_,b=p.strip()[2:].partition('-'); common|=set(range(int(a,16),int(b or a,16)+1))
def dec(h,l,e):
    try:
        s=bytes([h,l]).decode(e); return ord(s) if len(s)==1 else 0
    except Exception: return 0
for h in range(0xa1,0xff):
    for l in range(0xa1,0xff): common.add(dec(h,l,'gb2312'))
for h in range(0xa1,0xc9):
    for l in [*range(0x40,0x7f),*range(0xa1,0xff)]: common.add(dec(h,l,'big5'))
common|={*range(0x20,0x7f),*range(0xa0,0x250),*range(0x370,0x530),*range(0x1e00,0x1f00),*range(0x2000,0x2800),*range(0x3000,0x3400),*range(0xff00,0xfff0)}
common&=C
print('all',len(C),'everyday',len(common))
def make(src,chars,out):
    o=subset.Options(); o.layout_features=[]; o.hinting=False; o.notdef_outline=True; o.glyph_names=False; o.name_IDs=[0,1,2,3,4,5,6,13,14]; o.drop_tables+=['BASE','GDEF','GPOS','GSUB','STAT','vhea','vmtx','gasp','prep']; o.legacy_cmap=False; o.symbol_cmap=False; o.recalc_bounds=False
    t=subset.load_font(src,o); s=subset.Subsetter(o); s.populate(unicodes=chars); s.subset(t)
    t['cmap'].tables=[x for x in t['cmap'].tables if x.format==4][:1]
    t['post'].formatType=3.0
    t.save(out); print(out,len(t.getGlyphOrder()),'glyphs',os.path.getsize(out))
make(SRC+'/n.ttf',common,OUT+'/cjk-regular.ttf'); make(SRC+'/b.ttf',common,OUT+'/cjk-bold.ttf')
make(SRC+'/n.ttf',C,OUT+'/cjk-rare.ttf')
