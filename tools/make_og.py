#!/usr/bin/env python3
"""Render assets/og-card.png (1200x630 social preview) with PIL.

Run: python3 tools/make_og.py   (requires Pillow; the PNG is committed,
so visitors and CI never need PIL.)"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "og-card.png"

PAPER = (26, 29, 38)
PAPER2 = (34, 38, 50)
INK = (238, 240, 244)
INK2 = (198, 204, 214)
ACCENT = (125, 170, 255)
GOOD = (110, 220, 175)

FONT_DIRS = ["/usr/share/fonts/truetype/dejavu", "/usr/share/fonts"]


def font(name: str, size: int):
    for d in FONT_DIRS:
        p = Path(d) / name
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def main() -> int:
    img = Image.new("RGB", (1200, 630), PAPER)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([48, 48, 1152, 582], radius=28, fill=PAPER2,
                        outline=(70, 78, 98), width=2)
    d.text((96, 96), "PROMPTFORGE STUDIO", font=font("DejaVuSans-Bold.ttf", 30), fill=ACCENT)
    d.text((96, 150), "One line in.", font=font("DejaVuSans-Bold.ttf", 72), fill=INK)
    d.text((96, 232), "A shootable AI video", font=font("DejaVuSans-Bold.ttf", 72), fill=INK)
    d.text((96, 314), "prompt out.", font=font("DejaVuSans-Bold.ttf", 72), fill=INK)
    d.text((96, 420), "Five-stage prompts · snapshot continuity · 50% cut points",
           font=font("DejaVuSans.ttf", 30), fill=INK2)
    d.text((96, 462), "Dialect-checked for Seedance, Kling, Veo and Sora",
           font=font("DejaVuSans.ttf", 30), fill=INK2)
    d.text((96, 516), "Checklist ", font=font("DejaVuSans.ttf", 30), fill=INK2)
    d.text((252, 516), "1 → 16/16", font=font("DejaVuSans-Bold.ttf", 30), fill=GOOD)
    d.text((430, 516), "· free · runs in your browser · no API key",
           font=font("DejaVuSans.ttf", 30), fill=INK2)
    OUT.parent.mkdir(exist_ok=True)
    img.save(OUT, optimize=True)
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
