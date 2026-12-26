window.PAGES = window.PAGES || {};

window.PAGES.placeholder = (title) => {
  const head = el('div', `<div><h1>${esc(title)}</h1><p>Halaman ini akan dibangun pada tahap berikutnya.</p></div>`, 'page-head');
  const box = el('div', `<div class="empty">Fitur belum tersedia. Menunggu tahap implementasi.</div>`, 'box');
  return [head, box];
};
