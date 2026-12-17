#!/usr/bin/env python3
"""
Legacy Builders' own floor-plan sketches (step 1, "Select a model."), redrawn 2026-12-17 so the
front wall matches the exterior renders in step 2 (owner: "the models ... dont match the layout
shown on the exterior cuz the exterior has a sliding door and i like that").

Every Legacy exterior (public/estimator/legacy-builders/ext-*.webp) shows, left to right along the
front: a wide sliding glass door into the living room, the front entry door near the middle, and
the bedroom (or laundry) windows on the right; the studio has nothing right of its door. So each
plan's bottom (front) wall now has the slider on the left, a hinged entry door near the middle and
the windows on the right, with no deck (the renders have a lawn and a path, not a deck). The rest
of each layout keeps the rules of scripts/legacy-builders-plan-sketches.py (sofa facing the TV,
beds against a wall with a nightstand each side, one bath reached without crossing a bedroom).

HomeQuote's own /estimator/adu keeps the original sketches and renders.

Rendered with kie.ai nano-banana-pro (2K, 3:2) from each sketch, with the shared PLAN_RENDER prompt in
scripts/generate-legacy-builders-adu-photos.mjs minus its deck line, plus: "THE FRONT (bottom) WALL must
match the diagram exactly: on the LEFT a WIDE SLIDING GLASS DOOR..., near the MIDDLE a single hinged
front entry door opening onto a small light concrete landing..., and the windows to the right exactly
where the diagram shows them. No deck." (the studio also: no window on its front wall). Output:
public/estimator/legacy-builders/plan-<model>(-sm).webp.

Usage: python3 scripts/legacy-builders-plan-sketches-front.py <out_dir>  -> sketch-<model>.png
"""
import importlib.util
import sys
from pathlib import Path

_spec = importlib.util.spec_from_file_location('plans', Path(__file__).with_name('legacy-builders-plan-sketches.py'))
plans = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(plans)
Plan, TILE, WOODF = plans.Plan, plans.TILE, plans.WOODF


def slider(p, x0, x1, y):
    """A wide sliding glass door in the front wall, drawn as two overlapping glass panels so it reads clearly."""
    p.opening(x0, y, x1, y, plans.EXT, plans.WOOD)
    mid = (x0 + x1) / 2
    p.rect(x0, y - 0.22, mid + 0.25, y - 0.02, plans.WIN, plans.DARK, 3)
    p.rect(mid - 0.25, y + 0.02, x1, y + 0.22, plans.WIN, plans.DARK, 3)
    p.rect(x0 - 0.1, y - 0.3, x0 + 0.1, y + 0.3, plans.DARK)
    p.rect(x1 - 0.1, y - 0.3, x1 + 0.1, y + 0.3, plans.DARK)


def landing(p, x0, x1):
    """A small concrete landing outside the front entry door (the renders' path ends at the door)."""
    p.rect(x0, p.h + plans.EXT / 2, x1, p.h + 1.6, (214, 212, 206), (170, 168, 160), 2)


def studio():
    """25 x 14 ft: one room; slider into the living area, entry door right of centre, bath front right."""
    p = Plan(25, 14)
    p.floor(0, 0, 25, 14)
    p.floor(17, 8, 25, 14, TILE)
    p.shell()
    p.wall(17, 8, 25, 8)
    p.wall(17, 8, 17, 14)
    p.door(17, 13.4, 17, 10.6, 'right')  # bath, off the room
    p.counter(3, 0.28, 12.5, 2.3, sink=6, cooktop=9.5, fridge=(10.6, 12.5))
    p.rug(2.2, 3.6, 7.8, 10.4)
    p.tv(0.28, 4, 1.7, 10, 'left')
    p.coffee(3.2, 5.6, 4.8, 8.4)
    p.sofa(5.8, 3.8, 8.6, 10.2, 'left')
    p.table(10.2, 5.2, 13, 7.6, [('left', 1), ('right', 1)])
    p.bed(18, 1.6, 24.72, 6.6, 'right')
    p.nightstand(23.2, 0.28)
    p.nightstand(23.2, 6.6)
    p.wardrobe(14, 0.28, 17.6, 2.3)
    p.vanity(18, 8.18, 20.4, 9.8)
    p.toilet(21.9, 9.5, 'top')
    p.shower(21.8, 11, 24.72, 13.72)
    p.window(19.2, 0, 22.8, 0)
    p.window(0, 1, 0, 3)
    # Front: slider (left), entry door (right of centre), nothing to its right.
    slider(p, 2.5, 8.5, 14)
    p.door(16.4, 14, 13.6, 14, 'up', t=plans.EXT)
    landing(p, 13.2, 16.8)
    p.plant(1.2, 1.3)
    p.plant(1.2, 12.7)
    return p


