window.SETTINGS_TABS = window.SETTINGS_TABS || {};

window.SETTINGS_TABS.honor = {
  label: 'Honor & Payee',
  render: async (box, ctx) => {
    const draw = async () => {
      const { data: payees } = await sb.from('honor_payees').select('*').order('created_at');
      const { data: coaches } = await sb.from('coaches').select('*').order('name');

      box.innerHTML = `<p class="subtext">Honor pelatih diambil dari tarif per sesi atau daftar payee manajemen/bonus.</p>
        <div class="table-wrap"><table><thead><tr>
          <th>Nama</th><th>Jenis</th><th>Jabatan / Pelatih</th><th>Tipe</th><th>Tarif</th><th>Status</th><th class="no-print">Aksi</th>
        </tr></thead><tbody>
          ${(payees || []).map(p => {
            const coachObj = p.coach_id ? (coaches || []).find(c => c.id === p.coach_id) : null;
            const posText = p.position || (p.coach_id ? ((coachObj && coachObj.name) || p.coach_id) : '-');
            return `<tr>
              <td><b>${esc(p.name)}</b></td>
              <td>${esc(p.kind)}</td>
              <td>${esc(posText)}</td>
              <td>${p.pay_type === 'per_sesi' ? 'Per Sesi' : 'Bulanan'}</td>
              <td>${fmtMoney(p.rate)}</td>
              <td>${badge(p.status, p.status === 'Aktif' ? 'green' : 'red')}</td>
              <td class="no-print" data-id="${p.id}"></td>
            </tr>`;
          }).join('') || '<tr><td colspan="7"><div class="empty">Belum ada data honor.</div></td></tr>'}
        </tbody></table></div>`;

      if (!(ctx.isSuper || STATE.role === 'finance')) return;

      (payees || []).forEach(p => {
        const td = box.querySelector(`td[data-id="${p.id}"]`);
        if (!td) return;
        td.append(btn('Edit', () => openFormModal({
          title: 'Edit Payee',
          fields: [
            { name: 'name', label: 'Nama', required: true },
            { name: 'kind', label: 'Jenis', type: 'select', options: [['pelatih', 'Pelatih'], ['manajemen', 'Manajemen / Lain']], required: true },
            { name: 'coach_id', label: 'Tautkan Pelatih (opsional)', type: 'select', options: [['', '— Tidak —'], ...(coaches || []).map(c => [c.id, c.name])] },
            { name: 'position', label: 'Jabatan / Keterangan' },
            { name: 'pay_type', label: 'Tipe Pembayaran', type: 'select', options: [['per_sesi', 'Per Sesi'], ['bulanan', 'Bulanan']], required: true },
            { name: 'rate', label: 'Tarif (Rp)', type: 'number', required: true, min: 0 },
            { name: 'status', label: 'Status', type: 'select', options: ['Aktif', 'Off'] }
          ],
          values: p,
          onSubmit: async v => {
            const { error } = await sb.from('honor_payees').update({
              name: v.name.trim(),
              kind: v.kind,
              coach_id: v.coach_id || null,
              position: v.position || null,
              pay_type: v.pay_type,
              rate: Number(v.rate),
              status: v.status
            }).eq('id', p.id);
            if (error) throw new Error(error.message);
            toast('Payee diperbarui');
            draw();
          }
        }), 'secondary', true));
      });

      box.append(btn('+ Tambah Payee', () => openFormModal({
        title: 'Tambah Payee Honor',
        fields: [
          { name: 'name', label: 'Nama', required: true },
          { name: 'kind', label: 'Jenis', type: 'select', options: [['pelatih', 'Pelatih'], ['manajemen', 'Manajemen / Lain']], required: true },
          { name: 'coach_id', label: 'Tautkan Pelatih (opsional)', type: 'select', options: [['', '— Tidak —'], ...(coaches || []).map(c => [c.id, c.name])] },
          { name: 'position', label: 'Jabatan / Keterangan' },
          { name: 'pay_type', label: 'Tipe Pembayaran', type: 'select', options: [['per_sesi', 'Per Sesi'], ['bulanan', 'Bulanan']], required: true },
          { name: 'rate', label: 'Tarif (Rp)', type: 'number', required: true, min: 0 },
          { name: 'status', label: 'Status', type: 'select', options: ['Aktif', 'Off'] }
        ],
        onSubmit: async v => {
          const { error } = await sb.from('honor_payees').insert({
            name: v.name.trim(),
            kind: v.kind,
            coach_id: v.coach_id || null,
            position: v.position || null,
            pay_type: v.pay_type,
            rate: Number(v.rate),
            status: v.status
          });
          if (error) throw new Error(error.message);
          toast('Payee ditambahkan');
          draw();
        }
      }), 'primary', true));
    };
    await draw();
  }
};
