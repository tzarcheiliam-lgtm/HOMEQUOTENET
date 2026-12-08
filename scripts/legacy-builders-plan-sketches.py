#!/usr/bin/env python3
"""
Layout sketches for the ADU floor plans (step 1, "Select a model."), shared by /estimator/adu and
/estimator/legacy-builders.

The AI-only plans placed furniture at random (the sofa with its back to the TV, two bathrooms
facing each other). These sketches fix the layout by hand: every wall, door, window and piece of
furniture is placed on a 1 ft grid so the plan makes sense (sofa facing the TV, beds against a wall
with a nightstand each side, each bedroom with a closet and a door off the living area or a hall,
one bathroom reached without walking through a bedroom). kie.ai then renders each sketch in the
photoreal plan style (scripts/generate-legacy-builders-adu-photos.mjs, keys plan-*).

Usage: python3 scripts/legacy-builders-plan-sketches.py <out_dir>   -> sketch-<model>.png
Coordinates are feet, x to the right, y down; the front (entry, deck) is the bottom wall.
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

S = 46  # pixels per foot, the same for every model so the studio reads smaller than the 3 bed
W, H = 2400, 1600
EXT = 0.55  # exterior wall thickness (ft)
INT = 0.35  # interior wall thickness (ft)

WOOD = (222, 196, 160)
TILE = (226, 230, 233)
WALL = (58, 58, 58)
WIN = (150, 200, 235)
DECK = (170, 130, 90)
SOFA = (196, 186, 168)
BED = (150, 175, 150)
LINEN = (245, 245, 240)
WOODF = (160, 120, 80)
COUNTER = (235, 235, 235)
CAB = (250, 250, 250)
APPL = (120, 120, 125)
DARK = (30, 30, 30)
RUG = (205, 200, 190)
GREEN = (80, 140, 80)


class Plan:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.img = Image.new('RGB', (W, H), 'white')
        self.d = ImageDraw.Draw(self.img)
        self.ox = (W - w * S) / 2
        self.oy = (H - (h + 3) * S) / 2  # room for the deck below

    def p(self, x, y):
        return (self.ox + x * S, self.oy + y * S)

    def rect(self, x0, y0, x1, y1, fill, outline=None, width=2):
        a, b = self.p(x0, y0), self.p(x1, y1)
        self.d.rectangle([min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])], fill=fill, outline=outline, width=width)

    def ellipse(self, cx, cy, rx, ry, fill, outline=None, width=2):
        a, b = self.p(cx - rx, cy - ry), self.p(cx + rx, cy + ry)
        self.d.ellipse([a, b], fill=fill, outline=outline, width=width)

    # ── shell ──
    def floor(self, x0, y0, x1, y1, fill=WOOD):
        self.rect(x0, y0, x1, y1, fill)

    def wall(self, x0, y0, x1, y1, t=INT):
        """A wall segment along x (y0 == y1) or along y (x0 == x1), centred on the line."""
        if y0 == y1:
            self.rect(min(x0, x1) - t / 2, y0 - t / 2, max(x0, x1) + t / 2, y0 + t / 2, WALL)
        else:
            self.rect(x0 - t / 2, min(y0, y1) - t / 2, x0 + t / 2, max(y0, y1) + t / 2, WALL)

    def shell(self):
        w, h = self.w, self.h
        self.wall(0, 0, w, 0, EXT)
        self.wall(0, h, w, h, EXT)
        self.wall(0, 0, 0, h, EXT)
        self.wall(w, 0, w, h, EXT)

    def opening(self, x0, y0, x1, y1, t, fill):
        """Cut a gap in a wall (horizontal wall if y0 == y1)."""
        if y0 == y1:
            self.rect(x0, y0 - t / 2 - 0.02, x1, y0 + t / 2 + 0.02, fill)
        else:
            self.rect(x0 - t / 2 - 0.02, y0, x0 + t / 2 + 0.02, y1, fill)

    def door(self, x0, y0, x1, y1, swing, t=INT, fill=WOOD):
        """A hinged door in a wall; swing = the side ('up','down','left','right') it opens into.
        The hinge is at (x0, y0)."""
        self.opening(x0, y0, x1, y1, t, fill)
        L = abs(x1 - x0) or abs(y1 - y0)
        hx, hy = self.p(x0, y0)
        r = L * S
        if y0 == y1:
            sgn = -1 if swing == 'up' else 1
            dirx = 1 if x1 > x0 else -1
            leaf = (hx, hy + sgn * r)
            self.d.line([(hx, hy), leaf], fill=DARK, width=4)
            start = math.degrees(math.atan2(sgn * r, 0))
            end = 0 if dirx > 0 else 180
        else:
            sgn = -1 if swing == 'left' else 1
            diry = 1 if y1 > y0 else -1
            leaf = (hx + sgn * r, hy)
            self.d.line([(hx, hy), leaf], fill=DARK, width=4)
            start = 0 if sgn > 0 else 180
            end = 90 if diry > 0 else -90
        a0, a1 = sorted([start, end])
        if a1 - a0 > 180:
            a0, a1 = a1, a0 + 360
        self.d.arc([hx - r, hy - r, hx + r, hy + r], a0, a1, fill=(120, 120, 120), width=2)

    def slider(self, x0, x1, y):
        """A wide glass sliding door in the front (bottom) wall."""
        self.opening(x0, y, x1, y, EXT, WOOD)
        self.rect(x0, y - 0.12, (x0 + x1) / 2 + 0.2, y + 0.02, DARK)
        self.rect((x0 + x1) / 2 - 0.2, y - 0.02, x1, y + 0.12, DARK)

    def window(self, x0, y0, x1, y1):
        if y0 == y1:
            self.rect(x0, y0 - EXT / 2, x1, y0 + EXT / 2, WIN, DARK, 2)
            self.rect(x0, y0 - 0.04, x1, y0 + 0.04, DARK)
        else:
            self.rect(x0 - EXT / 2, y0, x0 + EXT / 2, y1, WIN, DARK, 2)
            self.rect(x0 - 0.04, y0, x0 + 0.04, y1, DARK)

    def deck(self, x0, x1):
        self.rect(x0, self.h + EXT / 2, x1, self.h + 2.8, DECK, (120, 90, 60), 2)
        y = self.h + EXT / 2
        while y < self.h + 2.8:
            self.d.line([self.p(x0, y), self.p(x1, y)], fill=(140, 100, 70), width=2)
            y += 0.45

    # ── furniture ──
    def rug(self, x0, y0, x1, y1):
        self.rect(x0, y0, x1, y1, RUG)

    def sofa(self, x0, y0, x1, y1, facing):
        """Sofa in the box; `facing` is the side the seat opens toward (the TV side)."""
        self.rect(x0, y0, x1, y1, SOFA, (150, 140, 125))
        back, arm = 0.8, 0.6
        if facing == 'left':
            self.rect(x1 - back, y0, x1, y1, (176, 166, 148))
            self.rect(x0, y0, x1, y0 + arm, (176, 166, 148))
            self.rect(x0, y1 - arm, x1, y1, (176, 166, 148))
        elif facing == 'right':
            self.rect(x0, y0, x0 + back, y1, (176, 166, 148))
            self.rect(x0, y0, x1, y0 + arm, (176, 166, 148))
            self.rect(x0, y1 - arm, x1, y1, (176, 166, 148))
        elif facing == 'down':
            self.rect(x0, y0, x1, y0 + back, (176, 166, 148))
            self.rect(x0, y0, x0 + arm, y1, (176, 166, 148))
            self.rect(x1 - arm, y0, x1, y1, (176, 166, 148))
        else:  # up
            self.rect(x0, y1 - back, x1, y1, (176, 166, 148))
            self.rect(x0, y0, x0 + arm, y1, (176, 166, 148))
            self.rect(x1 - arm, y0, x1, y1, (176, 166, 148))

    def tv(self, x0, y0, x1, y1, side):
        """Media console against a wall with the TV on it; `side` = the wall it is on."""
        self.rect(x0, y0, x1, y1, WOODF)
        if side in ('left', 'right'):
            xx = x0 + 0.25 if side == 'left' else x1 - 0.45
            self.rect(xx, y0 + 0.6, xx + 0.2, y1 - 0.6, DARK)
        else:
            yy = y0 + 0.25 if side == 'top' else y1 - 0.45
            self.rect(x0 + 0.6, yy, x1 - 0.6, yy + 0.2, DARK)

    def table(self, x0, y0, x1, y1, chairs):
        """Dining table; chairs = list of ('top'|'bottom'|'left'|'right', count)."""
        for side, n in chairs:
            for i in range(n):
                if side in ('top', 'bottom'):
                    cx = x0 + (i + 0.5) * (x1 - x0) / n
                    cy = y0 - 0.55 if side == 'top' else y1 + 0.55
                else:
                    cy = y0 + (i + 0.5) * (y1 - y0) / n
                    cx = x0 - 0.55 if side == 'left' else x1 + 0.55
                self.rect(cx - 0.75, cy - 0.7, cx + 0.75, cy + 0.7, (235, 228, 215), (150, 140, 120))
        self.rect(x0, y0, x1, y1, (205, 170, 125), (140, 105, 70))

    def coffee(self, x0, y0, x1, y1):
        self.rect(x0, y0, x1, y1, (205, 170, 125), (140, 105, 70))

    def bed(self, x0, y0, x1, y1, head):
        """Queen bed; `head` = the wall the headboard is against."""
        self.rect(x0, y0, x1, y1, BED, (110, 135, 110))
        hb = 0.35
        if head == 'right':
            self.rect(x1 - hb, y0, x1, y1, WOODF)
            for py in (y0 + 0.35, (y0 + y1) / 2 + 0.1):
                self.rect(x1 - hb - 1.5, py, x1 - hb - 0.2, py + (y1 - y0) / 2 - 0.45, LINEN, (190, 190, 180))
            self.rect(x0, y0, x0 + (x1 - x0) * 0.45, y1, (130, 158, 130))
        elif head == 'left':
            self.rect(x0, y0, x0 + hb, y1, WOODF)
            for py in (y0 + 0.35, (y0 + y1) / 2 + 0.1):
                self.rect(x0 + hb + 0.2, py, x0 + hb + 1.5, py + (y1 - y0) / 2 - 0.45, LINEN, (190, 190, 180))
            self.rect(x1 - (x1 - x0) * 0.45, y0, x1, y1, (130, 158, 130))
        elif head == 'top':
            self.rect(x0, y0, x1, y0 + hb, WOODF)
            for px in (x0 + 0.35, (x0 + x1) / 2 + 0.1):
                self.rect(px, y0 + hb + 0.2, px + (x1 - x0) / 2 - 0.45, y0 + hb + 1.5, LINEN, (190, 190, 180))
            self.rect(x0, y1 - (y1 - y0) * 0.45, x1, y1, (130, 158, 130))

    def nightstand(self, x, y):
        self.rect(x, y, x + 1.5, y + 1.5, WOODF)
        self.ellipse(x + 0.75, y + 0.75, 0.35, 0.35, (250, 240, 210))

    def wardrobe(self, x0, y0, x1, y1):
        """Built-in closet with sliding doors (the door line on the room side)."""
        self.rect(x0, y0, x1, y1, CAB, (150, 150, 150))
        if (x1 - x0) > (y1 - y0):
            self.d.line([self.p(x0, (y0 + y1) / 2), self.p(x1, (y0 + y1) / 2)], fill=(170, 170, 170), width=2)
        else:
            self.d.line([self.p((x0 + x1) / 2, y0), self.p((x0 + x1) / 2, y1)], fill=(170, 170, 170), width=2)

    def counter(self, x0, y0, x1, y1, sink=None, cooktop=None, fridge=None):
        """Kitchen run along the top wall; sink/cooktop = x centre, fridge = (x0, x1)."""
        self.rect(x0, y0, x1, y1, COUNTER, (170, 170, 170))
        if sink is not None:
            self.rect(sink - 1, y0 + 0.4, sink + 1, y1 - 0.4, (200, 205, 210), (140, 140, 140))
        if cooktop is not None:
            self.rect(cooktop - 1.2, y0 + 0.3, cooktop + 1.2, y1 - 0.3, DARK)
            for dx in (-0.6, 0.6):
                for dy in (-0.35, 0.35):
                    self.ellipse(cooktop + dx, (y0 + y1) / 2 + dy, 0.25, 0.25, None, (110, 110, 110), 2)
        if fridge is not None:
            self.rect(fridge[0], y0, fridge[1], y1 + 0.3, (200, 200, 205), (120, 120, 125))

    def island(self, x0, y0, x1, y1, stools):
        n = stools
        for i in range(n):
            cx = x0 + (i + 0.5) * (x1 - x0) / n
            self.ellipse(cx, y1 + 0.7, 0.55, 0.55, (90, 90, 90))
        self.rect(x0, y0, x1, y1, COUNTER, (150, 150, 150))

    def tub(self, x0, y0, x1, y1):
        self.rect(x0, y0, x1, y1, (250, 250, 250), (150, 150, 150))
        self.rect(x0 + 0.3, y0 + 0.3, x1 - 0.3, y1 - 0.3, (220, 235, 245), (170, 170, 170))

    def shower(self, x0, y0, x1, y1):
        self.rect(x0, y0, x1, y1, (215, 220, 225), (120, 160, 190), 3)
        self.ellipse((x0 + x1) / 2, (y0 + y1) / 2, 0.15, 0.15, DARK)

    def toilet(self, cx, cy, back):
        """Toilet with its tank against `back` wall side."""
        if back == 'top':
            self.rect(cx - 0.8, cy - 1.3, cx + 0.8, cy - 0.7, (250, 250, 250), (150, 150, 150))
            self.ellipse(cx, cy + 0.1, 0.6, 0.85, (250, 250, 250), (150, 150, 150))
        elif back == 'bottom':
            self.rect(cx - 0.8, cy + 0.7, cx + 0.8, cy + 1.3, (250, 250, 250), (150, 150, 150))
            self.ellipse(cx, cy - 0.1, 0.6, 0.85, (250, 250, 250), (150, 150, 150))
        elif back == 'right':
            self.rect(cx + 0.7, cy - 0.8, cx + 1.3, cy + 0.8, (250, 250, 250), (150, 150, 150))
            self.ellipse(cx - 0.1, cy, 0.85, 0.6, (250, 250, 250), (150, 150, 150))
        else:
            self.rect(cx - 1.3, cy - 0.8, cx - 0.7, cy + 0.8, (250, 250, 250), (150, 150, 150))
            self.ellipse(cx + 0.1, cy, 0.85, 0.6, (250, 250, 250), (150, 150, 150))

    def vanity(self, x0, y0, x1, y1):
        self.rect(x0, y0, x1, y1, WOODF, (110, 80, 50))
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        self.ellipse(cx, cy, min(x1 - x0, y1 - y0) * 0.32, min(x1 - x0, y1 - y0) * 0.25, (250, 250, 250), (150, 150, 150))

    def laundry(self, x0, y0):
        for i in range(2):
            self.rect(x0 + i * 2.5, y0, x0 + i * 2.5 + 2.3, y0 + 2.3, (245, 245, 245), (120, 120, 120))
            self.ellipse(x0 + i * 2.5 + 1.15, y0 + 1.25, 0.7, 0.7, (200, 210, 220), (120, 120, 120))

    def plant(self, x, y):
        self.ellipse(x, y, 0.75, 0.75, GREEN)

    def save(self, path):
        self.img.save(path)


def studio():
    """About 25 x 14 ft = 350 sq ft: one room, the bed in the back right, the bath beside the door."""
    p = Plan(25, 14)
    p.floor(0, 0, 25, 14)
    p.floor(17, 8, 25, 14, TILE)
    p.shell()
    p.wall(17, 8, 25, 8)
    p.wall(17, 8, 17, 14)
    p.door(17, 13.4, 17, 10.6, 'right')
    # Kitchen run on the back wall, fridge at its end.
    p.counter(3, 0.28, 12.5, 2.3, sink=6, cooktop=9.5, fridge=(10.6, 12.5))
    # Living: TV on the left wall, the sofa facing it.
    p.rug(2.2, 3.6, 7.8, 10.4)
    p.tv(0.28, 4, 1.7, 10, 'left')
    p.coffee(3.2, 5.6, 4.8, 8.4)
    p.sofa(5.8, 3.8, 8.6, 10.2, 'left')
    # Small table by the kitchen.
    p.table(10.2, 5.2, 13, 7.6, [('left', 1), ('right', 1)])
    # Bed in the back right, headboard on the right wall; closet on the back wall.
    p.bed(18, 1.6, 24.72, 6.6, 'right')
    p.nightstand(23.2, 0.28)
    p.nightstand(23.2, 6.6)
    p.wardrobe(14, 0.28, 17.6, 2.3)
    # Bath: vanity and toilet on the back wall, shower in the corner.
    p.vanity(18, 8.18, 20.4, 9.8)
    p.toilet(21.9, 9.5, 'top')
    p.shower(21.8, 11, 24.72, 13.72)
    p.window(19.2, 0, 22.8, 0)
    p.window(0, 1, 0, 3)
    p.window(1.5, 14, 5, 14)
    p.slider(7.5, 11.5, 14)
    p.deck(6.8, 12.2)
    p.plant(1.2, 1.3)
    p.plant(1.2, 12.7)
    return p


def one_bed():
    """About 32 x 16 ft = 512 sq ft: great room on the left; bedroom, hall and bath on the right."""
    p = Plan(32, 16)
    p.floor(0, 0, 32, 16)
    p.floor(24, 11, 32, 16, TILE)
    p.shell()
    p.wall(20, 0, 20, 11)  # great room | bedroom
    p.wall(20, 11, 32, 11)  # bedroom | hall + bath
    p.wall(24, 11, 24, 16)  # hall | bath
    p.door(23.6, 11, 21.2, 11, 'up')  # bedroom door off the hall
    p.door(24, 15.6, 24, 12.8, 'right')  # bath door off the hall
    p.counter(9, 0.28, 19.8, 2.3, sink=13, cooktop=16.5, fridge=(17.8, 19.8))
    p.island(11.5, 5.2, 17.5, 7.4, 3)
    p.rug(2.2, 4.2, 8.8, 12.8)
    p.tv(0.28, 5, 1.7, 12, 'left')
    p.coffee(3.4, 7, 5.2, 10)
    p.sofa(6.2, 4.8, 9, 12.2, 'left')
    p.table(12.8, 11.2, 17.2, 13.6, [('left', 1), ('right', 1), ('top', 2)])
    p.bed(25.2, 3, 31.72, 8, 'right')
    p.nightstand(30.2, 1.3)
    p.nightstand(30.2, 8.1)
    p.wardrobe(20.18, 0.28, 22.3, 8.6)
    p.tub(29.3, 11.18, 31.72, 15.72)
    p.vanity(24.2, 11.18, 27, 12.8)
    p.toilet(27.6, 14.6, 'bottom')
    p.window(25.5, 0, 30, 0)
    p.window(0, 1, 0, 3.5)
    p.window(1.5, 16, 5, 16)
    p.slider(7.5, 11.5, 16)
    p.window(24.6, 16, 26.6, 16)
    p.deck(6.8, 12.2)
    p.plant(1.2, 13.8)
    p.plant(8, 1.4)
    return p


def two_bed():
    """About 40 x 19 ft = 760 sq ft: great room on the left; on the right a hall with the bath
    and the laundry on one side and the two bedrooms on the other."""
    p = Plan(40, 19)
    p.floor(0, 0, 40, 19)
    p.floor(22, 0, 29, 7, TILE)
    p.floor(22, 12, 29, 19, TILE)
    p.shell()
    p.wall(22, 0, 22, 7)
    p.wall(22, 12, 22, 19)
    p.wall(22, 7, 29, 7)
    p.wall(22, 12, 29, 12)
    p.wall(29, 0, 29, 19)
    p.wall(29, 9.5, 40, 9.5)
    p.door(23, 7, 25.6, 7, 'up')  # bath
    p.door(23, 12, 25.6, 12, 'down')  # laundry
    p.door(29, 7.1, 29, 9.2, 'right')  # bedroom 1
    p.door(29, 11.9, 29, 9.8, 'right')  # bedroom 2
    # Great room.
    p.counter(10, 0.28, 21.8, 2.3, sink=14, cooktop=17.5, fridge=(19.6, 21.8))
    p.island(12.5, 5.4, 19, 7.6, 3)
    p.table(13.4, 12.4, 18.4, 15, [('top', 2), ('bottom', 2), ('left', 1), ('right', 1)])
    p.rug(2.2, 5, 9.2, 14)
    p.tv(0.28, 5.8, 1.7, 13.2, 'left')
    p.coffee(3.6, 8, 5.4, 11)
    p.sofa(6.4, 5.6, 9.2, 13.4, 'left')
    # Bath: tub on the back wall, vanity and toilet below.
    p.tub(22.18, 0.28, 27.2, 2.7)
    p.vanity(22.18, 3.4, 23.8, 5.8)
    p.toilet(27.6, 5, 'right')
    # Laundry with storage.
    p.laundry(22.6, 16.4)
    p.wardrobe(26.4, 12.2, 28.8, 18.72)
    # Bedrooms: headboards on the right wall, a closet each on the hall wall.
    p.bed(33.2, 2.2, 39.72, 7.2, 'right')
    p.nightstand(38.2, 0.5)
    p.nightstand(38.2, 7.3)
    p.wardrobe(29.18, 0.28, 31.2, 6.8)
    p.bed(33.2, 11.8, 39.72, 16.8, 'right')
    p.nightstand(38.2, 10.1)
    p.nightstand(38.2, 16.9)
    p.wardrobe(29.18, 12.2, 31.2, 18.72)
    p.window(32.5, 0, 37, 0)
    p.window(32.5, 19, 37, 19)
    p.window(23.6, 0, 26, 0)
    p.window(0, 1, 0, 4)
    p.window(1.5, 19, 5, 19)
    p.slider(7.5, 11.5, 19)
    p.deck(6.8, 12.2)
    p.plant(1.2, 15.8)
    p.plant(9, 1.4)
    return p


def three_bed():
    """About 46 x 23 ft = 1,058 sq ft: primary suite on the left (bedroom, its own bath and a
    walk-in closet), great room in the middle, two bedrooms on the right off a hall with the
    shared bath and the laundry."""
    p = Plan(46, 23)
    p.floor(0, 0, 46, 23)
    p.floor(0, 14, 7.5, 23, TILE)
    p.floor(30, 0, 35, 8, TILE)
    p.floor(30, 15, 35, 23, TILE)
    p.shell()
    # Primary suite.
    p.wall(14, 0, 14, 23)
    p.wall(0, 14, 14, 14)
    p.wall(7.5, 14, 7.5, 23)
    p.door(14, 9, 14, 11.6, 'left')  # primary bedroom off the great room
    p.door(1.5, 14, 4, 14, 'down')  # primary bath
    p.door(9.5, 14, 12, 14, 'down')  # walk-in closet
    # Right wing.
    p.wall(30, 0, 30, 8)
    p.wall(30, 15, 30, 23)
    p.wall(30, 8, 35, 8)
    p.wall(30, 15, 35, 15)
    p.wall(35, 0, 35, 23)
    p.wall(35, 11.5, 46, 11.5)
    p.door(31, 8, 33.5, 8, 'up')  # shared bath
    p.door(31, 15, 33.5, 15, 'down')  # laundry
    p.door(35, 8.8, 35, 11, 'right')  # bedroom 2
    p.door(35, 14.4, 35, 12.1, 'right')  # bedroom 3
    # Great room: kitchen on the back wall, island, dining, then the living at the front.
    p.counter(15, 0.28, 29.8, 2.3, sink=20, cooktop=24, fridge=(27.6, 29.8))
    p.island(17.5, 5.4, 26.5, 7.6, 4)
    p.table(18.5, 10.6, 25.5, 13.2, [('top', 3), ('bottom', 3)])
    p.rug(20.5, 15.8, 29.2, 21.6)
    p.sofa(21.2, 15.6, 28.8, 18.4, 'down')
    p.coffee(23.4, 19, 26.6, 20.4)
    p.tv(22.4, 21.3, 27.6, 22.72, 'bottom')
    # Primary bedroom: bed on the left wall, window on the back wall.
    p.bed(0.28, 4.5, 7, 9.5, 'left')
    p.nightstand(0.5, 2.8)
    p.nightstand(0.5, 9.7)
    p.rect(11.6, 3, 13.82, 8, WOODF)  # dresser on the wall facing the bed
    p.shower(0.28, 19.4, 4, 22.72)
    p.vanity(5.6, 15.4, 7.32, 19)
    p.toilet(5.8, 21.4, 'bottom')
    p.wardrobe(7.68, 18.6, 13.82, 22.72)
    p.wardrobe(12, 14.18, 13.82, 18.4)
    # Shared bath and laundry.
    p.tub(30.18, 0.28, 34.82, 2.7)
    p.vanity(30.18, 4.4, 31.8, 7.4)
    p.toilet(33.6, 6.2, 'right')
    p.laundry(30.2, 20.4)
    # Bedrooms 2 and 3.
    p.bed(39.2, 3, 45.72, 8, 'right')
    p.nightstand(44.2, 1.3)
    p.nightstand(44.2, 8.1)
    p.wardrobe(35.18, 0.28, 37.2, 8.3)
    p.bed(39.2, 15, 45.72, 20, 'right')
    p.nightstand(44.2, 13.3)
    p.nightstand(44.2, 20.1)
    p.wardrobe(35.18, 15.2, 37.2, 22.72)
    p.window(2.5, 0, 9, 0)
    p.window(38.5, 0, 43, 0)
    p.window(38.5, 23, 43, 23)
    p.window(31, 0, 33.5, 0)
    p.window(0, 15.5, 0, 18)
    p.slider(15.5, 19.5, 23)
    p.deck(14.8, 20.2)
    p.plant(15.4, 14.6)
    p.plant(29, 14.6)
    return p


if __name__ == '__main__':
    out = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
    out.mkdir(parents=True, exist_ok=True)
    for name, fn in (('studio', studio), ('1bed', one_bed), ('2bed', two_bed), ('3bed', three_bed)):
        fn().save(out / f'sketch-{name}.png')
        print(out / f'sketch-{name}.png')
