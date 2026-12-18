'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.join(__dirname, '..'), dir = path.join(root, 'netlify-dist/assets/trilhas');
test('Study trails: eight original sections, complete contiguous pages and original PDF integrity', () => {
  const book = JSON.parse(fs.readFileSync(path.join(dir, 'index.json')));
  assert.equal(book.pageCount, 1141); assert.equal(book.trails.length, 8);
  let next = 3, topics = 0;
  for (const trail of book.trails) {
    assert.equal(trail.start, next); assert.ok(trail.topics.length >= 29);
    topics += trail.topics.length;
    const data = JSON.parse(fs.readFileSync(path.join(dir, trail.file)));
    assert.equal(data.pages.length, trail.end - trail.start + 1);
    data.pages.forEach((p,i) => { assert.equal(p.number, trail.start + i); assert.ok(p.text.length > 20 || (p.image && fs.existsSync(path.join(dir,p.image)))); assert.ok(p.heading); assert.ok(!p.text.includes('\ufffd')); });
    assert.ok(trail.indexPages >= 1 && trail.indexPages <= 3); next = trail.end + 1;
  }
  assert.equal(next,1142); assert.equal(topics,288);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,'original.pdf'))).digest('hex'), book.sha256);
});
test('Study entry follows Plantão and keeps all six existing study modes; reader uses isolated storage and text-only rendering', () => {
  const home = fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.ok(home.indexOf('class="plantao-entry"') < home.indexOf('class="trilhas-entry"'));
  assert.ok(home.indexOf('class="trilhas-entry"') < home.indexOf('class="mode-label"'));
  for(const mode of ['all','year','custom','rapid','area']) assert.ok(home.includes(`data-mode="${mode}"`));
  const reader = fs.readFileSync(path.join(root,'netlify-dist/js/trilhas.js'),'utf8');
  assert.ok(reader.includes('revalidda.trilhas.mg.v1')); assert.ok(!reader.includes('innerHTML'));
  assert.ok(reader.includes('response.ok')); assert.ok(reader.includes('request !== loadId'));
  for (const target of ['trilhas.html','css/trilhas.css','css/trilhas-entry.css','js/trilhas.js']) assert.ok(fs.existsSync(path.join(root,'netlify-dist',target)));
});
test('Organized text: every page preserves the complete extraction; source emphasis and figures remain available', () => {
  const book = JSON.parse(fs.readFileSync(path.join(dir,'index.json')));
  const format = require('../netlify-dist/js/trilhas-format.js');
  const compact = text => text.replace(/[\s\u00ad]/g,'');
  let pages = 0, structured = 0, figures = 0;
  for (const trail of book.trails) for (const page of JSON.parse(fs.readFileSync(path.join(dir,trail.file))).pages) {
    const blocks = page.layoutVerified ? page.blocks : format.parse(page.text);
    const text = blocks.flatMap(b => b.spans || []).map(s => s.text).join('');
    assert.equal(compact(text),compact(page.text), `Missing source text on page ${page.number}`);
    if(page.layoutVerified) structured++;
    for(const image of page.blocks.filter(b=>b.kind==='image')) { assert.ok(fs.existsSync(path.join(dir,image.src))); figures++; }
    pages++;
  }
  assert.equal(pages,1139); assert.equal(structured,1122); assert.equal(figures,6);
  const sample = '• Continuação que antes aparecia como título\nsem perder a primeira linha.\n1. Classificação\nEste parágrafo deve ser separado.\n• Critério: informação completa.';
  assert.equal(compact(format.parse(sample).flatMap(b=>b.spans).map(s=>s.text).join('')),compact(sample));
  assert.ok(format.parse(sample).some(b=>b.kind==='heading'));
});
