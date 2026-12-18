'use strict';
// Remove the withdrawn edition from active classification only; saved browser
// answers and source archives are deliberately left intact.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),id='tpi-2026-tpi4-sc-mfc';
const cls=path.join(root,'netlify-dist/js/question-classification.js');
const c=vm.createContext({});vm.runInContext(fs.readFileSync(cls,'utf8'),c);
const metadata=vm.runInContext('QuestionClassification',c);
for(const key of Object.keys(metadata))if(key.startsWith(id+'-'))delete metadata[key];
fs.writeFileSync(cls,'// Individual classification; IDs and existing metadata preserved.\nconst QuestionClassification = '+JSON.stringify(metadata,null,2)+';\n');
const file=path.join(root,'netlify-dist/data/question-classification-report.json');
const report=JSON.parse(fs.readFileSync(file,'utf8'));report.questions=report.questions.filter(q=>q.edicao!==id);
report.total=report.questions.length;report.classified=report.questions.filter(q=>!q.classificacaoPendente).length;report.pending=report.total-report.classified;report.distribution={};
for(const q of report.questions)if(!q.classificacaoPendente)report.distribution[q.grandeArea]=(report.distribution[q.grandeArea]||0)+1;
fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');
for(const file of ['index.html','scripts/test-areas.cjs','scripts/test-global-progress.cjs']){
 const target=path.join(root,file);let text=fs.readFileSync(target,'utf8');
 text=text.replaceAll('2.052 questões','2.035 questões').replaceAll(',2052)',',2035)').replaceAll(',1979)',',1962)').replaceAll("'questions-tpi-2026-tpi4-sc-mfc.js',",'');
 fs.writeFileSync(target,text);
}
console.log('Active bank: '+report.total+' questions. Complete TPI4 retained.');
