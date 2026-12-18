'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const rows=JSON.parse(read('tmp/audit-new-exams/tpi4-full-prepared.json'));assert.equal(rows.length,100);
const id='tpi-2026-2-tpi4',label='TPI 2026.2 - TPI 4';
const context=vm.createContext({});vm.runInContext(read('netlify-dist/js/question-classification.js'),context);
const classification=vm.runInContext('QuestionClassification',context);
const report=JSON.parse(read('netlify-dist/data/question-classification-report.json'));
report.questions=report.questions.filter(q=>q.edicao!==id);
const exam={label,questions:rows.map(row=>{
  const q={id:id+'-'+String(row.n).padStart(3,'0'),n:row.n,questionNumber:row.n,edition:id,year:id,text:row.text,statement:row.text,opts:row.opts,alternatives:row.opts,answer:row.answer,correctAnswer:row.answer,answerStatus:'supplied-pdf-key',answerNote:'Questões, gabaritos e comentários do arquivo TPI4_2026-2.pdf, cadastrado como TPI 4 conforme identificação informada. A capa do PDF contém os textos divergentes “TPI 3” e “TPI 5”.',officialComment:row.comment,explanation:row.comment,sourceCommentImported:true,commentStatus:'source-imported',commentTopic:row.taxonomy.join(' › '),source:label,sourceFile:'TPI4_2026-2.pdf',sourceQuestionNumber:row.n,tags:['TPI',row.taxonomy[1],row.taxonomy[2]],...(row.image?{image:row.image}:{})};
  const metadata={grandeArea:row.area,subarea:row.taxonomy[1],tema:row.taxonomy[2],classificacaoPendente:false,fonte:'Seção e comentário do PDF TPI4_2026-2.pdf'};
  classification[q.id]=metadata;report.questions.push({id:q.id,prova:label,edicao:id,numero:q.n,...metadata});return q;
})};
fs.writeFileSync(path.join(root,'netlify-dist/js/questions-'+id+'.js'),'// Complete supplied TPI4 PDF; original statement, key and commentary order.\nEXAMS['+JSON.stringify(id)+'] = '+JSON.stringify(exam,null,2)+';\n');
report.total=report.questions.length;report.classified=report.questions.filter(q=>!q.classificacaoPendente).length;report.pending=report.total-report.classified;report.distribution={};for(const q of report.questions)if(!q.classificacaoPendente)report.distribution[q.grandeArea]=(report.distribution[q.grandeArea]||0)+1;
fs.writeFileSync(path.join(root,'netlify-dist/js/question-classification.js'),'// Individual classification; IDs and existing metadata preserved.\nconst QuestionClassification = '+JSON.stringify(classification,null,2)+';\n');
fs.writeFileSync(path.join(root,'netlify-dist/data/question-classification-report.json'),JSON.stringify(report,null,2)+'\n');
console.log('TPI4 complete: 100 items added; prior 17 supplemental records preserved; bank '+report.total);
