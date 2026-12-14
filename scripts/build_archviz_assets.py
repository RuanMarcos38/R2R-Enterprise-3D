#!/usr/bin/env python3
"""Rebuild R2R photographic façade and floor photographs from licensed user reference.

This operation performs 2D compositing and does NOT create a 3D mesh.
The user-supplied reference is deliberately kept separate from the backend.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageEnhance
import sys

def make_assets(source, target="public/archviz"):
    original=Image.open(source).convert("RGB")
    if original.width!=1152 or original.height!=890:
        raise ValueError("Reference should be 1152 x 890 pixels; cannot safely crop other dimensions")
    out=original.copy()
    # Restore sky obscured by the legacy operational overlay, using sampled sky.
    base=original.getpixel((180,188))
    for y in range(6,183):
        limit=875 if y<119 else 282
        right=original.getpixel((1030,y))
        left=tuple(int(c+(y-180)*(-.075 if j<2 else -.06)) for j,c in enumerate(base))
        for x in range(5,limit):
            t=min(1,max(0,x/1030))
            fill=[max(0,min(255,int(left[j]*(1-t)+right[j]*t))) for j in range(3)]
            alpha=min(1,max(0,(limit-x)/16))*(min(1,max(0,(182-y)/18)) if y>164 else 1)
            old=original.getpixel((x,y))
            out.putpixel((x,y),tuple(int(alpha*fill[j]+(1-alpha)*old[j]) for j in range(3)))
    # Original reference put Trading on floor 5; user requires CEO on floor 5.
    src={"trading":(121,253),"ceo":(255,382),"bronze":(384,505),
         "strategy":(509,624),"marketing":(628,744)}
    order=["ceo","trading","bronze","strategy","marketing"]
    positions=[(119,252),(255,382),(384,505),(509,624),(628,744)]
    x1,x2=280,869
    for name,(y1,y2) in zip(order,positions):
        a,b=src[name]
        strip=original.crop((x1,a,x2,b)).resize((x2-x1,y2-y1),Image.Resampling.LANCZOS)
        out.paste(strip,(x1,y1))
    draw=ImageDraw.Draw(out)
    try:
        font=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",12)
    except OSError:
        font=ImageFont.load_default()
    titles=["PRESIDÊNCIA DIGITAL — CEO","MESA DE TRADING B3 & FOREX",
            "R&R BRONZEAMENTO","R&R ESTRATÉGIA & PERFORMANCE","R2R MARKETING DIGITAL"]
    for i,title in enumerate(titles):
        y=[137,286,396,517,641][i]
        draw.rectangle((435,y-12,749,y+11),fill=(33,43,52))
        bounds=draw.textbbox((0,0),title,font=font)
        draw.text((593-(bounds[2]-bounds[0])/2,y-8),title,font=font,fill=(240,243,244))
    for label,y in [("05",168),("04",302)]:
        draw.rectangle((312,y-14,339,y+11),fill=(72,98,109))
        draw.text((317,y-10),label,font=font,fill=(236,241,242))
    out=ImageEnhance.Contrast(out).enhance(1.075)
    out=ImageEnhance.Sharpness(out).enhance(1.14)
    target=Path(target);target.mkdir(parents=True,exist_ok=True)
    out.save(target/"fachada.webp","WEBP",quality=91,method=6)
    for floor,(start,end) in zip(range(5,0,-1),positions):
        photo=out.crop((x1+8,start,x2-4,end)).resize((1340,290),Image.Resampling.LANCZOS)
        photo.save(target/f"piso_{floor}.webp","WEBP",quality=90,method=6)
    for p in target.glob("*.webp"):
        print(f"{p} ({p.stat().st_size} bytes)")

if __name__=="__main__":
    if len(sys.argv)!=3:raise SystemExit("Usage: python scripts/build_archviz_assets.py source.png output_dir")
    make_assets(sys.argv[1],sys.argv[2])
