import json, os, numpy as np

for name in ['extractor_0', 'extractor_2']:
    with open(f'static/models/tfjs/{name}/model.json') as f:
        m = json.load(f)
    g = m['weightsManifest'][0]
    bin_path = f'static/models/tfjs/{name}/{g["paths"][0]}'
    bin_size = os.path.getsize(bin_path)
    last_w = g['weights'][-1]
    claimed_end = last_w['offset'] + last_w['size']
    print(f'\n{name}: bin={bin_size}, claimed_end={claimed_end}')
    bad = []
    for w in g['weights']:
        elems = 1
        for s in w['shape']:
            elems *= s
        f16_bytes = elems * 2
        if w['size'] != f16_bytes and elems > 1:
            bad.append((w['name'], w['size'], f16_bytes, elems * 4))
    if bad:
        print(f'  {len(bad)} MISMATCHES (name, size_in_manifest, expected_f16_bytes, expected_f32_bytes):')
        for b in bad[:10]:
            print(f'    {b}')
    else:
        print('  All weight sizes match float16 layout.')
