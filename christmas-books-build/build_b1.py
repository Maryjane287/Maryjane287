import json, random, html, os
from PIL import Image, ImageFilter, ImageDraw
os.chdir(os.path.expanduser('~/xmas'))
T=json.load(open('b1text.json'))
os.makedirs('b1big',exist_ok=True)
def big(name):
    src=f'b1/b1-{name}.jpg'; dst=f'b1big/{name}.jpg'
    if os.path.exists(src) and not os.path.exists(dst):
        im=Image.open(src).convert('RGB').resize((2625,2625),Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=2,percent=60,threshold=2))
        im.save(dst,quality=92)
    return dst if os.path.exists(src) else None
def crop_circle(name,cx,cy,r,out):
    im=Image.open(f'b1/b1-{name}.jpg').convert('RGB').crop((cx-r,cy-r,cx+r,cy+r)).resize((400,400))
    m=Image.new('L',(400,400),0); ImageDraw.Draw(m).ellipse((0,0,399,399),fill=255)
    o=Image.new('RGBA',(400,400)); o.paste(im,(0,0),m); o.save(out)
crop_circle('cover',490,430,130,'b1big/icon_juniper.png')
crop_circle('cover',745,715,110,'b1big/icon_bean.png')
def fmt(t):
    out=[]
    for line in t.split('\n'):
        line=line.strip()
        if not line: out.append('<div class="gap"></div>'); continue
        if line.startswith('*') and line.endswith('*'):
            out.append(f'<div class="letter">{html.escape(line.strip("*"))}</div>')
        else: out.append(f'<p>{html.escape(line)}</p>')
    return '\n'.join(out)
# maze
def maze_svg(n=11,cell=56,seed=7):
    random.seed(seed); W=n*cell
    walls={(x,y):{'N','S','E','W'} for x in range(n) for y in range(n)}
    st=[(0,0)]; seen={(0,0)}
    D={'N':(0,-1,'S'),'S':(0,1,'N'),'E':(1,0,'W'),'W':(-1,0,'E')}
    while st:
        x,y=st[-1]; opts=[(d,x+dx,y+dy,o) for d,(dx,dy,o) in D.items() if 0<=x+dx<n and 0<=y+dy<n and (x+dx,y+dy) not in seen]
        if not opts: st.pop(); continue
        d,nx,ny,o=random.choice(opts); walls[(x,y)].discard(d); walls[(nx,ny)].discard(o); seen.add((nx,ny)); st.append((nx,ny))
    walls[(0,0)].discard('W'); walls[(n-1,n-1)].discard('E')
    L=[]
    for (x,y),ws in walls.items():
        X,Y=x*cell,y*cell
        if 'N' in ws: L.append((X,Y,X+cell,Y))
        if 'W' in ws: L.append((X,Y,X,Y+cell))
        if 'S' in ws and y==n-1: L.append((X,Y+cell,X+cell,Y+cell))
        if 'E' in ws and x==n-1: L.append((X+cell,Y,X+cell,Y+cell))
    s=''.join(f'<line x1="{a}" y1="{b}" x2="{c}" y2="{d}"/>' for a,b,c,d in L)
    return f'<svg viewBox="-8 -8 {W+16} {W+16}" width="5.2in" height="5.2in"><g stroke="#7a2e1f" stroke-width="7" stroke-linecap="round">{s}</g></svg>'
pages=[]
def page(inner,cls='',bg=None):
    style=f'background-image:url({bg});' if bg else ''
    pages.append(f'<section class="page {cls}" style="{style}">{inner}</section>')
cov=big('cover')
page(f'''<div class="titlewrap"><img class="titleimg" src="{cov}"><h1>Juniper's<br>Christmas School</h1><div class="series">A Fernwhistle Tale</div><div class="author">Grace &amp; Loannes</div></div>''','titlepage')
page('''<div class="copy"><p class="ded">For every big sister and big brother<br>who teaches the little ones everything.</p>
<p>Juniper's Christmas School<br>A Fernwhistle Tale</p><p>Text and illustrations copyright &copy; 2026 Grace and Loannes Ltd.<br>All rights reserved. No part of this book may be reproduced without written permission from the publisher.</p><p>First edition 2026</p></div>''','plain')
for i in range(1,19):
    img=big(f'p{i:02d}')
    txt=fmt(T[str(i)])
    if img: page(f'<div class="txt">{txt}</div>','story',img)
    else: page(f'<div class="txt">{txt}</div><div class="missing">Picture coming soon</div>','story placeholder')
