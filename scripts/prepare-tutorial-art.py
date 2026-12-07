"""Produce web-sized copies of generated tutorial art; source PNGs stay unchanged."""
import hashlib
import json
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
folder = root / 'public/images/tutorial'
records = []
for name in ['01-welcome', '02-recruit', '03-deploy', '04-synergies', '05-upgrade', '06-equipment']:
    source = folder / f'{name}-v8.png'
    target = source.with_suffix('.webp')
    with Image.open(source) as original:
        image = original.convert('RGB')
        image.thumbnail((1200, 900), Image.Resampling.LANCZOS)
        image.save(target, 'WEBP', quality=90, method=6)
        records.append(dict(source=str(source.relative_to(root)).replace('\\','/'),
                            runtime=str(target.relative_to(root)).replace('\\','/'),
                            sourceSha256=hashlib.sha256(source.read_bytes()).hexdigest(),
                            sourceSize=original.size, runtimeSize=image.size,
                            runtimeBytes=target.stat().st_size))
report = dict(tool='Built-in ImageGen; Pillow format/size optimization only', sourcePixelsEdited=False,
              promptSets=['docs/art/imagegen-tutorial-a-v8.json','docs/art/imagegen-tutorial-b-v8.json'], assets=records)
(root / 'docs/art/tutorial-assets-v8.json').write_text(json.dumps(report, indent=2)+'\n')
print(f'Prepared {len(records)} illustrated pages: {sum(r["runtimeBytes"] for r in records):,} bytes total.')
