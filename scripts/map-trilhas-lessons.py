"""Map observed Dropbox titles to the PDF's ordered topics and chapter starts.
Input must be a browser-exported JSON list of title/url pairs; never synthesize URLs.
"""
import difflib
import json
import pathlib
import re
import sys
import unicodedata

root = pathlib.Path(__file__).resolve().parents[1]
assets = root / 'netlify-dist/assets/trilhas'
book = json.loads((assets / 'index.json').read_text(encoding='utf-8'))
videos = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))

def norm(text):
    text = ''.join(c for c in unicodedata.normalize('NFD', text.lower()) if not unicodedata.combining(c))
    text = re.sub(r'\b(visao geral|introducao|resumo|parte|doenca|doencas|sindrome|sindromes|de|da|do|das|dos|e|na|no|em|a|o)\b', ' ', text)
    return re.sub(r'[^a-z0-9]', '', text)

def score(topic, video, heading):
    candidates = [topic, topic.split(' (')[0], video]
    aliases = re.findall(r'\(([^)]+)\)', topic)
    candidates += [a for a in aliases if len(a) <= 15]
    a = norm(heading)
    return max((1.0 if a == norm(b) else difflib.SequenceMatcher(None, a, norm(b)).ratio()) for b in candidates if norm(b))

result = {'version':1, 'basis':'Nomes e links observados na pasta compartilhada; trilha e ordem confrontadas com o sumário do PDF.', 'trails':{}}
# Reviewed against the actual PDF chapter headings, not inferred from a score.
reviewed_starts = {(2,11):147, (2,29):226, (3,4):308, (7,25):995, (7,32):None}
report = []
for n, trail in enumerate(book['trails'],1):
    group = [v for v in videos if re.search(r'HD\s*-\s*00'+str(n)+r'\s*-', v['title'])]
    assert len(group) == len(trail['topics']), (trail['id'],len(group))
    pages = json.loads((assets / trail['file']).read_text(encoding='utf-8'))['pages'][trail['indexPages']:]
    titles = [re.sub(r'\.mp4$', '', re.sub(r'^.*?HARDWORK\s*-\s*\d+\s*-?\s*', '', v['title'])).strip() for v in group]
    # Ordered sequence alignment. The result remains a reviewable local record.
    weights = [[score(topic, titles[i], p['heading']) for p in pages] for i,topic in enumerate(trail['topics'])]
    dp = [[-1e6]*len(pages) for _ in group]
    parents = [[-1]*len(pages) for _ in group]
    for j in range(len(pages)): dp[0][j] = weights[0][j] if j == 0 else -1e6
    for i in range(1,len(group)):
        best, prev = -1e6,-1
        for j in range(len(pages)):
            if j and dp[i-1][j-1] > best: best,prev = dp[i-1][j-1],j-1
            dp[i][j] = best + weights[i][j]
            parents[i][j] = prev
    index = max(range(len(pages)), key=lambda j:dp[-1][j])
    positions = [index]
    for i in range(len(group)-1,0,-1): index = parents[i][index]; positions.append(index)
    positions.reverse()
    lessons = []
    for i,(topic,v,pos) in enumerate(zip(trail['topics'],group,positions)):
        lesson = {'id':f'{trail["id"]}-aula-{i+1}', 'topic':topic, 'videoTitle':v['title'], 'url':v['url'], 'startPage':pages[pos]['number'], 'endPage':pages[positions[i+1]]['number']-1 if i+1<len(positions) else trail['end'], 'sourceHeading':pages[pos]['heading'], 'titleScore':round(weights[i][pos],3)}
        lessons.append(lesson)
    for i, lesson in enumerate(lessons,1):
        if (n,i) in reviewed_starts:
            lesson['startPage'] = reviewed_starts[n,i]
        if lesson['startPage'] is None:
            lesson['endPage'] = None
            lesson['sourceHeading'] = None
            lesson['note'] = 'Aula disponível em vídeo; não foi localizado um capítulo de Dislipidemias no texto desta trilha no PDF fornecido.'
        else:
            lesson['sourceHeading'] = next(p['heading'] for p in pages if p['number'] == lesson['startPage'])
            following = next((v['startPage'] for v in lessons[i:] if v['startPage'] is not None), None)
            lesson['endPage'] = following - 1 if following else trail['end']
            # End pages are recalculated after all overrides below.
        report.append(f'{n}.{i:02} p{lesson["startPage"]}-{lesson["endPage"]} {lesson["titleScore"]:.2f} {lesson["topic"]} => {lesson["sourceHeading"]}')
    for i,lesson in enumerate(lessons):
        if lesson['startPage'] is not None:
            following = next((v['startPage'] for v in lessons[i+1:] if v['startPage'] is not None),None)
            lesson['endPage'] = following-1 if following else trail['end']
    result['trails'][trail['id']] = lessons
(root / 'tmp/trilhas/lessons-candidate.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
(root / 'tmp/trilhas/lessons-review.txt').write_text('\n'.join(report),encoding='utf-8')
print('\n'.join(line for line in report if float(line.split()[2]) < .75))
print(f'{len(report)} lesson mappings written for review')
if '--reviewed' in sys.argv:
    (assets / 'lessons.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Saved reviewed lesson links')
