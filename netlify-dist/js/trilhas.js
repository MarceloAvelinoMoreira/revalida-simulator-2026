'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const key = 'revalidda.trilhas.mg.v1';
  let book, trail, pages = [], matches = [], current, loadId = 0;
  let lessonIndex = {};
  const spreadScreen = matchMedia('(min-width:1000px)');
  const pageStep = () => spreadScreen.matches && $('pdf-view').hidden ? 2 : 1;
  let saved = {last:null, read:[]};
  try { const value = JSON.parse(localStorage.getItem(key)); if (value && Array.isArray(value.read)) saved = {last:value.last, read:value.read.filter(n => Number.isInteger(n) && n >= 3 && n <= 1141)}; } catch (_) {}
  function store() { try { localStorage.setItem(key, JSON.stringify(saved)); $('save-status').textContent = 'Leitura salva neste navegador, separada dos simulados.'; } catch (_) { $('save-status').textContent = 'Não foi possível salvar neste navegador. Você pode continuar lendo.'; } }
  function node(tag, text, cls) { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; }
  const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function videoLink(lesson, compact = false) {
    if (!lesson) return null;
    let url; try { url = new URL(lesson.url); } catch (_) { return null; }
    if (url.protocol !== 'https:' || url.hostname !== 'www.dropbox.com' || !url.pathname.startsWith('/scl/fo/')) return null;
    const title = lesson.videoTitle.replace(/^.*?HARDWORK\s*-\s*\d+\s*-?\s*/i, '').replace(/\.mp4$/i, '').trim();
    const link = node('a', compact ? 'Ver vídeo ↗' : `Assistir à aula: ${title} ↗`, compact ? 'lesson-video-small' : 'lesson-video');
    link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.setAttribute('aria-label', `Assistir à aula ${title} no Dropbox (nova aba)`);
    return link;
  }
  async function json(file) { const response = await fetch('assets/trilhas/' + file); if (!response.ok) throw new Error('load'); return response.json(); }
  function catalog() {
    $('catalog').replaceChildren();
    for (const item of book.trails) {
      const detail = document.createElement('details');
      const summary = node('summary', item.title);
      summary.append(node('small', `${item.topics.length} temas · páginas ${item.start}–${item.end} do PDF`));
      const list = document.createElement('ol');
      item.topics.forEach((topic,i) => {
        const lesson = lessonIndex[item.id]?.[i]; const li = document.createElement('li');
        const label = node(lesson && lesson.startPage === null ? 'span' : 'button', topic, 'topic-link');
        if (label.tagName === 'BUTTON') { label.type = 'button'; label.addEventListener('click', () => lesson?.startPage ? select(item.id, lesson.startPage) : select(item.id, undefined, topic.replace(/\s*\(.*/, '').replace(/[;.]$/, ''))); }
        li.append(label); const video = videoLink(lesson,true); if (video) li.append(video);
        if (lesson?.note) li.append(node('small', lesson.note, 'lesson-note'));
        list.append(li);
      });
      const open = node('button', 'Estudar esta trilha'); open.type = 'button'; open.addEventListener('click', () => select(item.id));
      detail.append(summary, node('p', 'Temas desta trilha, na sequência do material original:'), list, open);
      $('catalog').append(detail);
    }
  }
  function renderList() {
    $('page-list').replaceChildren(); $('page-select').replaceChildren();
    for (const page of matches) {
      const option = node('option', `${page.number} · ${page.heading}`); option.value = page.number; $('page-select').append(option);
      const button = node('button', `${page.number} · ${page.heading}`); button.type = 'button'; button.dataset.page = page.number;
      if (page.number === current) button.setAttribute('aria-current', 'page');
      button.addEventListener('click', () => show(page.number, true)); $('page-list').append(button);
    }
    $('page-select').value = current;
  }
  function renderPaper(target, page) {
    const number = page.number; target.replaceChildren(); target.setAttribute('aria-label', `Página ${number} do livro`);
    const content = document.createElement('div'); content.className = 'paper-body'; target.append(content);
    const lesson = (lessonIndex[trail.id] || []).find(l => l.startPage !== null && number >= l.startPage && number <= l.endPage);
    const video = videoLink(lesson); if (video) { const intro = document.createElement('div'); intro.className = 'lesson-video-intro'; intro.append(video, node('small', 'Dropbox · abre em uma nova aba')); content.append(intro); }
    target.append(node('p', `${trail.title} · ${number}`, 'paper-folio'));
    const blocks = page.layoutVerified ? page.blocks : [...TrilhasFormat.parse(page.text), ...(page.blocks || [])];
    let list;
    for (const block of blocks) {
      if (block.kind === 'image') {
        list = null; const figure = document.createElement('figure'); const img = document.createElement('img');
        img.src = 'assets/trilhas/' + block.src; img.alt = `Figura original da página ${number}`; img.loading = 'lazy';
        img.width = block.width; img.height = block.height; figure.append(img, node('figcaption', `Figura do material original · página ${number}`)); content.append(figure); continue;
      }
      let element;
      if (block.kind === 'bullet') { if (!list) { list = document.createElement('ul'); content.append(list); } element = document.createElement('li'); element.className = 'indent-' + (block.indent || 0); list.append(element); }
      else { list = null; element = document.createElement(block.kind === 'heading' ? 'h4' : 'p'); content.append(element); }
      for (const span of block.spans || []) {
        const text = block.kind === 'bullet' && element.childNodes.length === 0 ? span.text.replace(/^\s*•\s*/, '') : span.text;
        const piece = node(span.bold ? 'strong' : span.italic ? 'em' : 'span', text); element.append(piece);
      }
    }
    if (page.image) { const img = document.createElement('img'); img.src = 'assets/trilhas/' + page.image; img.alt = `Página ${number} do material original, sem camada de texto. Consulte o PDF para ampliar.`; img.style.maxWidth = '100%'; img.style.height = 'auto'; content.append(img); }
  }
  function show(number, focus = false) {
    const page = pages.find(p => p.number === number); if (!page) return;
    current = number;
    const position = matches.findIndex(p => p.number === number);
    const facing = pageStep() === 2 ? matches[position + 1] : null;
    $('page-number').textContent = `${trail.title} · ${facing ? `páginas ${number}–${facing.number}` : `página ${number}`} do PDF`;
    $('page-title').textContent = facing ? `Livro aberto · páginas ${number} e ${facing.number}` : `Livro · página ${number}`;
    renderPaper($('page-text'), page); $('page-facing').hidden = !facing;
    if (facing) renderPaper($('page-facing'), facing); else $('page-facing').replaceChildren();
    $('original').href = `assets/trilhas/original.pdf#page=${number}`;
    if (!$('pdf-view').hidden) $('pdf-frame').src = $('original').href;
    $('mark').setAttribute('aria-pressed', String(saved.read.includes(number)));
    $('mark').textContent = saved.read.includes(number) ? `Página ${number} lida · desmarcar` : `Marcar página ${number} como lida`;
    $('prev').disabled = position <= 0; $('next').disabled = position < 0 || position + pageStep() >= matches.length;
    $('page-select').value = number;
    for (const button of $('page-list').querySelectorAll('button')) { if (+button.dataset.page === number) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current'); }
    saved.last = {id:trail.id, page:number}; store();
    history.replaceState(null, '', `#${trail.id}/p${number}`);
    if (focus) { $('page-title').focus(); $('page-content').scrollIntoView({block:'start'}); }
  }
  async function select(id, number, query) {
    const item = book.trails.find(t => t.id === id); if (!item) return;
    const request = ++loadId; $('status').textContent = 'Abrindo a trilha…';
    try {
      const data = await json(item.file); if (request !== loadId) return;
      trail = item; pages = data.pages; matches = pages;
      $('reader-title').textContent = item.title; $('search').value = ''; $('clear').hidden = true; $('search-status').textContent = '';
      $('reader').hidden = false; document.querySelector('.intro').hidden = true; $('catalog').hidden = true; $('resume').hidden = true; $('status').textContent = '';
      current = pages.some(p => p.number === number) ? number : item.start + item.indexPages;
      renderList(); show(current); if (query) { $('search').value = query; search(); } $('reader-title').focus();
    } catch (_) { $('status').textContent = 'Não foi possível abrir a trilha. Confira sua conexão e tente novamente.'; }
  }
  function search() {
    const query = normalize($('search').value.trim());
    matches = pages.filter(p => (!query || p.number >= trail.start + trail.indexPages) && normalize(p.text).includes(query)); $('clear').hidden = !query;
    $('search-status').textContent = query ? `${matches.length} página(s) com o termo buscado.` : '';
    if (matches.length) { current = matches[0].number; renderList(); show(current); }
    else { renderList(); $('prev').disabled = true; $('next').disabled = true; }
  }
  $('search-form').addEventListener('submit', e => { e.preventDefault(); search(); });
  function readingMode(pdf) {
    $('pdf-view').hidden = !pdf; $('book-spread').hidden = pdf;
    $('pdf-mode').setAttribute('aria-pressed', String(pdf)); $('text-mode').setAttribute('aria-pressed', String(!pdf));
    if (pdf) $('pdf-frame').src = $('original').href;
    else $('pdf-frame').removeAttribute('src');
    if (current) show(current);
  }
  $('pdf-mode').addEventListener('click', () => readingMode(true));
  $('text-mode').addEventListener('click', () => readingMode(false));
  $('text-size').addEventListener('change', () => { const size = +$('text-size').value; if ([17,19,21].includes(size)) $('book-spread').style.setProperty('--book-font-size', size + 'px'); });
  $('clear').addEventListener('click', () => { $('search').value = ''; search(); });
  $('page-select').addEventListener('change', e => show(+e.target.value, true));
  for (const [id, step] of [['prev',-1],['next',1]]) $(id).addEventListener('click', () => { const index = matches.findIndex(p => p.number === current); const target = Math.max(0,index + step * pageStep()); if (matches[target]) show(matches[target].number, true); });
  spreadScreen.addEventListener('change', () => { if (current) show(current); });
  document.addEventListener('keydown', e => { if ($('reader').hidden || /INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return; const id = e.key === 'ArrowRight' ? 'next' : e.key === 'ArrowLeft' ? 'prev' : null; if (id && !$(id).disabled) { e.preventDefault(); $(id).click(); } });
  $('mark').addEventListener('click', () => { if (saved.read.includes(current)) saved.read = saved.read.filter(n => n !== current); else saved.read.push(current); show(current); });
  $('catalog-back').addEventListener('click', () => { ++loadId; $('reader').hidden = true; document.querySelector('.intro').hidden = false; $('catalog').hidden = false; $('resume').hidden = !saved.last; history.replaceState(null, '', location.pathname); $('resume').focus(); });
  $('resume').addEventListener('click', () => { if (saved.last) select(saved.last.id, saved.last.page); });
  Promise.all([json('index.json'), json('lessons.json').catch(() => null)]).then(([data, lessons]) => { book = data; lessonIndex = lessons?.trails || {}; catalog(); $('status').textContent = '8 trilhas · 1.141 páginas no material original' + (lessons ? ' · 288 aulas em vídeo' : ' · Links de vídeo indisponíveis; recarregue para tentar novamente.'); $('resume').hidden = !saved.last;
    const match = location.hash.match(/^#(trilha-[1-8])\/p(\d+)$/); if (match) select(match[1], +match[2]);
  }).catch(() => { $('status').textContent = 'Não foi possível carregar o catálogo. Recarregue a página quando estiver conectado.'; });
})();
