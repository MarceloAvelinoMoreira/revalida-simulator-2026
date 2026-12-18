"""Transcribe the supplied TPI4_2026-2.pdf without reusing unrelated partial items."""
import json,pathlib,re,unicodedata
import pymupdf

root=pathlib.Path(__file__).resolve().parents[1]
pdf=pymupdf.open('C:/Users/2212040117/Downloads/TPI4_2026-2.pdf')
assert len(pdf)==50
def page(i):
    lines=pdf[i].get_text().splitlines()
    if lines and lines[-1].strip()==str(i+1):lines.pop()
    if lines and lines[0].strip()==str(i+1):lines.pop(0)
    return '\n'.join(l for l in lines if l.strip() not in ['COMENTÁRIOS DAS QUESTÕES','CLÍNICA MÉDICA','CIRURGIA GERAL','GINECOLOGIA E OBSTETRÍCIA','PEDIATRIA','SAÚDE COLETIVA E MEDICINA DE FAMÍLIA'] and not re.fullmatch(r'Questões \d+–\d+',l.strip()))
def clean(t):
    t=unicodedata.normalize('NFKC',t).replace('\xad','')
    prefixes={'pré','pós','recém','não','anti','beta','alfa','materno','médico','pronto','risco','custo'}
    t=re.sub(r'([\wÀ-ÿ]+)[\-‐]\s*\n\s*([\wÀ-ÿ])',lambda m:m[1]+('-' if m[1].lower() in prefixes else '')+m[2],t)
    return ' '.join(t.split())
keys={int(n):a for n,a in re.findall(r'\b(\d{2,3})\s+([ABCD])\b',page(24))}
assert set(keys)==set(range(1,101))
topics={}
for n in range(1,101):
    topic=re.search(r'(?m)^'+f'{n:02}'+r'\n([^\n]+(?:\n[^\d\n][^\n]*)*)\n\d{1,2}$',page(1))
    assert topic,('topic',n)
    topics[n]=clean(topic[1])
assert set(topics)==set(keys),('topics',len(topics))
parts=re.split(r'QUESTÃO (\d{2,3})\s*\nGabarito:\s*([ABCD])\s*\nVOLTAR À QUESTÃO\s*\n','\n'.join(page(i) for i in range(25,50)))
comments={}
for i in range(1,len(parts),3):
    n=int(parts[i]);assert keys[n]==parts[i+1]
    text=clean(parts[i+2]);tax=re.match(r'^(.+?) · (.+?) · ',text);assert tax,('taxonomy',n)
    assert len(text)>250
    comments[n]={'comment':text,'taxonomy':[tax[1],tax[2],topics[n]]}
assert set(comments)==set(keys)
parts=re.split(r'QUESTÃO (\d{2,3})\s*\n','\n'.join(page(i) for i in range(2,24)))
questions=[]
for i in range(1,len(parts),2):
    n=int(parts[i]);body=re.sub(r'^(?:VER RESPOSTA|COMENTÁRIO)\s*\n','',parts[i+1]);body=re.sub(r'^COMENTÁRIO\s*\n','',body)
    options=re.split(r'(?m)^\(([ABCD])\)\s*',body)
    assert options[1::2]==list('ABCD'),('options',n,options[1::2])
    area=next(a for end,a in [(20,'clinica_medica'),(40,'cirurgia'),(60,'ginecologia_obstetricia'),(80,'pediatria'),(100,'medicina_preventiva')] if n<=end)
    q={'n':n,'text':clean(options[0]),'opts':[clean(o) for o in options[2::2]],'answer':keys[n],'area':area,**comments[n]}
    assert len(q['text'])>60 and all(q['opts']);questions.append(q)
assert [q['n'] for q in questions]==list(range(1,101))
for pi,n in [(2,4),(4,14),(8,33),(21,93)]:
    images=[b for b in pdf[pi].get_text('dict')['blocks'] if b['type']==1];assert len(images)==1
    image=images[0];rel=f'assets/tpi-2026-2-tpi4/question-{n:03}.{image["ext"]}';target=root/'netlify-dist'/rel;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(image['image']);questions[n-1]['image']=rel
target=root/'tmp/audit-new-exams/tpi4-full-prepared.json';target.write_text(json.dumps(questions,ensure_ascii=False,indent=2),encoding='utf8')
print('100 questions, 400 alternatives, 100 matching comment/table keys, 100 source comments, 4 images.')
