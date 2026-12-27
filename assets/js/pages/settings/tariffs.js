window.SETTINGS_TABS = window.SETTINGS_TABS || {};

window.SETTINGS_TABS.tariffs = {
  label: 'Tarif & Paket',
  render: async (box, ctx) => {
    const draw = async () => {
      const { data, error } = await sb.from('tariffs').select('*').order('code');
      if (error) { box.innerHTML = `<div class="empty">${esc(error.message)}</div>`; return; }
      const tariffs = data || [];

      box.innerHTML = `<div class="table-wrap"><table><thead><tr>
        <th>Kode</th><th>Nama Paket</th><th>Program</th><th>Harga</th><th>Sesi</th>
        <th>Extra/Sesi</th><th>Deposit</th><th>Status</th><th class="no-print">Aksi</th>
      </tr></thead><tbody>
        ${tariffs.map(t => `<tr>
          <td><b>${esc(t.code)}</b></td>
          <td>${esc(t.name)}</td>
          <td>${esc(t.program)}</td>
          <td>${fmtMoney(t.price)}</td>
          <td>${t.sessions}</td>
          <td>${t.extra == null ? 'Belum ditetapkan' : fmtMoney(t.extra)}</td>
          <td>${fmtMoney(t.deposit)}</td>
          <td>${badge(t.active ? 'Aktif' : 'Nonaktif', t.active ? 'green' : 'red')}</td>
          <td class="no-print" data-id="${t.code}"></td>
        </tr>`).join('') || '<tr><td colspan="9"><div class="empty">Belum ada tarif.</div></td></tr>'}
      </tbody></table></div>`;

      if (!(ctx.isSuper || STATE.role === 'finance')) return;

      tariffs.forEach(t => {
        const td = box.querySelector(`td[data-id="${t.code}"]`);
        if (!td) return;
        td.append(btn('Edit', () => openFormModal({
          title: 'Edit Tarif ' + t.code,
          fields: [
            { name: 'name', label: 'Nama Paket', required: true },
            { name: 'program', label: 'Program', type: 'select', options: ['Reguler', 'Prestasi', 'Semi privat', 'Privat'], required: true },
            { name: 'price', label: 'Harga (Rp)', type: 'number', required: true, min: 0 },
            { name: 'sessions', label: 'Jumlah Sesi', type: 'number', required: true, min: 1 },
            { name: 'extra', label: 'Extra per Sesi (kosong = belum ditetapkan)', type: 'number', min: 0 },
            { name: 'deposit', label: 'Deposit Minimal (Rp)', type: 'number', required: true, min: 0 },
            { name: 'active', label: 'Status', type: 'select', options: [['true', 'Aktif'], ['false', 'Nonaktif']] }
          ],
          values: { ...t, extra: t.extra ?? '', active: String(t.active) },
          onSubmit: async v => {
            const { error: e2 } = await sb.from('tariffs').update({
              name: v.name.trim(),
              program: v.program,
              price: Number(v.price),
              sessions: Number(v.sessions),
              extra: v.extra === '' ? null : Number(v.extra),
              deposit: Number(v.deposit),
              active: v.active === 'true'
            }).eq('code', t.code);
            if (e2) throw new Error(e2.message);
            await ctx.reloadTariffs();
            toast('Tarif diperbarui');
            draw();
          }
        }), 'secondary', true));
      });

      box.append(btn('+ Tambah Tarif', () => openFormModal({
        title: 'Tambah Tarif',
        fields: [
          { name: 'code', label: 'Kode Paket', required: true },
          { name: 'name', label: 'Nama Paket', required: true },
          { name: 'program', label: 'Program', type: 'select', options: ['Reguler', 'Prestasi', 'Semi privat', 'Privat'], required: true },
          { name: 'price', label: 'Harga (Rp)', type: 'number', required: true, min: 0 },
          { name: 'sessions', label: 'Jumlah Sesi', type: 'number', required: true, min: 1 },
          { name: 'extra', label: 'Extra per Sesi (kosong = belum ditetapkan)', type: 'number', min: 0 },
          { name: 'deposit', label: 'Deposit Minimal (Rp)', type: 'number', required: true, min: 0, default: 0 }
        ],
        onSubmit: async v => {
          const { error: e2 } = await sb.from('tariffs').insert({
            code: v.code.trim().toUpperCase(),
            name: v.name.trim(),
            program: v.program,
            price: Number(v.price),
            sessions: Number(v.sessions),
            extra: v.extra === '' ? null : Number(v.extra),
            deposit: Number(v.deposit),
            active: true
          });
          if (e2) throw new Error(e2.message);
          await ctx.reloadTariffs();
          toast('Tarif ditambahkan');
          draw();
        }
      }), 'primary', true));
    };
    await draw();
  }
};
