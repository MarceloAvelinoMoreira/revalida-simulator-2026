'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const incoming=JSON.parse(read('tmp/audit-new-exams/extra-tpi4-prepared.json'));
const context=vm.createContext({});vm.runInContext(read('netlify-dist/js/question-classification.js'),context);
const classification=vm.runInContext('QuestionClassification',context);
const report=JSON.parse(read('netlify-dist/data/question-classification-report.json'));
for(const source of incoming){
  assert.equal(source.questions.length,source.partial?17:100);
  const exam={label:source.label,partial:source.partial,sourceFile:source.sourceFile,questions:source.questions.map(row=>{
    assert.equal(row.opts.length,4);assert.ok(row.opts[row.answer.charCodeAt(0)-65]);
    const q={id:source.id+'-'+String(row.n).padStart(3,'0'),n:row.n,questionNumber:row.n,year:source.id,edition:source.id,text:row.text,statement:row.text,opts:row.opts,alternatives:row.opts,answer:row.answer,correctAnswer:row.answer,answerStatus:'supplied-pdf-key',answerNote:source.partial?'Material parcial de Saúde Coletiva e MFC: 17 itens de uma prova de 100. Numeração, alternativas e gabarito do PDF preservados.':'Gabarito e comentários transcritos do PDF fornecido. Letras A–D preservadas.',officialComment:row.comment,explanation:row.comment,sourceCommentImported:true,commentStatus:'source-imported',commentTopic:row.taxonomy.join(' › '),source:source.label,sourceFile:source.sourceFile,sourceQuestionNumber:row.n,tags:['TPI',row.taxonomy[1],row.taxonomy[2]],...(row.image?{image:row.image}:{})};
    if(source.partial&&row.n===100){const note='Nota da fonte: o comentário após a questão 100 está com cabeçalho “Questão 85” no PDF. O texto sobre atribuições do ACS foi mantido junto à questão 100, conforme seu conteúdo e posição.';q.answerNote+=' '+note;q.officialComment=note+'\n\n'+q.officialComment;q.explanation=q.officialComment;}
    if(row.auditMatch)q.relatedQuestionId=row.auditMatch;
    if(row.commentImages?.length)q.commentImages=row.commentImages;
    const metadata={grandeArea:row.area,subarea:row.taxonomy[1],tema:row.taxonomy[2],classificacaoPendente:false,fonte:'Seção e tema do PDF '+source.sourceFile};
    classification[q.id]=metadata;
    report.questions=report.questions.filter(r=>r.id!==q.id);
    report.questions.push({id:q.id,prova:source.label,edicao:source.id,numero:q.n,...metadata});
    return q;
  })};
  fs.writeFileSync(path.join(root,'netlify-dist/js/questions-'+source.id+'.js'),'// Supplied PDF questions, original keys and source commentary.\nEXAMS['+JSON.stringify(source.id)+'] = '+JSON.stringify(exam,null,2)+';\n');
}
report.total=report.questions.length;report.classified=report.questions.filter(q=>!q.classificacaoPendente).length;report.pending=report.total-report.classified;
report.distribution={};for(const q of report.questions)if(!q.classificacaoPendente)report.distribution[q.grandeArea]=(report.distribution[q.grandeArea]||0)+1;
fs.writeFileSync(path.join(root,'netlify-dist/js/question-classification.js'),'// Individual classification; IDs and existing metadata preserved.\nconst QuestionClassification = '+JSON.stringify(classification,null,2)+';\n');
fs.writeFileSync(path.join(root,'netlify-dist/data/question-classification-report.json'),JSON.stringify(report,null,2)+'\n');
console.log('Registered 117 question instances; total bank '+report.total);
