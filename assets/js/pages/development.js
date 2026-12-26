window.PAGES = window.PAGES || {};
window.PAGES.development = () => {
  const isCoachOrSuper = ['super', 'coach', 'field'].includes(STATE.role);
  const head = el('div', `<div><h1>Perkembangan</h1><p>Kurikulum latihan, penilaian atlet oleh pelatih, dan kenaikan level.</p></div>`, 'page-head');
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');
  const subBar = el('div', '', 'toolbar');
  subBar.style.marginBottom = '14px';
  const subs = [['assess', 'Penilaian Atlet'], ['curriculum', 'Kurikulum'], ['history', 'Riwayat & Promosi']];
  let active = 'assess';

  const drawSubs = () => {
    subBar.replaceChildren();
    subs.forEach(([k, l]) => subBar.append(btn(l, () => { active = k; drawSubs(); renderActive(); }, active === k ? '' : 'secondary', true)));
  };

  const renderCurriculum = async () => {
    const [catRes, itemRes] = await Promise.all([
      sb.from('curriculum_categories').select('*').order('sort_order'),
      sb.from('curriculum_items').select('*').order('sort_order')
    ]);
    const cats = catRes.data || [];
    const items = itemRes.data || [];

    box.innerHTML = `
      <div class="actions" style="margin-bottom:12px" id="currAct"></div>
      ${cats.map(c => {
        const subItems = items.filter(i => i.category_id === c.id);
        return `<div style="margin-bottom:16px;padding:12px;border:1px solid var(--line);border-radius:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <div><b>${esc(c.title)}</b><div class="subtext" style="margin:0">${esc(c.description || '')}</div></div>
            <div class="no-print" data-cat="${c.id}"></div>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Subjudul / Target</th><th>Level</th><th>Target Reps</th><th>Deskripsi</th><th class="no-print">Aksi</th></tr></thead>
            <tbody>
              ${subItems.map(it => `<tr>
                <td><b>${esc(it.name)}</b></td><td>${esc(it.level || '-')}</td>
                <td>${it.target_reps || 3}</td><td>${esc(it.description || '-')}</td>
                <td class="no-print" data-item="${it.id}"></td>
              </tr>`).join('') || '<tr><td colspan="5"><div class="empty" style="padding:10px">Belum ada subjudul.</div></td></tr>'}
            </tbody>
          </table></div>
        </div>`;
      }).join('') || '<div class="empty">Belum ada kategori kurikulum.</div>'}`;

    if (isCoachOrSuper) {
      box.querySelector('#currAct').append(btn('+ Tambah Judul / Kategori', () => openFormModal({
        title: 'Tambah Kategori Kurikulum',
        fields: [
          { name: 'title', label: 'Judul', required: true },
          { name: 'description', label: 'Deskripsi', type: 'textarea', full: true },
          { name: 'sort_order', label: 'Urutan', type: 'number', default: cats.length + 1 }
        ],
        onSubmit: async v => {
          const { error } = await sb.from('curriculum_categories').insert({
            title: v.title.trim(), description: v.description || null,
            sort_order: Number(v.sort_order) || 0
          });
          if (error) throw new Error(error.message);
          renderCurriculum(); toast('Kategori ditambahkan');
        }
      }), 'primary'));
    }

    cats.forEach(c => {
      const actCell = box.querySelector(`[data-cat="${c.id}"]`);
      if (actCell && isCoachOrSuper) {
        actCell.append(
          btn('+ Subjudul', () => openFormModal({
            title: 'Tambah Subjudul — ' + c.title,
            fields: [
              { name: 'name', label: 'Nama Target / Subjudul', required: true },
              { name: 'level', label: 'Level', type: 'select', options: ['', 'DSR', 'P1', 'P2', 'P3', 'LJT', 'PRS'] },
              { name: 'target_reps', label: 'Target Repetisi', type: 'number', default: 3 },
              { name: 'description', label: 'Deskripsi', type: 'textarea', full: true }
            ],
            onSubmit: async v => {
              const { error } = await sb.from('curriculum_items').insert({
                category_id: c.id, name: v.name.trim(), level: v.level || null,
                target_reps: Number(v.target_reps) || 3, description: v.description || null
              });
              if (error) throw new Error(error.message);
              renderCurriculum(); toast('Subjudul ditambahkan');
            }
          }), 'secondary', true), ' ',
          btn('Hapus Judul', async () => {
            if (!await confirmDialog(`Hapus kategori "${c.title}" beserta subjudulnya?`)) return;
            await sb.from('curriculum_categories').delete().eq('id', c.id);
            renderCurriculum();
          }, 'danger', true)
        );
      }
      items.filter(i => i.category_id === c.id).forEach(it => {
        const td = box.querySelector(`[data-item="${it.id}"]`);
        if (!td || !isCoachOrSuper) return;
        td.append(btn('Edit', () => openFormModal({
          title: 'Edit Subjudul',
          fields: [
            { name: 'name', label: 'Nama Target', required: true },
            { name: 'level', label: 'Level', type: 'select', options: ['', 'DSR', 'P1', 'P2', 'P3', 'LJT', 'PRS'] },
            { name: 'target_reps', label: 'Target Repetisi', type: 'number', default: 3 },
            { name: 'description', label: 'Deskripsi', type: 'textarea', full: true }
          ],
          values: it,
          onSubmit: async v => {
            await sb.from('curriculum_items').update({
              name: v.name.trim(), level: v.level || null,
              target_reps: Number(v.target_reps) || 3, description: v.description || null
            }).eq('id', it.id);
            renderCurriculum(); toast('Sub
