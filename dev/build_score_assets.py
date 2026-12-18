"""Optional rebuild with extracted pdfjs-dist 5.4.624 and @vexflow-fonts/bravura 1.0.2.
Usage: python3 dev/build_score_assets.py /path/to/pdfjs/package /path/to/bravura/package
Requires fontTools. No build or installation is needed to use the app.
"""
from pathlib import Path
import argparse
import shutil
import json
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen

cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument('pdfjs', type=Path)
cli.add_argument('bravura', type=Path)
args = cli.parse_args()
root = Path(__file__).resolve().parent.parent
out = root / 'notation'
out.mkdir(exist_ok=True)
for path, version in ((args.pdfjs, '5.4.624'), (args.bravura, '1.0.2')):
    if json.loads((path / 'package.json').read_text())['version'] != version:
        raise ValueError(f'{path} expected version {version}')

def dump(value):
    return json.dumps(value, separators=(',', ':'))

sources = [(args.pdfjs / 'legacy' / 'build' / name).read_text(encoding='utf-8')
           for name in ('pdf.min.mjs', 'pdf.worker.min.mjs')]
(out / 'pdf-local.js').write_text('// Bundled original PDF.js modules v5.4.624. See PDFJS-LICENSE.txt.\n'
                                   'window.DJSheetPDF=' + dump(sources) + ';\n', encoding='utf-8')
shutil.copyfile(args.pdfjs / 'LICENSE', out / 'PDFJS-LICENSE.txt')
shutil.copyfile(args.bravura / 'LICENSE.txt', out / 'Steinberg-OFL.txt')
ids = dict(brace=0xe000, G=0xe050, F=0xe062, whole=0xe0a2, half=0xe0a3, black=0xe0a4,
           flat=0xe260, natural=0xe261, sharp=0xe262, doubleSharp=0xe263, doubleFlat=0xe264)
ids.update({str(n): 0xe080 + n for n in range(10)})
for i in range(6):
    ids['flag' + str(i)] = 0xe240 + i
    ids['rest' + str(i)] = 0xe4e3 + i
symbols = {}
with TTFont(args.bravura / 'bravura.otf') as font:
    glyphs, mapping = font.getGlyphSet(), font.getBestCmap()
    for key, code in ids.items():
        pen = SVGPathPen(glyphs)
        glyph = glyphs[mapping[code]]
        glyph.draw(pen)
        symbols[key] = [glyph.width, pen.getCommands()]
(root / 'engravings.js').write_text('// Music symbol outlines from Bravura, Steinberg Media Technologies GmbH. SIL OFL, see notation/Steinberg-OFL.txt.\n'
                                    'const MusicSymbols=' + dump(symbols) + ';\n', encoding='utf-8')
