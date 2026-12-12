from PIL import Image,ImageDraw
from pathlib import Path
import sys
args=sys.argv[1:]
if len(args)==0:args=['0','150','300','450','600','750','870']
w=720;h=w*9//16
img=Image.new('RGB',(w*2,(h+4)*((len(args)+1)//2)),'white')
for i,n in enumerate(args):
    im=Image.open(f'build/frames/{int(n):04}.png' if n.isdigit() else n).resize((w,h),Image.Resampling.LANCZOS)
    img.paste(im,((i%2)*w,(i//2)*(h+4)))
img.save('build/proof.jpg',quality=94)
