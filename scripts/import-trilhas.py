"""Import the supplied study book without changing its medical content.
Run with the bundled Python (pypdf); pass the source PDF as the only argument.
"""
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import sys
from pypdf import PdfReader

root = pathlib.Path(__file__).resolve().parents[1]
source = pathlib.Path(sys.argv[1])
pages = [p.extract_text() or '' for p in PdfReader(source).pages]
starts = [i for i, text in enumerate(pages) if re.search(r'^Trilha .+', text, re.M) and re.search(r'^Página 1 de ', text, re.M)]
assert len(starts) == 8, 'Unexpected trail structure'
out = root / 'netlify-dist/assets/trilhas'
out.mkdir(parents=True, exist_ok=True)
manifest = {'version': 1, 'source': source.name, 'author': 'Márcio Gondim', 'pageCount': len(pages), 'sha256': hashlib.sha256(source.read_bytes()).hexdigest(), 'trails': []}

def clean(text):
    return '\n'.join(re.sub(r'[ \t]+', ' ', line).strip() for line in text.splitlines() if not re.match(r'^\s*(Página \d+ de \d+|\|\s*Márcio Gondim)', line)).strip()

for n, start in enumerate(starts):
    end = starts[n + 1] if n + 1 < len(starts) else len(pages)
    title = re.search(r'^Trilha .+', pages[start], re.M)[0].strip()
    title = re.sub(r'\s*[–-]\s*\d+\s*$', '', title)
    index_count = 1
    while start + index_count < end and re.match(r'^\d+\.', clean(pages[start + index_count])):
        index_count += 1
    index = '\n'.join(clean(pages[i]) for i in range(start, start + index_count))
    topics = [re.sub(r'\s+', ' ', t).strip(' ;.') for t in re.findall(r'^\d+\.\s*(.*?)(?=^\d+\.|\Z)', index, re.M | re.S)]
    records = [{'number': i + 1, 'text': clean(pages[i])} for i in range(start, end)]
    for p in records:
        p['heading'] = next((line for line in p['text'].splitlines() if line.strip()), 'Página sem texto extraível')[:180]
        if not p['text']:
            p['image'] = f'page-{p["number"]}.png'
            if len(sys.argv) > 2:
                subprocess.run([sys.argv[2], '-c', 'import fitz,sys; d=fitz.open(sys.argv[1]); d[int(sys.argv[2])-1].get_pixmap(matrix=fitz.Matrix(1.5,1.5)).save(sys.argv[3])', str(source), str(p['number']), str(out / p['image'])], check=True)
            assert (out / p['image']).exists(), 'Supply a Python executable with PyMuPDF as second argument to render image-only pages'
    trail = {'id': f'trilha-{n+1}', 'title': title, 'start': start + 1, 'end': end, 'topics': topics, 'indexPages': index_count, 'file': f'trilha-{n+1}.json'}
    manifest['trails'].append(trail)
    (out / trail['file']).write_text(json.dumps({'pages': records}, ensure_ascii=False), encoding='utf-8')
    print(f'{trail["id"]}: pages {start+1}-{end}; {len(topics)} topics')
(out / 'index.json').write_text(json.dumps(manifest, ensure_ascii=False), encoding='utf-8')
shutil.copyfile(source, out / 'original.pdf')
print('Imported all trail pages; cover and attribution retained in original.pdf')
