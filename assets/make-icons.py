#!/usr/bin/env python3
"""สร้างไอคอนเว็บใน docs/ จาก assets/logo-source.jpg (ต้องมี Pillow)

ใช้: python3 assets/make-icons.py
- ตัดเฉพาะกรอบสี่เหลี่ยมมุมมนของภาพ (ไม่เอาพื้นหลังเบลอ) แล้วทำมุมโปร่งใส
- favicon.ico / favicon-32.png / icon-192.png / icon-512.png : มุมมนโปร่งใส
- apple-touch-icon.png : เต็มพื้นสีเข้ม ไม่โปร่งใส (iOS ใส่มุมมนให้เอง)
- icon-maskable-192/512.png : สำหรับ Android (ไอคอนปรับรูปทรงได้) เต็มพื้นสี โลโก้อยู่ในโซนปลอดภัยตรงกลาง 72%
ถ้าเปลี่ยนภาพต้นฉบับ ให้ปรับ BOX / RADIUS ให้ตรงกับกรอบในภาพใหม่
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'assets' / 'logo-source.jpg', ROOT / 'docs'
BOX = (191, 192, 833, 834)   # กรอบไอคอนในภาพต้นฉบับ (ถอยเข้าจากเส้นขอบทอง 2px กันขอบเบลอ)
RADIUS = 95                  # รัศมีมุมของกรอบในภาพต้นฉบับ (px)

def rounded_master():
    im = Image.open(SRC).convert('RGB').crop(BOX)
    w, h = im.size
    k = 4  # วาดมาสก์ใหญ่ 4 เท่าแล้วย่อ เพื่อให้ขอบมุมเนียน
    m = Image.new('L', (w * k, h * k), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w * k - 1, h * k - 1), radius=RADIUS * k, fill=255)
    out = im.convert('RGBA'); out.putalpha(m.resize((w, h), Image.LANCZOS))
    return out

def apple_master():
    im = Image.open(SRC).convert('RGB').crop(BOX)
    inset = round(im.size[0] * 0.06)  # ตัดขอบนอกออกให้เหลือแต่พื้นเข้ม ไม่ให้เห็นมุมโค้ง/พื้นหลัง
    return im.crop((inset, inset, im.size[0] - inset, im.size[1] - inset))

OUT.mkdir(exist_ok=True)
m = rounded_master()
for name, size in (('icon-512.png', 512), ('icon-192.png', 192), ('favicon-32.png', 32)):
    m.resize((size, size), Image.LANCZOS).save(OUT / name, optimize=True)
m.save(OUT / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
apple_master().resize((180, 180), Image.LANCZOS).save(OUT / 'apple-touch-icon.png', optimize=True)
def maskable(size):
    # Android อาจตัดขอบเป็นวงกลม/สี่เหลี่ยมมน: พื้นเต็มผืนต้องเป็นสีเดียวกับภาพ จึงใช้ภาพเดียวกันขยายเต็มแล้วเบลอ
    # แล้ววางโลโก้ตรงกลางในโซนปลอดภัย (~74%) ขอบเกลี่ยให้กลืนกับพื้น ไม่เห็นรอยต่อ
    from PIL import ImageFilter
    mm = apple_master().convert('RGB')
    base = mm.resize((size, size), Image.LANCZOS).filter(ImageFilter.GaussianBlur(size / 6))
    inner = round(size * 0.74)
    fg = mm.resize((inner, inner), Image.LANCZOS)
    mask = Image.new('L', (inner, inner), 0)
    f = round(inner * 0.06)
    ImageDraw.Draw(mask).rectangle((f, f, inner - f, inner - f), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(f / 1.5))
    base.paste(fg, ((size - inner) // 2, (size - inner) // 2), mask)
    return base
for size in (192, 512):
    maskable(size).save(OUT / f'icon-maskable-{size}.png', optimize=True)
print('สร้างไอคอนใน', OUT)
