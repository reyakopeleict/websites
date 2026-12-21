"""Bakes the display capitals from Archivo (SIL OFL) into src/type/letters.json.

Each glyph is stored as quadratic outlines plus `zones`: the horizontal slices of the letter that may be
stretched when it grows taller. Everything outside a zone (bars, bowls, terminals) keeps its weight.

    pip install fonttools brotli skia-pathops
    python scripts/bake-letters.py node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2
"""
import json
import sys

import pathops
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

# [from, to, share] in cap heights. No entry means the whole letter scales evenly (it has no horizontal strokes).
E = 0.012
mid = lambda y, share=1: [y - E, y + E, share]
ZONES = {
    'A': 'bar',
    'B': [mid(.735), mid(.27)],
    'C': [mid(.5)],
    'D': [mid(.5)],
    'E': [[.23, .37, 1], [.63, .77, 1]],
    'F': [[.0, .33, 1.5], [.6, .77, 1]],
    'G': [[.575, .628, 1]],
    'H': [[.0, .37, 1], [.63, 1, 1]],
    'L': [[.25, 1, 1]],
    'O': [mid(.5)],
    'P': [mid(.67, 1), [.0, .28, 1]],
    'R': [mid(.69, 1), [.0, .3334, 1]],
    'S': [mid(.7), mid(.29)],
    'T': [[.0, .75, 1]],
    'U': [[.45, 1, 1]],
    '0': [mid(.5)],
    '2': [mid(.68), [.25, .4, 1.1]],
    '3': [mid(.73), mid(.27)],
    '4': [[.0, .13, .35], [.42, 1, 1]],
    '7': [[.0, .75, 1]],
    '8': [mid(.74), mid(.26)],
    '9': [mid(.66), [.318, .355, .5]],
}
SETS = {'wide': (125, 800, 'ABCDEFGHIKLMNOPRSTUVWY012345789'), 'narrow': (66, 800, 'BUSINE')}


def crossings(contours, y):
    """x positions and |dx/dy| wherever the outline crosses height y."""
    found = []
    for c in contours:
        pts = [c[0][-2:]]
        for seg in c[1:] + [c[0][-2:]]:
            x0, y0 = pts[-1]
            if len(seg) == 2:
                pts.append(seg)
            else:
                cx, cy, x1, y1 = seg
                for i in range(1, 17):
                    t = i / 16
                    pts.append([(1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1])
        for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
            if (ya - y) * (yb - y) < 0:
                found.append(abs((xb - xa) / (yb - ya)))
    return found


def settle(contours, zones):
    """Moves each thin cut to the nearby height where the sides of the letter are closest to vertical."""
    out = []
    for a, b, share in zones:
        if b - a > 2.5 * E:
            out.append([a, b, share])
            continue
        centre = (a + b) / 2
        best = min((centre + d / 200 for d in range(-16, 17)), key=lambda y: sum(min(s, 3) ** 1.5 for s in crossings(contours, y)) + abs(y - centre) * .15)
        out.append([round(best - E, 4), round(best + E, 4), share])
    return out


class Quads(BasePen):
    """Collects contours as lists of [x, y] / [cx, cy, x, y] segments, in cap-height units."""

    def __init__(self, glyphs, scale):
        super().__init__(glyphs)
        self.k = scale
        self.contours = []

    def pt(self, p):
        return [round(p[0] * self.k, 4), round(p[1] * self.k, 4)]

    def _moveTo(self, p):
        self.contours.append([self.pt(p)])

    def _lineTo(self, p):
        q = self.pt(p)
        if q != self.contours[-1][-1][-2:]:
            self.contours[-1].append(q)

    def _qCurveToOne(self, c, p):
        self.contours[-1].append(self.pt(c) + self.pt(p))

    def _curveToOne(self, a, b, p):
        raise ValueError('expected quadratic outlines')

    def _closePath(self):
        c = self.contours[-1]
        if len(c[-1]) == 2 and c[-1] == c[0]:
            c.pop()


out = {}
for name, (wdth, wght, chars) in SETS.items():
    font = instantiateVariableFont(TTFont(sys.argv[1]), {'wdth': wdth, 'wght': wght})
    glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
    k = 1 / font['OS/2'].sCapHeight
    out[name] = {}
    for ch in chars:
        glyph = glyphs[cmap[ord(ch)]]
        path = pathops.Path()
        glyph.draw(path.getPen(glyphSet=glyphs))
        path.simplify(fix_winding=True, keep_starting_points=True)
        pen = Quads(glyphs, k)
        path.draw(pen)
        xs = [p[i] for c in pen.contours for p in c for i in range(0, len(p), 2)]
        entry = {'l': round(min(xs), 4), 'r': round(max(xs), 4), 'w': round(glyph.width * k, 4), 'c': pen.contours}
        if ch in ZONES:
            entry['z'] = ZONES[ch] if ZONES[ch] == 'bar' else settle(pen.contours, ZONES[ch])
        out[name][ch] = entry
json.dump(out, open('src/type/letters.json', 'w'), separators=(',', ':'))
print({n: len(g) for n, g in out.items()})
