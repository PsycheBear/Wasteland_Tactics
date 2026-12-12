"""Trace source alpha into articulated meshes without modifying generated PNGs.

Run from the repository root with Python, Pillow, numpy and opencv-python.
Each source atlas is shared by its characters; UVs remain global image pixels.
Art-specific normalized masks live in docs/art/rig-*-v7.json.
Use --raiders to trace just the two v17 opponents into illustratedRaiders.json.
"""
import argparse
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--allow-partial', action='store_true')
parser.add_argument('--raiders', action='store_true', help='Trace the v17 raider atlas separately from the recruit roster.')
args = parser.parse_args()
threshold = 192  # Solid ink/paint, excluding generation's faint alpha halo.


def contours(mask, offset):
    rings, hierarchy = cv2.findContours(mask.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    result = []
    for ring in rings:
        if abs(cv2.contourArea(ring)) < 6:
            continue
        simplified = cv2.approxPolyDP(ring, .65, True).reshape(-1, 2)
        if len(simplified) >= 3:
            result.append((simplified + np.array(offset)).tolist())
    return result


def build(job, unit_id, index, config):
    path = ROOT / job['output']
    rgba = np.asarray(Image.open(path).convert('RGBA'))
    height, width = rgba.shape[:2]
    cols, rows = (2, 1) if len(job['ids']) == 2 else (2, 2)
    left, right = index % cols * width // cols, (index % cols + 1) * width // cols
    top, bottom = index // cols * height // rows, (index // cols + 1) * height // rows
    alpha = (rgba[top:bottom, left:right, 3] >= threshold).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(alpha, 8)
    keep = np.zeros_like(alpha)
    for label in range(1, count):
        if stats[label, cv2.CC_STAT_AREA] >= 30:
            keep[labels == label] = 1
    ys, xs = np.nonzero(keep)
    if not len(xs):
        raise ValueError(f'{unit_id}: empty cell')
    x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
    local = keep[y0:y1, x0:x1]
    bw, bh = x1 - x0, y1 - y0
    offset = [left + x0, top + y0]

    def point(p):
        return [round(offset[0] + p[0] * bw, 2), round(offset[1] + p[1] * bh, 2)]

    def polygon(points):
        mask = np.zeros_like(local)
        if not points:
            return mask
        pixels = np.round(np.array(points) * [bw, bh]).astype(np.int32)
        cv2.fillPoly(mask, [pixels], 1)
        return mask & local

    head = config.get('headRect', [.22, 0, .78, .265])
    head_mask = polygon(config.get('headPolygon', [[head[0], head[1]], [head[2], head[1]], [head[2], head[3]], [head[0], head[3]]]))
    masks = [('head', head_mask, config.get('headPivot', [.5, head[3]]))]
    if config.get('kind') == 'quadruped':
        # Dedicated dog anatomy, with legs and tails staying attached to the body.
        for name, poly, pivot in config.get('extraParts', []):
            masks.append((name, polygon(poly), pivot))
    else:
        left_poly = config.get('leftArmPolygon', [[0,.27],[.26,.27],[.34,.36],[.23,.59],[0,.67]])
        right_poly = config.get('rightArmPolygon', [[.72,.27],[1,.27],[1,.75],[.78,.66],[.66,.37]])
        masks += [('left-upperarm', polygon(left_poly), config.get('leftShoulder', [.27,.30])),
                  ('right-upperarm', polygon(right_poly), config.get('rightShoulder', [.73,.30]))]
        leg_top, split = config.get('legMaskTopY', .59), config.get('legSplitX', .51)
        pivots = config.get('legPivots', [[.37,config.get('hipY',.57)],[.64,config.get('hipY',.57)]])
        masks += [('left-leg', polygon([[0,leg_top],[split,leg_top],[split,1],[0,1]]), pivots[0]),
                  ('right-leg', polygon([[split,leg_top],[1,leg_top],[1,1],[split,1]]), pivots[1])]

    # Earlier masks own equipment and raised limbs before legs are assigned.
    assigned = np.zeros_like(local)
    owned = []
    for name, mask, pivot in masks:
        exclusive = mask & (1 - assigned)
        assigned |= exclusive
        owned.append((name, exclusive, pivot))
    body = local & (1 - assigned)
    parts = []
    kernel = np.ones((3,3), np.uint8)
    body_pivot = config.get('bodyPivot', [.5,.49])
    for index, (name, mask, pivot) in enumerate([('torso', body, body_pivot), *owned]):
        # Two-pixel overlaps at joint boundaries preserve the neutral silhouette.
        mask = cv2.dilate(mask, kernel, iterations=1) & local
        rings = contours(mask, offset)
        if not rings:
            continue
        parts.append(dict(name=name, parent=None if name == 'torso' else 'torso',
                          pivot=point(pivot), depth=.025, z=round(index * .001, 4), contours=rings))
    result = dict(url=job['output'].removeprefix('public/'), width=width, height=height,
                  bounds=[*offset,bw,bh], worldHeight=config.get('worldHeight',2.6),
                  motionScale=config.get('motionScale',.28), motionStyle='painted-body', parts=parts)
    report = dict(unit=unit_id, atlas=job['output'], cell=[left,top,right-left,bottom-top],
                  bounds=result['bounds'], parts=len(parts), opaquePixels=int(local.sum()),
                  contourPoints=sum(len(ring) for part in parts for ring in part['contours']))
    return result, report


if args.raiders:
    jobs = [json.loads((ROOT / 'docs/art/raiders-v17.json').read_text(encoding='utf-8'))]
    parameters = json.loads((ROOT / 'docs/art/rig-raiders-v17.json').read_text(encoding='utf-8'))['units']
    if set(jobs[0]['ids']) != {'raider-1', 'raider-2'} or set(jobs[0]['ids']) != set(parameters):
        raise ValueError('The raider atlas and fitted masks must cover both opponents.')
    roster = {}
else:
    jobs = []
    for group in 'abc':
        doc = json.loads((ROOT / f'docs/art/imagegen-roster-{group}-v7.json').read_text())
        for job in doc.get('jobs', doc.get('atlases', [])):
            if 'ids' not in job:
                job['ids'] = job.get('units', job.get('unitIds'))
            jobs.append(job)
    parameters = {}
    for path in sorted((ROOT / 'docs/art').glob('rig-*-v7.json')):
        doc = json.loads(path.read_text())
        parameters.update(doc.get('units', doc))
    roster = {'piper': json.loads((ROOT / 'public/models/illustrated/piper-v6.json').read_text())}
report = []
for job in jobs:
    if not (ROOT / job['output']).exists():
        if args.allow_partial and not args.raiders:
            continue
        raise FileNotFoundError(job['output'])
    for index, unit_id in enumerate(job['ids']):
        roster[unit_id], entry = build(job, unit_id, index, parameters.get(unit_id, {}))
        report.append(entry)
if args.raiders:
    for unit_id, entry in roster.items():
        if len(entry['parts']) != 6 or entry['bounds'] != parameters[unit_id]['bounds']:
            raise ValueError(f'{unit_id}: expected six layers within the fitted alpha bounds.')
    (ROOT / 'src/data/illustratedRaiders.json').write_text(json.dumps(roster,separators=(',',':'))+'\n')
else:
    if not args.allow_partial and len(roster) != 39:
        raise ValueError(f'Expected 39 identities, found {len(roster)}')
    (ROOT / 'src/data/illustratedRoster.json').write_text(json.dumps(roster,separators=(',',':'))+'\n')
    (ROOT / 'docs/art/illustrated-roster-v7-validation.json').write_text(json.dumps(dict(
        generator='scripts/build-illustrated-roster.py', alphaThreshold=threshold,
        count=len(roster), sourceImagesUnmodified=True, units=report), indent=2)+'\n')
print(f'Traced {len(roster)} identities; {sum(x["contourPoints"] for x in report)} contour points.')
