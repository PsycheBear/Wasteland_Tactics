"""Make small web copies of trait badges without modifying generated originals."""
import hashlib
import json
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
folder = root / 'public/images/traits/v13'
ids = ['brotherhood', 'railroad', 'goodneighbor', 'minutemen', 'institute', 'cabot',
       'wastelander', 'vault-dweller', 'atom-cats', 'vanguard', 'sniper', 'caster', 'medic']
records = []
for trait_id in ids:
    source = folder / f'{trait_id}.png'
    target = source.with_suffix('.webp')
    with Image.open(source) as original:
        if original.mode != 'RGBA' or original.getextrema()[3] != (0, 255):
            raise ValueError(f'{trait_id} needs real transparent alpha')
        runtime = original.copy()
        runtime.thumbnail((256, 256), Image.Resampling.LANCZOS)
        runtime.save(target, 'WEBP', quality=92, method=6)
        records.append(dict(id=trait_id, source=str(source.relative_to(root)).replace('\\', '/'),
                            runtime=str(target.relative_to(root)).replace('\\', '/'),
                            sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                            sourceSize=original.size, runtimeSize=runtime.size,
                            runtimeBytes=target.stat().st_size))
report = dict(generator='Built-in ImageGen', processing='Pillow format/size optimization only; original PNGs unchanged',
              promptSets=[f'docs/art/trait-generation-{group}-v13.json' for group in 'abc'], assets=records)
(root / 'docs/art/trait-assets-v13.json').write_text(json.dumps(report, indent=2) + '\n')
print(f'Prepared {len(records)} transparent badges: {sum(record["runtimeBytes"] for record in records):,} runtime bytes.')
