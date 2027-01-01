"""Original seven-glyph bitmap-style display face. Rebuild via fontTools."""
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
glyphs={
'B':['11111110','11111111','11000111','11000111','11111110','11111111','11000111','11000111','11111111','11111110'],
'L':['1110000']*8+['1111111']*2,
'A':['00111100','00111100','01111110','01100110','01100110','11100111','11111111','11111111','11000011','11000011'],
'C':['00111110','01111111','11100001','11100000','11100000','11100000','11100000','11100001','01111111','00111110'],
'K':['11100111','11100111','11101110','11111100','11111000','11111100','11101110','11100111','11100111','11100011'],
'O':['00111100','01111110']+['11100111']*6+['01111110','00111100'],
'X':['111000111','111000111','011101110','001111100','000111000','000111000','001111100','011101110','111000111','111000111']}
fb=FontBuilder(1000,isTTF=True)
fb.setupGlyphOrder(['.notdef',*glyphs])
fb.setupCharacterMap({ord(c):c for c in glyphs})
g={'.notdef':TTGlyphPen(None).glyph()}
m={'.notdef':(800,0)}
for c,rows in glyphs.items():
 pen=TTGlyphPen(None)
 for i,row in enumerate(rows):
  for j,on in enumerate(row):
   if on=='0':continue
   x,y=j*100,800-i*100
   pen.moveTo((x,y));pen.lineTo((x,y+100));pen.lineTo((x+100,y+100));pen.lineTo((x+100,y));pen.closePath()
 g[c]=pen.glyph()
 m[c]=(len(row)*100+63,0)
fb.setupGlyf(g);fb.setupHorizontalMetrics(m);fb.setupHorizontalHeader(ascent=900,descent=-100)
fb.setupNameTable(dict(familyName='Blackbox Pixel',styleName='Regular',psName='BlackboxPixel'))
fb.setupOS2(sTypoAscender=900,sTypoDescender=-100,usWinAscent=900,usWinDescent=100)
fb.setupPost();fb.font.flavor='woff';fb.save('src/assets/wordmark.woff')
