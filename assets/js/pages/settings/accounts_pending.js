window.ACCOUNTS_SECTIONS = window.ACCOUNTS_SECTIONS || {};

window.ACCOUNTS_SECTIONS.pending = {
  render: async (box, ctx) => {
    box.innerHTML = `<div class="empty">Memuat pendaftar baru...</div>`;
    const { data, error } = await sb.from('athletes')
      .select('id,name,status,parent_name,parent_phone,approved,requested_tariff,created_at')
      .order('created_at', { ascending: false });
    if (error) { box.innerHTML = `<div class="empty">${esc(error.message)}</div>`; return; }

    const pending = (data || []).filter(a => !a.approved || a.status === 'Menunggu aktivasi');

    box.innerHTML = `
      <h3>Pendaftar Baru Menunggu Persetujuan (${pending.length})</h3>
      <div class="table-wrap"><table><thead><tr>
        <th>ID</th><th>Nama</th><th>Paket</th><th>Ortu / HP</th><th>Status</th><th class="no-print">Aksi</th>
      </tr></thead><tbody>
        ${pending.map(a => `<tr>
          <td><b>${esc(a.id)}</b></td>
          <td>${esc(a.name)}</td>
          <td>${esc(a.requested_tariff || '-')}</td>
          <td>${esc(a.parent_name || '-')} / ${esc(a.parent_phone || '-')}</td>
          <td>${badge(a.status, 'amber')}</td>
          <td class="no-print" data-pend="${a.id}"></td>
        </tr>`).join('') || '<tr><td colspan="6"><div class="empty">Tidak ada pendaftar baru.</div></td></tr>'}
      </tbody></table></div>`;

    const approve = async (a) => {
      const def = STATE.settings?.default_password || '123456';
      const ok = await confirmDialog(`Setujui pendaftaran ${a.name}? Status Aktif, akun login dibuat, tagihan paket & pendaftaran dibuat.`);
      if (!ok) return;
      try {
        await callAdminUsers({
          action: 'create_user',
          email: a.id.toLowerCase() + CDSC.EMAIL_DOMAIN,
          password: def,
          role: 'athlete',
          name: a.name,
          athlete_id: a.id
        });

        const { error: eUp } = await sb.from('athletes').update({ status: 'Aktif', approved: true }).eq('id', a.id);
        if (eUp) throw new Error(eUp.message);

        const { data: tariffs } = await sb.from('tariffs').select('*');
        const tariff = (tariffs || []).find(t => t.code === a.requested_tariff);

        if (tariff) {
          const period = ymNow();
          const grace = Number(STATE.settings?.carry_over_deadline_day || 15);
          const parts = period.split('-');
          const y = Number(parts[0]);
          const m = Number(parts[1]);
          const nextM = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
          const validUntil = `${nextM}-${String(grace).padStart(2, '0')}`;

          const { data: pkg, error: ePkg } = await sb.from('packages').insert({
            athlete_id: a.id,
            code: tariff.code,
            period: period,
            status: 'Aktif',
            used: 0,
            carry_in: 0,
            snapshot_sessions: tariff.sessions,
            snapshot_name: tariff.name,
            snapshot_price: tariff.price,
            snapshot_extra: tariff.extra,
            snapshot_deposit: tariff.deposit,
            valid_until: validUntil,
            activated_at: todayStr()
          }).select().maybeSingle();
          if (ePkg) throw new Error(ePkg.message);

          const { data: inv, error: eInv } = await sb.from('invoices').insert({
            athlete_id: a.id,
            type: 'Paket latihan',
            amount: tariff.price,
            date: todayStr(),
            package_id: pkg.id
          }).select().maybeSingle();
          if (eInv) throw new Error(eInv.message);

          await sb.from('packages').update({ invoice_id: inv.id }).eq('id', pkg.id);
        }

        const fee = Number(STATE.settings?.registration_fee || 0);
        if (fee > 0) {
          await sb.from('invoices').insert({
            athlete_id: a.id,
            type: 'Pendaftaran',
            amount: fee,
            date: todayStr()
          });
        }

        toast(`Pendaftaran ${a.name} disetujui. ID: ${a.id}, Password: ${def}`);
        ctx.refresh();
      } catch (e) {
        toast('Gagal approve: ' + e.message, true);
      }
    };

    pending.forEach(a => {
      const td = box.querySelector(`td[data-pend="${a.id}"]`);
      if (!td) return;
      if (!(ctx.isSuper || STATE.role === 'field')) return;

      td.append(btn('Setujui & Aktifkan', () => approve(a), 'primary', true), ' ');
      td.append(btn('Tolak', async () => {
        const ok = await confirmDialog(`Tolak dan hapus pendaftaran ${a.name}?`);
        if (!ok) return;
        await sb.from('athletes').delete().eq('id', a.id);
        toast('Pendaftaran ditolak');
        ctx.refresh();
      }, 'danger', true));
    });
  }
};
