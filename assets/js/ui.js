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

window.openFormModal = ({ title, fields, values = {}, submitLabel = 'Simpan', onSubmit }) => {
  const dlg = document.createElement('dialog');
  const fieldHtml = fields.map(f => {
    const val = values[f.name] ?? f.default ?? '';
    const req = f.required ? 'required' : '';
    let input = '';
    if (f.type === 'select') {
      input = `<select name="${f.name}" ${req}>` + (f.options || []).map(o => {
        const v = Array.isArray(o) ? o[0] : o;
        const l = Array.isArray(o) ? o[1] : o;
        return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`;
      }).join('') + `</select>`;
    } else if (f.type === 'textarea') {
      input = `<textarea name="${f.name}" ${req} placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea>`;
    } else {
      input = `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(val)}" ${req} placeholder="${esc(f.placeholder || '')}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step != null ? `step="${f.step}"` : ''} ${f.readonly ? 'readonly' : ''}>`;
    }
    return `<div class="field ${f.full ? 'full' : ''}" style="${f.full ? 'grid-column:1/-1' : ''}">
      <label>${esc(f.label)}${f.required ? ' *' : ''}</label>${input}
    </div>`;
  }).join('');

  dlg.innerHTML = `
    <form method="dialog">
      <div class="modal-head"><h2>${esc(title)}</h2></div>
      <div class="modal-body"><div class="form-grid">${fieldHtml}</div></div>
      <div class="modal-foot">
        <button type="button" class="btn secondary" data-act="cancel">Batal</button>
        <button type="submit" class="btn" data-act="save">${esc(submitLabel)}</button>
      </div>
    </form>`;
  document.body.appendChild(dlg);
  dlg.showModal();

  const form = dlg.querySelector('form');
  dlg.querySelector('[data-act="cancel"]').onclick = () => dlg.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const saveBtn = dlg.querySelector('[data-act="save"]');
    saveBtn.disabled = true;
    const oldText = saveBtn.textContent;
    saveBtn.textContent = 'Menyimpan...';
    try {
      const fd = new FormData(form);
      const out = {};
      fields.forEach(f => {
        let v = fd.get(f.name);
        if (f.type === 'number' && v !== '' && v !== null) v = Number(v);
        out[f.name] = v;
      });
      await onSubmit(out);
      dlg.close();
    } catch (err) {
      toast(err.message || String(err), true);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = oldText;
    }
  };
  dlg.addEventListener('close', () => dlg.remove());
};
