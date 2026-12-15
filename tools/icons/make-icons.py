"""Render each site's favicon.ico and apple-touch-icon.png from its SVG.

  public/favicon.svg          -> tools/icons/home/      (audityourhome.ca and audityourhome.com)
  public/favicon-building.svg -> tools/icons/building/  (audityourbuilding.com)

tools/country/postbuild.mjs copies them to the root of each published site (also as apple-touch-icon-precomposed.png).
Browsers and Edge's new-tab page ask for these files whether or not a page links them; before 2026-12-15 they got the
HTML 404 page. The files are committed because Netlify's build has no SVG renderer: rerun this only when an SVG changes.

Needs rsvg-convert (librsvg) and Pillow. Usage: python3 tools/icons/make-icons.py
"""
import io
import subprocess
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SITES = {'home': ROOT / 'public' / 'favicon.svg', 'building': ROOT / 'public' / 'favicon-building.svg'}
ICO_SIZES = (16, 32, 48)
TOUCH = 180      # the apple-touch-icon size iOS asks for
TOUCH_ART = 156  # the mark inside it, on white: iOS fills a transparent icon with black


def render(svg: Path, px: int) -> Image.Image:
    png = subprocess.run(['rsvg-convert', '-w', str(px), '-h', str(px), str(svg)], check=True, capture_output=True).stdout
    return Image.open(io.BytesIO(png)).convert('RGBA')


for name, svg in SITES.items():
    out = ROOT / 'tools' / 'icons' / name
    out.mkdir(parents=True, exist_ok=True)
    frames = [render(svg, s) for s in ICO_SIZES]
    frames[-1].save(out / 'favicon.ico', format='ICO', sizes=[(s, s) for s in ICO_SIZES], append_images=frames[:-1])
    touch = Image.new('RGBA', (TOUCH, TOUCH), (255, 255, 255, 255))
    art = render(svg, TOUCH_ART)
    off = (TOUCH - TOUCH_ART) // 2
    touch.alpha_composite(art, (off, off))
    touch.convert('RGB').save(out / 'apple-touch-icon.png', format='PNG', optimize=True)
    print(name, sorted(p.name for p in out.iterdir()))
