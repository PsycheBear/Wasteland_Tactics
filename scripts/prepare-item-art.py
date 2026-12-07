"""Optimize generated item art and the corrected flag badge; retain original PNGs."""
import hashlib
import json
import re
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
ids = re.findall(r'^  ([a-z0-9_]+): \{', (root / 'src/data/items.js').read_text(), re.M)
if len(ids) != 32 or len(set(ids)) != len(ids):
    raise ValueError('Expected all 7 components and 25 completed items')
records = []
for item_id in ids:
    source = root / f'public/images/items/v14/{item_id}.png'
    target = source.with_suffix('.webp')
    with Image.open(source) as original:
        if original.width != original.height:
            raise ValueError(f'{item_id} is not square')
        if 'A' in original.getbands() and original.getextrema()[-1] != (255, 255):
            raise ValueError(f'{item_id} needs an opaque item backdrop')
        runtime = original.convert('RGB')
        runtime.thumbnail((256, 256), Image.Resampling.LANCZOS)
        runtime.save(target, 'WEBP', quality=92, method=6)
        records.append(dict(id=item_id, source=source.relative_to(root).as_posix(), runtime=target.relative_to(root).as_posix(),
                            sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(), sourceSize=original.size,
                            runtimeSize=runtime.size, runtimeBytes=target.stat().st_size))

source = root / 'public/images/traits/v14/minutemen.png'
target = source.with_suffix('.webp')
with Image.open(source) as original:
    if original.mode != 'RGBA' or original.getextrema()[3] != (0, 255):
        raise ValueError('Minutemen badge needs genuine transparent alpha')
    runtime = original.copy()
    runtime.thumbnail((256, 256), Image.Resampling.LANCZOS)
    runtime.save(target, 'WEBP', quality=92, method=6)
    flag_record = dict(source=source.relative_to(root).as_posix(), runtime=target.relative_to(root).as_posix(),
                       sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(), sourceSize=original.size,
                       runtimeSize=runtime.size, runtimeBytes=target.stat().st_size)

report = dict(generator='Built-in ImageGen', processing='Pillow format/size optimization only; originals unchanged',
              promptSets=[f'docs/art/item-generation-{group}-v14.json' for group in 'abcde'],
              items=records, minutemen=flag_record)
(root / 'docs/art/item-assets-v14.json').write_text(json.dumps(report, indent=2) + '\n')
print(f'Prepared {len(records)} item icons: {sum(record["runtimeBytes"] for record in records):,} bytes; flag badge {flag_record["runtimeBytes"]:,} bytes.')
