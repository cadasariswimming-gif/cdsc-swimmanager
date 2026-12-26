window.$ = (id) => document.getElementById(id);
window.esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let _toastTimer;
window.toast = (msg, isError) => {
  const el = $('toast');
  el.textContent = msg;
  el.classList.toggle('error', !!isError);
  el.hidden = false;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.hidden = true, 4000);
};

window.el = (tag, html = '', cls = '') => {
  const n = document.createElement(tag);
  n.className = cls;
  n.innerHTML = html;
  return n;
};

window.btn = (label, onclick, cls = 'secondary', small = false) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn ' + cls + (small ? ' small' : '');
  b.textContent = label;
  b.onclick = async () => {
    try { await onclick(); }
    catch (e) { toast(e.message || String(e), true); }
  };
  return b;
};

window.confirmDialog = (msg) => new Promise(resolve => {
  const dlg = document.createElement('dialog');
  dlg.innerHTML = `
    <div class="modal-head"><h2>Konfirmasi</h2></div>
    <div class="modal-body"><p style="margin:0">${esc(msg)}</p></div>
    <div class="modal-foot">
      <button class="btn secondary" data-act="cancel">Batal</button>
      <button class="btn" data-act="ok">OK</button>
    </div>`;
  document.body.appendChild(dlg);
  dlg.showModal();
  dlg.addEventListener('click', e => {
    const act = e.target.dataset?.act;
    if (act === 'ok') { dlg.close(); resolve(true); }
    if (act === 'cancel') { dlg.close(); resolve(false); }
  });
  dlg.addEventListener('cancel', () => resolve(false));
  dlg.addEventListener('close', () => dlg.remove());
});

window.badge = (text, cls) => `<span class="badge ${cls || ''}">${esc(text)}</span>`;
