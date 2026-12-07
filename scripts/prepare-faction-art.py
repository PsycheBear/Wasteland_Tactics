"""Create compact transparent faction badges; preserve ImageGen originals."""
import hashlib
import json
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
folder = root / 'public/images/traits/v15'
ids = ['brotherhood', 'railroad', 'goodneighbor', 'minutemen', 'institute',
       'cabot', 'wastelander', 'vault-dweller', 'atom-cats']
records = []
for faction_id in ids:
    source = folder / f'{faction_id}.png'
    target = source.with_suffix('.webp')
    with Image.open(source) as original:
        if original.width != original.height:
            raise ValueError(f'{faction_id} must be square')
        if original.mode != 'RGBA' or original.getextrema()[3] != (0, 255):
            raise ValueError(f'{faction_id} needs genuine transparent alpha')
        if any(original.getpixel(corner)[3] for corner in
               [(0, 0), (0, original.height - 1), (original.width - 1, 0),
                (original.width - 1, original.height - 1)]):
            raise ValueError(f'{faction_id} needs transparent outer corners')
        center = original.getchannel('A').crop((original.width // 4, original.height // 4,
                                               original.width * 3 // 4, original.height * 3 // 4))
        if center.getextrema()[0] < 64:
            raise ValueError(f'{faction_id} has an unintended hole in the enamel face')
        runtime = original.copy()
        runtime.thumbnail((256, 256), Image.Resampling.LANCZOS)
        runtime.save(target, 'WEBP', quality=92, method=6)
        records.append(dict(id=faction_id, source=source.relative_to(root).as_posix(),
                            runtime=target.relative_to(root).as_posix(),
                            sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                            sourceSize=original.size, runtimeSize=runtime.size,
                            runtimeBytes=target.stat().st_size))

report = dict(version=15, generator='Built-in ImageGen',
              processing='Pillow format/size optimization only; original PNGs unchanged',
              promptSets=[f'docs/art/faction-generation-{group}-v15.json' for group in 'abc'],
              reusedMinutemen='docs/art/minutemen-flag-v14.json', assets=records)
(root / 'docs/art/faction-assets-v15.json').write_text(json.dumps(report, indent=2) + '\n')
print(f'Prepared {len(records)} transparent faction badges: '
      f'{sum(record["runtimeBytes"] for record in records):,} runtime bytes.')