def one_bed():
    """32 x 16 ft: great room on the left; bedroom at the front right (its window on the front),
    bath at the back right off a short hall from the great room."""
    p = Plan(32, 16)
    p.floor(0, 0, 32, 16)
    p.floor(24, 0, 32, 6, TILE)
    p.shell()
    p.wall(20, 0, 20, 16)  # great room | right wing
    p.wall(20, 6, 32, 6)  # hall + bath | bedroom
    p.wall(24, 0, 24, 6)  # hall | bath
    p.opening(20, 1.4, 20, 4.6, plans.INT, plans.WOOD)  # great room -> hall
    p.door(21, 6, 23.6, 6, 'down')  # bedroom, off the hall
    p.door(24, 1.2, 24, 3.8, 'right')  # bath, off the hall
    # Great room: kitchen on the back wall, dining in the middle, living on the left.
    p.counter(9, 0.28, 19.8, 2.3, sink=13, cooktop=16.5, fridge=(17.8, 19.8))
    p.table(11.4, 6, 16.2, 8.4, [('top', 2), ('bottom', 2), ('left', 1), ('right', 1)])
    p.rug(2.2, 4.2, 8.8, 12.8)
    p.tv(0.28, 5, 1.7, 12, 'left')
    p.coffee(3.4, 7, 5.2, 10)
    p.sofa(6.2, 4.8, 9, 12.2, 'left')
    # Bath: tub on the right wall, vanity and toilet.
    p.tub(29.3, 0.28, 31.72, 5.72)
    p.vanity(24.2, 0.28, 26.8, 1.9)
    p.toilet(26.6, 4.7, 'bottom')
    # Bedroom: headboard on the right wall, closet on the great-room wall.
    p.bed(25.2, 8.4, 31.72, 13.4, 'right')
    p.nightstand(30.2, 6.7)
    p.nightstand(30.2, 13.5)
    p.wardrobe(20.18, 9, 22.3, 15.72)
    p.window(26.5, 0, 28.8, 0)
    p.window(0, 1, 0, 3.5)
    # Front: slider (left), entry door (middle), bedroom window (right).
    slider(p, 2.5, 8.5, 16)
    p.door(16.6, 16, 13.8, 16, 'up', t=plans.EXT)
    landing(p, 13.4, 17)
    p.window(25.5, 16, 29.5, 16)
    p.plant(1.2, 13.8)
    p.plant(8, 1.4)
    return p


def two_bed():
    """40 x 19 ft: great room on the left; hall with the bath (back) and laundry (front); two
    bedrooms on the right, the front one with its window on the front wall."""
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
    p.door(23, 7, 25.6, 7, 'up')
    p.door(23, 12, 25.6, 12, 'down')
    p.door(29, 7.1, 29, 9.2, 'right')
    p.door(29, 11.9, 29, 9.8, 'right')
    p.counter(10, 0.28, 21.8, 2.3, sink=14, cooktop=17.5, fridge=(19.6, 21.8))
    p.island(12.5, 5.2, 19, 7.4, 3)
    p.table(13.4, 10.8, 18.4, 13.2, [('top', 2), ('bottom', 2), ('left', 1), ('right', 1)])
    p.rug(2.2, 5, 9.2, 14)
    p.tv(0.28, 5.8, 1.7, 13.2, 'left')
    p.coffee(3.6, 8, 5.4, 11)
    p.sofa(6.4, 5.6, 9.2, 13.4, 'left')
    p.tub(22.18, 0.28, 27.2, 2.7)
    p.vanity(22.18, 3.4, 23.8, 5.8)
    p.toilet(27.6, 5, 'right')
    p.laundry(22.6, 16.4)
    p.wardrobe(26.4, 12.2, 28.8, 18.72)
    p.bed(33.2, 2.2, 39.72, 7.2, 'right')
    p.nightstand(38.2, 0.5)
    p.nightstand(38.2, 7.3)
    p.wardrobe(29.18, 0.28, 31.2, 6.8)
    p.bed(33.2, 11.8, 39.72, 16.8, 'right')
    p.nightstand(38.2, 10.1)
    p.nightstand(38.2, 16.9)
    p.wardrobe(29.18, 12.2, 31.2, 18.72)
    p.window(32.5, 0, 37, 0)
    p.window(23.6, 0, 26, 0)
    p.window(0, 1, 0, 4)
    # Front: slider (left), entry door (middle), laundry and bedroom windows (right).
    slider(p, 2.5, 8.5, 19)
    p.door(18.2, 19, 15.4, 19, 'up', t=plans.EXT)
    landing(p, 15, 18.6)
    p.window(24, 19, 26.2, 19)
    p.window(32.5, 19, 37, 19)
    p.plant(1.2, 15.8)
    p.plant(9, 1.4)
    return p