page(f'''<div class="end"><img class="endimg" src="b1big/icon_juniper.png"><h2>The End</h2><p>Who will <b>you</b> teach about Christmas?</p></div>''','plain')
page('''<div class="act"><h2>Juniper's Christmas School<br>Activity Pages</h2><p class="lead">Time for some homework. The fun kind!</p><ul class="toc"><li>Story questions</li><li>Teach the Baby Christmas</li><li>Christmas maze</li><li>Spot the difference</li><li>Colouring pages</li><li>Draw your family</li></ul></div>''','plain act-cover')
page('''<div class="act"><h2>Story Questions</h2><ol class="qs">
<li>What did Juniper ask Santa in her very first letter?</li>
<li>What did Juniper use as a stocking for Baby Bean?</li>
<li>What happened when they tried to pull the cracker?</li>
<li>What was the only thing that stopped Bean crying?</li>
<li>Why do you think Juniper crossed out her letter?</li>
<li>Who got Bean's very first smile?</li>
<li>If you had a Christmas School, what would you teach?</li></ol></div>''','plain')
items=['How to hang a stocking','How to pull a cracker','A Christmas song','How to spot Santa in the sky','How to wave at the snow','How to give a big gentle hug','How to say "Merry Christmas!"','My own idea: ____________']
page('<div class="act"><h2>Teach the Baby Christmas</h2><p class="lead">Do you know a baby or a little one? Tick off each lesson you teach them!</p><ul class="check">'+''.join(f'<li><span class="box"></span>{html.escape(x)}</li>' for x in items)+'</ul></div>','plain')
page(f'''<div class="act"><h2>Christmas Maze</h2><p class="lead">Help Juniper find her way to Baby Bean.</p><div class="mazewrap"><img class="micon mstart" src="b1big/icon_juniper.png">{maze_svg()}<img class="micon mend" src="b1big/icon_bean.png"></div></div>''','plain')
page('<div class="act spot"><h2>Spot the Difference</h2><p class="lead">Christmas morning! Can you find 5 differences between the two pictures?</p><img class="spotimg" src="b1/spot_a.jpg"><img class="spotimg" src="b1/spot_b.jpg"></div>','plain')
page('<div class="col"><h2>Colour Me In!</h2><img class="colimg" src="b1/b1-col1.jpg"></div>','plain colpage')
page('<div class="col"><h2>Colour Me In!</h2><img class="colimg" src="b1/b1-col2.jpg"></div>','plain colpage')
page('<div class="act"><h2>My Family at Christmas</h2><p class="lead">Draw everyone in your family. Don\'t forget the baby (or the cat)!</p><div class="frame"></div></div>','plain')
page('<div class="act"><h2>Answers</h2><p class="lead">Story questions: 1. To take the baby back, or borrow him until January. 2. One of his tiny socks. 3. Bean sneezed! 4. Juniper singing Jingle Bells. 6. Juniper.</p><p class="lead">Spot the difference: the big stocking, the chocolate coin, a bauble on the tree, a bow on a present, and Juniper&#39;s hair bobble.</p><img class="ansimg" src="b1/spot_ans.jpg"></div>','plain')
page('<div class="act"><h2>More Fernwhistle Tales</h2><p class="lead">Look out for <b>Two Santas and a Dog Called Meatball</b>, a funny, cosy Christmas story about moving house, a very big dog, and a dad who will do anything for his boy.</p></div>','plain')
while len(pages)%2: page('','plain')
css=open('b1.css').read()
open('book1.html','w').write(f'<!doctype html><html><head><meta charset="utf-8"><style>{css}</style></head><body>{"".join(pages)}</body></html>')
print('pages',len(pages))
