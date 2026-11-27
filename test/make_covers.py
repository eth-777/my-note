# -*- coding: utf-8 -*-
"""生成小红书封面图（1080×1440，3:4）：3 张不同风格。

用法: python test/make_covers.py
输出: assets/cover-1.png / cover-2.png / cover-3.png
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets'
W, H = 1080, 1440
FONT = r'C:\Windows\Fonts\msyh.ttc'
FONT_BOLD = r'C:\Windows\Fonts\msyhbd.ttc'


def font(size, bold=False):
    return ImageFont.truetype(FONT_BOLD if bold else FONT, size)


def gradient(size, top, bottom):
    w, h = size
    base = Image.new('RGB', (1, h))
    d = ImageDraw.Draw(base)
    for y in range(h):
        t = y / max(1, h - 1)
        d.point((0, y), tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    return base.resize((w, h))


def radial(size, center, radius, color, alpha=90):
    w, h = size
    layer = Image.new('RGBA', size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx, cy = center
    steps = 60
    for i in range(steps, 0, -1):
        r = radius * i / steps
        a = int(alpha * (1 - i / steps) ** 1.6)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color + (a,))
    return layer


def jersey(draw, cx, cy, height, color=(31, 77, 58), outline=(61, 138, 100)):
    """cy 是球衣顶部，height 是总高。"""
    w = height * 0.9
    x = cx - w / 2
    y = cy

    def yy(ratio):
        return y + height * ratio

    pts = [
        (x + w * .34, yy(0)), (x + w * .44, yy(0)), (x + w * .5, yy(.06)),
        (x + w * .56, yy(0)), (x + w * .66, yy(0)), (x + w * .86, yy(.11)),
        (x + w * .78, yy(.24)), (x + w * .73, yy(.21)),
        (x + w * .73, yy(1)), (x + w * .27, yy(1)), (x + w * .27, yy(.21)),
        (x + w * .22, yy(.24)), (x + w * .14, yy(.11)),
    ]
    draw.polygon(pts, fill=color, outline=outline)
    # 领口
    draw.line([(x + w * .44, yy(0)), (x + w * .5, yy(.06)), (x + w * .56, yy(0))],
              fill=(255, 255, 255, 120), width=4)


def dot_pattern(img, box, step=22, color=(94, 66, 43, 26)):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x0, y0, x1, y1 = box
    for y in range(y0, y1, step):
        for x in range(x0, x1, step):
            d.ellipse([x, y, x + 3, y + 3], fill=color)
    return Image.alpha_composite(img.convert('RGBA'), layer).convert('RGB')


def base_canvas():
    img = gradient((W, H), (255, 250, 241), (246, 231, 209))
    img = Image.alpha_composite(img.convert('RGBA'), radial((W, H), (900, 120), 620, (255, 107, 138), 110)).convert('RGB')
    img = Image.alpha_composite(img.convert('RGBA'), radial((W, H), (120, 1380), 560, (31, 77, 58), 60)).convert('RGB')
    img = dot_pattern(img, (60, 60, 1020, 250))
    img = dot_pattern(img, (720, 1040, 1020, 1380))
    return img


def draw_brand(img):
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([92, 74, 140, 122], radius=14, fill=(31, 77, 58))
    d.ellipse([104, 86, 128, 110], fill=(255, 250, 241))
    d.text((158, 82), '球场人格', font=font(40, True), fill=(43, 35, 32))
    d.text((158, 128), 'P I T C H   P E R S O N A', font=font(20), fill=(154, 139, 129))


def sticker(d, xy, text, size=30, bg=(255, 255, 255), fg=(91, 79, 72), border=(238, 221, 198), pad=(22, 12)):
    f = font(size, True)
    tw = d.textbbox((0, 0), text, font=f)[2]
    th = d.textbbox((0, 0), text, font=f)[3]
    x, y = xy
    box = [x, y, x + tw + pad[0] * 2, y + th + pad[1] * 2]
    d.rounded_rectangle(box, radius=(box[3] - box[1]) // 2, fill=bg, outline=border, width=2)
    d.text((x + pad[0], y + pad[1] - 4), text, font=f, fill=fg)
    return box


def cover1():
    img = base_canvas()
    draw_brand(img)
    d = ImageDraw.Draw(img)

    sticker(d, (92, 196), '8 题 · 90 秒 · 你的球场人格', 28, (255, 253, 248), (217, 154, 43), (240, 214, 168))

    # 标题：三行竖排，字号随行宽自动收缩
    lines = [('你的性格，', (43, 35, 32), 94),
             ('放在球场上', (43, 35, 32), 94),
             ('像谁？', (225, 77, 109), 104)]
    y = 296
    for text, color, size in lines:
        f = font(size, True)
        d.text((92, y), text, font=f, fill=color)
        y += int(size * 1.16)

    # 粉色下划线贴纸
    d.rounded_rectangle([104, 700, 320, 716], radius=8, fill=(255, 214, 224))

    # 球衣卡
    card = [90, 720, 990, 1150]
    d.rounded_rectangle(card, radius=42, fill=(255, 253, 248), outline=(241, 226, 204), width=3)
    d.ellipse([360, 748, 720, 1108], outline=(31, 77, 58), width=3)
    jersey(d, 540, 780, 250, (31, 77, 58), (61, 138, 100))
    d.text((540, 902), '25', font=font(88, True), fill=(246, 250, 243), anchor='mm')

    # 稀有款贴纸
    d.ellipse([822, 690, 972, 840], fill=(255, 107, 138))
    d.text((897, 730), '稀有款', font=font(28, True), fill=(255, 255, 255), anchor='mm')
    d.text((897, 774), '最低 2%', font=font(23), fill=(255, 236, 241), anchor='mm')

    # 卡片底部说明
    d.rounded_rectangle([150, 1080, 930, 1136], radius=28, fill=(228, 239, 231))
    d.text((540, 1108), '穆勒型 · 空间黑客 · 相似度 92%', font=font(32, True), fill=(31, 77, 58), anchor='mm')

    # 三个标签
    sticker(d, (110, 1184), '性格雷达 5 维', 26, (228, 239, 231), (31, 77, 58), (207, 224, 213))
    sticker(d, (392, 1184), '最佳搭档 & 最不对付', 26, (255, 227, 234), (225, 77, 109), (255, 208, 218))
    sticker(d, (110, 1252), '拜仁系彩蛋', 26, (255, 241, 210), (217, 154, 43), (243, 221, 179))
    sticker(d, (392, 1252), '好友同队指数', 26, (255, 253, 248), (91, 79, 72), (238, 221, 198))

    # CTA
    d.rounded_rectangle([90, 1326, 990, 1402], radius=38, fill=(255, 107, 138))
    d.text((540, 1364), '测出你的足球明星人格 →', font=font(34, True), fill=(255, 255, 255), anchor='mm')

    img.save(OUT / 'cover-1.png', optimize=True)
    print('cover-1.png')


def cover2():
    img = base_canvas()
    draw_brand(img)
    d = ImageDraw.Draw(img)

    d.text((92, 206), '你的球场人格', font=font(62, True), fill=(43, 35, 32))
    d.text((92, 282), '是哪一型？', font=font(62, True), fill=(225, 77, 109))
    d.text((94, 370), '40 位球星人格 · 8 道球场瞬间题', font=font(29), fill=(123, 106, 95))

    cards = [
        ('齐达内型', '前腰 · 优雅大师', '2%', (255, 227, 234), (225, 77, 109)),
        ('穆勒型', '前腰 · 空间黑客', '4%', (228, 239, 231), (31, 77, 58)),
        ('诺伊尔型', '门将 · 门线之上', '3%', (255, 241, 210), (217, 154, 43)),
    ]
    top = 470
    for i, (name, sub, rar, bgc, fgc) in enumerate(cards):
        y = top + i * 262
        d.rounded_rectangle([90, y, 990, y + 228], radius=34, fill=(255, 253, 248), outline=(241, 226, 204), width=3)
        d.rounded_rectangle([90, y, 110, y + 228], radius=0, fill=fgc)
        d.text((156, y + 56), name, font=font(50, True), fill=fgc)
        d.text((156, y + 126), sub, font=font(28), fill=(123, 106, 95))
        d.rounded_rectangle([716, y + 48, 946, y + 112], radius=32, fill=bgc)
        d.text((831, y + 80), '稀有度 ' + rar, font=font(26, True), fill=fgc, anchor='mm')
        d.text((156, y + 178), '相似度 ' + ['92%', '92%', '89%'][i] + ' · 可对比好友', font=font(22), fill=(154, 139, 129))

    d.text((540, 1332), '测完 @ 我看你是哪一型', font=font(36, True), fill=(43, 35, 32), anchor='mm')
    img.save(OUT / 'cover-2.png', optimize=True)
    print('cover-2.png')


def cover3():
    img = gradient((W, H), (21, 58, 43), (12, 36, 26))
    img = Image.alpha_composite(img.convert('RGBA'), radial((W, H), (860, 220), 620, (216, 255, 62), 55)).convert('RGB')
    img = Image.alpha_composite(img.convert('RGBA'), radial((W, H), (200, 1260), 520, (255, 138, 160), 55)).convert('RGB')
    d = ImageDraw.Draw(img)

    d.rounded_rectangle([36, 36, 1044, 1404], radius=44, outline=(216, 255, 62), width=3)

    d.text((92, 92), '球场人格 · PITCH PERSONA', font=font(30, True), fill=(216, 255, 62))
    d.text((92, 250), '你的性格', font=font(108, True), fill=(255, 255, 255))
    d.text((92, 380), '像哪位球星？', font=font(108, True), fill=(216, 255, 62))
    d.text((94, 548), '8 题 · 90 秒 · 40 位球星人格', font=font(34), fill=(200, 224, 210))

    # 球衣 + 号码
    jersey(d, 540, 720, 260, (216, 255, 62), (176, 210, 52))
    d.text((540, 852), '10', font=font(96, True), fill=(21, 58, 43), anchor='mm')
    d.text((540, 1030), '“平时靠谱，关键局有灵感”', font=font(33), fill=(220, 235, 225), anchor='mm')
    d.text((540, 1082), '中场指挥官 · 莫德里奇型', font=font(25), fill=(150, 186, 166), anchor='mm')

    d.rounded_rectangle([90, 1160, 990, 1264], radius=52, fill=(216, 255, 62))
    d.text((540, 1212), '开始测测你像谁', font=font(42, True), fill=(21, 58, 43), anchor='mm')
    d.text((540, 1338), '含最佳搭档 · 最不对付 · 好友同队指数', font=font(24), fill=(150, 186, 166), anchor='mm')

    img.save(OUT / 'cover-3.png', optimize=True)
    print('cover-3.png')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    cover1()
    cover2()
    cover3()
    print('封面已生成到', OUT)