def three_bed():
    """46 x 23 ft: primary suite on the left, great room in the middle (slider and entry door on
    its front wall), two bedrooms on the right with the laundry and bedroom windows on the front."""
    p = Plan(46, 23)
    p.floor(0, 0, 46, 23)
    p.floor(0, 14, 7.5, 23, TILE)
    p.floor(30, 0, 35, 8, TILE)
    p.floor(30, 15, 35, 23, TILE)
    p.shell()
    p.wall(14, 0, 14, 23)
    p.wall(0, 14, 14, 14)
    p.wall(7.5, 14, 7.5, 23)
    p.door(14, 9, 14, 11.6, 'left')
    p.door(1.5, 14, 4, 14, 'down')
    p.door(9.5, 14, 12, 14, 'down')
    p.wall(30, 0, 30, 8)
    p.wall(30, 15, 30, 23)
    p.wall(30, 8, 35, 8)
    p.wall(30, 15, 35, 15)
    p.wall(35, 0, 35, 23)
    p.wall(35, 11.5, 46, 11.5)
    p.door(31, 8, 33.5, 8, 'up')
    p.door(31, 15, 33.5, 15, 'down')
    p.door(35, 8.8, 35, 11, 'right')
    p.door(35, 14.4, 35, 12.1, 'right')
    # Great room: kitchen on the back wall, island, dining, living at the front left (TV on the suite wall).
    p.counter(15, 0.28, 29.8, 2.3, sink=20, cooktop=24, fridge=(27.6, 29.8))
    p.island(17.5, 5.4, 26.5, 7.6, 4)
    p.table(19.5, 10.6, 26.5, 13.2, [('top', 3), ('bottom', 3)])
    p.rug(15.6, 15.4, 22.6, 21.8)
    p.tv(14.18, 15.2, 15.6, 22, 'left')
    p.coffee(17, 17.2, 18.8, 20)
    p.sofa(19.8, 15, 22.6, 22.2, 'left')
    p.bed(0.28, 4.5, 7, 9.5, 'left')
    p.nightstand(0.5, 2.8)
    p.nightstand(0.5, 9.7)
    p.rect(11.6, 3, 13.82, 8, WOODF)
    p.shower(0.28, 19.4, 4, 22.72)
    p.vanity(5.6, 15.4, 7.32, 19)
    p.toilet(5.8, 21.4, 'bottom')
    p.wardrobe(7.68, 18.6, 13.82, 22.72)
    p.wardrobe(12, 14.18, 13.82, 18.4)
    p.tub(30.18, 0.28, 34.82, 2.7)
    p.vanity(30.18, 4.4, 31.8, 7.4)
    p.toilet(33.6, 6.2, 'right')
    p.laundry(30.2, 20.4)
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
    p.window(31, 0, 33.5, 0)
    p.window(0, 15.5, 0, 18)
    # Front: slider (left of the great room), entry door (middle), laundry and bedroom windows (right).
    slider(p, 15.6, 21.6, 23)
    p.door(27.4, 23, 24.6, 23, 'up', t=plans.EXT)
    landing(p, 24.2, 27.8)
    p.window(31.2, 23, 33.6, 23)
    p.window(38.5, 23, 43, 23)
    p.plant(28.8, 14.6)
    p.plant(15.2, 3.2)
    return p


if __name__ == '__main__':
    out = Path(sys.argv[1] if len(sys.argv) > 1 else '.')
    out.mkdir(parents=True, exist_ok=True)
    for name, fn in (('studio', studio), ('1bed', one_bed), ('2bed', two_bed), ('3bed', three_bed)):
        fn().save(out / f'sketch-{name}.png')
        print(out / f'sketch-{name}.png')
