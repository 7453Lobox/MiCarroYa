from PIL import Image
from collections import Counter
import sys

def analyze(path):
    im = Image.open(path).convert('RGB')
    print(path, im.size)
    small = im.resize((100, 40))
    colors = Counter(small.getdata())
    print('top colors:', colors.most_common(12))
    chars = ' .:-=+*#%@'
    for y in range(40):
        row = ''
        for x in range(100):
            r, g, b = small.getpixel((x, y))
            lum = (r * 299 + g * 587 + b * 114) // 1000
            row += chars[min(9, lum * 10 // 256)]
        print(row)

for p in sys.argv[1:]:
    analyze(p)
