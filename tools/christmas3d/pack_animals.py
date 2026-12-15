"""Pack the frames of all forest animals into one Phaser atlas.

    python pack_animals.py <frames_dir> <out_basename>

<frames_dir> holds one folder of animal_sprites.py frames per animal. One
sheet for all of them is one download and one texture on the GPU. Every frame
is cropped to what it shows; the JSON says where it lay in its square, so an
animal keeps its place from frame to frame. `meta.animals` has each one's feet
pivot, clips and `unit`, the px its longest side measures.
"""
import json, os, sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
WIDTH, PAD = 1024, 2
frames, animals = [], {}
for animal in sorted(os.listdir(src)):
    folder = os.path.join(src, animal)
    if not os.path.isdir(folder):
        continue
    meta = json.load(open(os.path.join(folder, 'pivot.json')))
    animals[animal] = {'pivot': meta['pivot'], 'clips': meta['clips'], 'unit': meta['unit'], 'facings': meta['facings']}
    for name in sorted(os.listdir(folder)):
        if not name.endswith('.png'):
            continue
        im = Image.open(os.path.join(folder, name)).convert('RGBA')
        box = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
        frames.append((animal + '_' + name[:-4], im.crop(box), box, im.size))

frames.sort(key=lambda f: (-f[1].height, f[0]))
x = y = row = 0
placed = {}
at = []
for name, im, box, size in frames:
    if x + im.width + PAD > WIDTH:
        x, y, row = 0, y + row + PAD, 0
    at.append((im, (x, y)))
    placed[name] = {'frame': {'x': x, 'y': y, 'w': im.width, 'h': im.height}, 'rotated': False, 'trimmed': True,
                    'spriteSourceSize': {'x': box[0], 'y': box[1], 'w': im.width, 'h': im.height}, 'sourceSize': {'w': size[0], 'h': size[1]}}
    x += im.width + PAD
    row = max(row, im.height)
sheet = Image.new('RGBA', (WIDTH, y + row), (0, 0, 0, 0))
for im, pos in at:
    sheet.paste(im, pos)
alpha = sheet.getchannel('A')
pal = sheet.convert('RGB').quantize(colors=200, method=Image.MEDIANCUT).convert('RGBA')
pal.putalpha(alpha)
pal.quantize(colors=256, method=Image.FASTOCTREE).save(out + '.png', optimize=True)
json.dump({'frames': placed, 'meta': {'image': os.path.basename(out) + '.png', 'size': {'w': sheet.width, 'h': sheet.height}, 'animals': animals}},
          open(out + '.json', 'w'), separators=(',', ':'))
print('%s.png %dx%d, %d frames, %d KB' % (out, sheet.width, sheet.height, len(frames), os.path.getsize(out + '.png') // 1024))
