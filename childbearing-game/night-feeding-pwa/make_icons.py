# 生成 App 图标：夜里的窗户、月亮和一盏灯。用法：python3 make_icons.py
from PIL import Image, ImageDraw, ImageFilter
S=1024
im=Image.new('RGB',(S,S),'#17141d')
glow=Image.new('RGB',(S,S),'#17141d'); ImageDraw.Draw(glow).ellipse((170,470,854,1154),fill='#7a5546')
im=Image.blend(im,glow.filter(ImageFilter.GaussianBlur(120)),.75)
d=ImageDraw.Draw(im)
d.rounded_rectangle((262,202,762,822),40,fill='#d9d2c8')
d.rectangle((300,240,724,784),fill='#1d2446')
m=Image.new('L',(S,S),0); md=ImageDraw.Draw(m); md.ellipse((400,320,620,540),fill=255); md.ellipse((470,290,680,500),fill=0)
im.paste(Image.new('RGB',(S,S),'#dde3ee'),mask=m)
d.rectangle((300,610,724,634),fill='#d9d2c8')
d.polygon([(450,660),(574,660),(614,760),(410,760)],fill='#f2b48f'); d.rectangle((504,760,520,784),fill='#c9b9a6')
for n in (192,512): im.resize((n,n),Image.LANCZOS).save(f'icon-{n}.png')
