#!/usr/bin/env python3
"""Parse uiautomator dump, output tap coordinates for login automation."""
import re, sys

xml = open(sys.argv[1], encoding='utf-8').read()
nodes = re.findall(r'<node[^>]*>', xml)

def bounds(n):
    m = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
    if not m:
        return None
    return (int(m.group(1)), int(m.group(2)), int(m.group(3)), int(m.group(4)))

edits = [b for n in nodes if 'class="android.widget.EditText"' in n for b in [bounds(n)] if b]
btn = None
for n in nodes:
    t = re.search(r'text="([^"]*)"', n)
    if t and ('Lanjutkan' in t.group(1) or 'phone' in t.group(1).lower() or 'telepon' in t.group(1)):
        b = bounds(n)
        if b:
            btn = b
print('EDITS:', edits, 'BTN:', btn)
lines = []
for b in edits:
    lines.append(f"{(b[0]+b[2])//2} {(b[1]+b[3])//2}")
if btn:
    lines.append(f"BTN {(btn[0]+btn[2])//2} {(btn[1]+btn[3])//2}")
with open('coords.txt', 'w') as f:
    f.write('\n'.join(lines) + '\n')
