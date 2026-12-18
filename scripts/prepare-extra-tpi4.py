"""Prepare the two supplied exams from the reviewed audit, with original keys.
Source PDFs are read; only new exam media and an intermediate dataset are written.
"""
import json
import pathlib
import re
import pymupdf

root=pathlib.Path(__file__).resolve().parents[1]
review=json.loads((root/'output/auditoria-provas-2026-12-17/comparacao-completa.json').read_text(encoding='utf8'))
result=[]
for index,eid,label in [(1,'tpi-2026-2-extraordinario','TPI Extraordinário 2026.2'),(4,'tpi-2026-tpi4-sc-mfc','TPI 4 - Saúde Coletiva e MFC (parcial)')]:
    source=review['documents'][index]
    pdf=pymupdf.open(source['path'])
    incoming=[]
    for position,row in enumerate(source['questions']):
        comment_images=[]
        comment=row['comment']
        if index==1:
            comment=re.sub(r'^Gabarito:\s*[ABCD]\s+VOLTAR À QUESTÃO\s*','',comment)
            area=next(a for end,a in [(20,'clinica_medica'),(40,'cirurgia'),(60,'pediatria'),(80,'ginecologia_obstetricia'),(100,'medicina_preventiva')] if row['n']<=end)
            sub=re.match(r'(.+?) · (.+?) · ',comment)
            assert sub, ('taxonomy',row['n'])
            taxonomy=[sub[1],sub[2]]
            # The table of contents retains complete topic titles even when a
            # commentary taxonomy line wraps across columns.
            topic=re.search(r'(?m)^'+f'{row["n"]:02}'+r'\s+(.+?)\.{3,}',pdf[1].get_text())
            assert topic, ('topic',row['n'])
            taxonomy.append(' '.join(topic[1].split()))
        else:
            area='medicina_preventiva'
            first=pdf[row['sourcePage']-1].get_text().splitlines()[0]
            topic=first.split('|',1)[1].strip()
            taxonomy=['Saúde Coletiva','Saúde Coletiva e Medicina de Família',topic]
            # Remove repeating slide headers/dates from commentary, preserving
            # the source's words. The Q100/85 source typo is disclosed separately.
            comment=re.sub(r'Questão \d+\s*\|\s*Comentários(?: e referências)?','',comment)
            comment=re.sub(r'16/07/2026\s+\d+\b','',comment)
            comment=re.sub(r'\s+',' ',comment).strip()
            end=source['questions'][position+1]['sourcePage']-1 if position+1<len(source['questions']) else len(pdf)-1
            for pi in range(row['sourcePage'],end):
                for bi,image in enumerate(pdf[pi].get_text('dict')['blocks']):
                    if image['type']!=1: continue
                    x0,y0,x1,y1=image['bbox']
                    if x1-x0<=120 or y1-y0<=80: continue
                    relative=f'assets/tpi-2026-tpi4-sc-mfc/comment-{row["n"]:03}-page-{pi+1}-{bi}.{image["ext"]}'
                    target=root/'netlify-dist'/relative;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(image['image']);comment_images.append(relative)
            if row['n']==90:
                # Literal transcription of the formula image on source page 39,
                # visually inspected; the original figure is preserved as well.
                comment='Aplicando aos dados da Questão 90. Na população hipotética de 1.000 pessoas: teste positivo — 80 VP, 180 FP, total 260; teste negativo — 20 FN, 720 VN, total 740; total — 100 com doença, 900 sem doença, 1.000 pessoas.\n\nValor Preditivo Positivo: VPP = 80 / (80 + 180) = 80 / 260 ≈ 30,8%. Interpretação: entre as pessoas com teste positivo, aproximadamente 31% realmente têm hanseníase.\n\nValor Preditivo Negativo: VPN = 720 / (720 + 20) = 720 / 740 ≈ 97,3%. Interpretação: entre as pessoas com teste negativo, aproximadamente 97% realmente não têm hanseníase.\n\nAcurácia = (80 + 720) / 1.000 = 800 / 1.000 = 80%. Interpretação: o teste classificou corretamente 80% de todas as pessoas avaliadas.'
        assert len(comment)>40, ('comment',index,row['n'],len(comment))
        incoming.append({'n':row['n'],'text':row['text'],'opts':row['opts'],'answer':row['answer'],'comment':comment,'commentImages':comment_images,'area':area,'taxonomy':taxonomy,'auditMatch':row.get('reviewComparison',{}).get('siteId')})
    if index==1:
        # Confirmed by figure coordinates: Q13 and Q36 continue in next column/page.
        for page,nums in [(3,[8]),(4,[13,14]),(8,[36])]:
            images=[b for b in pdf[page].get_text('dict')['blocks'] if b['type']==1]
            assert len(images)==len(nums)
            for n,image in zip(nums,images):
                relative=f'assets/tpi-2026-2-extraordinario/question-{n:03}.{image["ext"]}'
                target=root/'netlify-dist'/relative;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(image['image'])
                next(q for q in incoming if q['n']==n)['image']=relative
    result.append({'id':eid,'label':label,'sourceFile':source['file'],'partial':index==4,'questions':incoming})
target=root/'tmp/audit-new-exams/extra-tpi4-prepared.json'
target.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
print('Prepared 100 Extraordinário + 17 TPI4; 117 source comments and four source figures.')
