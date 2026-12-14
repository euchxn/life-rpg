"""앱 아이콘(build/icon.png)을 만든다. 실행: python tools/make_icon.py"""
from PIL import Image, ImageDraw, ImageFont

S = 1024
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))

# 보라 → 하늘색 대각선 그라데이션
grad = Image.new("RGBA", (S, S))
px = grad.load()
a, b = (124, 92, 255), (56, 214, 255)
for y in range(S):
    for x in range(S):
        t = (x + y) / (2 * S)
        px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)
mask = Image.new("L", (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle((40, 40, S - 40, S - 40), radius=220, fill=255)
img.paste(grad, (0, 0), mask)

d = ImageDraw.Draw(img)
dark = (17, 18, 28, 255)
gold = (245, 197, 66, 255)

# 위로 향하는 화살표 (레벨 업)
cx = S // 2
d.polygon([(cx, 170), (cx + 250, 450), (cx + 105, 450), (cx + 105, 600), (cx - 105, 600), (cx - 105, 450), (cx - 250, 450)], fill=dark)
d.polygon([(cx, 235), (cx + 160, 415), (cx + 65, 415), (cx + 65, 560), (cx - 65, 560), (cx - 65, 415), (cx - 160, 415)], fill=gold)

font = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 230)
text = "Lv"
w = d.textlength(text, font=font)
d.text(((S - w) / 2, 620), text, font=font, fill=dark)

img.resize((512, 512), Image.LANCZOS).save("build/icon.png")
print("build/icon.png")
