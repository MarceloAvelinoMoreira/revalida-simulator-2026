"""Recover paragraph boundaries, emphasis and figures from the original PDF.
Run with Python + PyMuPDF after import-trilhas.py. No medical content is rewritten.
"""
import collections
import json
import pathlib
import re
import sys
import pymupdf

root = pathlib.Path(__file__).resolve().parents[1]
out = root / 'netlify-dist/assets/trilhas'
book = json.loads((out / 'index.json').read_text(encoding='utf-8'))
doc = pymupdf.open(str(out / 'original.pdf'))
figures = out / 'figures'
figures.mkdir(exist_ok=True)

def compact(s):
    return re.sub(r'\s|\u00ad', '', s)

counts = collections.Counter()
for trail in book['trails']:
    file = out / trail['file']
    data = json.loads(file.read_text(encoding='utf-8'))
    for record in data['pages']:
        page = doc[record['number'] - 1]
        blocks = []
        for b in page.get_text('dict')['blocks']:
            if b['type'] == 1:
                name = f'page-{record["number"]}-{b["number"]}.{b["ext"]}'
                (figures / name).write_bytes(b['image'])
                blocks.append({'kind': 'image', 'src': 'figures/' + name, 'width': b['width'], 'height': b['height']})
                counts['figures'] += 1
                continue
            text = ' '.join(''.join(s['text'] for s in line['spans']).strip() for line in b.get('lines', []))
            if not text.strip() or re.match(r'^(Página \d+ de \d+|\|\s*Márcio Gondim)', text):
                continue
            spans = []
            for line in b['lines']:
                for s in line['spans']:
                    if s['text']:
                        spans.append({'text': s['text'], 'bold': bool(s['flags'] & 16), 'italic': bool(s['flags'] & 2)})
                spans.append({'text': ' '})
            visible = [s for s in spans if s['text'].strip() and s['text'].strip() != '•']
            heading = bool(visible) and all(s.get('bold') for s in visible) and not text.startswith('•') and len(text) < 220
            kind = 'heading' if heading else 'bullet' if text.startswith('•') else 'paragraph'
            indent = min(3, max(0, round((b['bbox'][0] - 78) / 35))) if kind == 'bullet' else 0
            blocks.append({'kind': kind, 'spans': spans, 'indent': indent})
        # If the layout extractor differs beyond whitespace, keep the complete
        # original extraction instead. Never silently omit text to prettify it.
        text = ''.join(s['text'] for b in blocks for s in b.get('spans', []))
        record['layoutVerified'] = compact(text) == compact(record['text'])
        if record['layoutVerified']:
            record['blocks'] = blocks
            counts['structured'] += 1
        else:
            record['blocks'] = [b for b in blocks if b['kind'] == 'image']
            counts['fallback'] += 1
        counts['pages'] += 1
    file.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
print(json.dumps(dict(counts)))
