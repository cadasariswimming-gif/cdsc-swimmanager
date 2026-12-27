window.SETTINGS_TABS = window.SETTINGS_TABS || {};

window.SETTINGS_TABS.ku = {
  label: 'Kelompok Umur (KU)',
  render: async (box, ctx) => {
    const draw = async () => {
      const { data, error } = await sb.from('ku_groups').select('*').order('sort_order');
      if (error) { box.innerHTML = `<div class="empty">${esc(error.message)}</div>`; return; }
      const groups = data || [];

      box.innerHTML = `<div class="table-wrap"><table><thead><tr>
        <th>Urutan</th><th>Nama KU</th><th>Min Usia</th><th>Max Usia</th><th>Status</th><th class="no-print">Aksi</th>
      </tr></thead><tbody>
        ${groups.map(g => `<tr>
          <td>${g.sort_order}</td>
          <td><b>${esc(g.name)}</b></td>
          <td>${g.min_age}</td>
          <td>${g.max_age ?? '∞'}</td>
          <td>${badge(g.active ? 'Aktif' : 'Nonaktif', g.active ? 'green' : 'red')}</td>
          <td class="no-print" data-id="${g.id}"></td>
        </tr>`).join('') || '<tr><td colspan="6"><div class="empty">Belum ada KU.</div></td></tr>'}
      </tbody></table></div>`;

      if (!ctx.isSuper) return;

      groups.forEach(g => {
        const td = box.querySelector(`td[data-id="${g.id}"]`);
        if (!td) return;
        td.append(btn('Edit', () => openFormModal({
          title: 'Edit ' + g.name,
          fields: [
            { name: 'name', label: 'Nama KU', required: true },
            { name: 'min_age', label: 'Usia Minimal', type: 'number', required: true, min: 0 },
            { name: 'max_age', label: 'Usia Maksimal (kosong = tak terbatas)', type: 'number', min: 0 },
            { name: 'sort_order', label: 'Urutan', type: 'number', required: true },
            { name: 'active', label: 'Status', type: 'select', options: [['true', 'Aktif'], ['false', 'Nonaktif']] }
          ],
          values: { ...g, max_age: g.max_age ?? '', active: String(g.active) },
          onSubmit: async v => {
            const { error: e2 } = await sb.from('ku_groups').update({
              name: v.name.trim(),
              min_age: Number(v.min_age),
              max_age: v.max_age === '' ? null : Number(v.max_age),
              sort_order: Number(v.sort_order),
              active: v.active === 'true'
            }).eq('id', g.id);
            if (e2) throw new Error(e2.message);
            await ctx.reloadKu();
            toast('KU diperbarui');
            draw();
          }
        }), 'secondary', true));
      });

      box.append(btn('+ Tambah KU', () => openFormModal({
        title: 'Tambah KU',
        fields: [
          { name: 'name', label: 'Nama KU', required: true },
          { name: 'min_age', label: 'Usia Minimal', type: 'number', required: true, min: 0 },
          { name: 'max_age', label: 'Usia Maksimal (kosong = tak terbatas)', type: 'number', min: 0 },
          { name: 'sort_order', label: 'Urutan', type: 'number', required: true, default: groups.length + 1 }
        ],
        onSubmit: async v => {
          const { error: e2 } = await sb.from('ku_groups').insert({
            name: v.name.trim(),
            min_age: Number(v.min_age),
            max_age: v.max_age === '' ? null : Number(v.max_age),
            sort_order: Number(v.sort_order),
            active: true
          });
          if (e2) throw new Error(e2.message);
          await ctx.reloadKu();
          toast('KU ditambahkan');
          draw();
        }
      }), 'primary', true));
    };
    await draw();
  }
};
