window.SETTINGS_TABS = window.SETTINGS_TABS || {};

(function() {
  const syncStaffRole = async (email, name, role, coachId) => {
    const { data, error } = await sb.rpc('admin_sync_staff_role', {
      p_email: email, p_name: name, p_role: role, p_coach_id: coachId || null
    });
    if (error) throw new Error(error.message);
    return data;
  };

  const createOrSyncStaff = async (opts) => {
    const def = STATE.settings?.default_password || '123456';
    const pass = opts.password || def;
    const email = opts.email.trim().toLowerCase();
    const name = opts.name.trim();
    const role = opts.role;
    const coachId = opts.coach_id || null;

    let syncOk = false;
    try {
      await syncStaffRole(email, name, role, coachId);
      syncOk = true;
    } catch (_) { syncOk = false; }

    if (!syncOk) {
      try {
        await callAdminUsers({
          action: 'create_user',
          email: email, password: pass, role: role,
          name: name, coach_id: coachId || undefined
        });
      } catch (e) {
        if (!/already|exists|registered/i.test(e.message)) throw e;
      }
      await syncStaffRole(email, name, role, coachId);
    }
    toast(`Akun ${name} (${role}) siap. Password: ${pass}`);
  };

  const approveAthlete = async (a, refreshCb) => {
    const def = STATE.settings?.default_password || '123456';
    if (!await confirmDialog(`Setujui pendaftaran ${a.name}?\nStatus akan Aktif, akun login dibuat, dan tagihan paket & pendaftaran dibuat.`)) return;
    try {
      await callAdminUsers({
        action: 'create_user',
        email: a.id.toLowerCase() + CDSC.EMAIL_DOMAIN,
        password: def, role: 'athlete', name: a.name, athlete_id: a.id
      });
      const { error: eUp } = await sb.from('athletes').update({ status: 'Aktif', approved: true }).eq('id', a.id);
      if (eUp) throw new Error(eUp.message);

      const { data: tariffs } = await sb.from('tariffs').select('*');
      const tariff = (tariffs || []).find(t => t.code === a.requested_tariff);

      if (tariff) {
        const period = ymNow();
        const grace = Number(STATE.settings?.carry_over_deadline_day || 15);
        const parts = period.split('-');
        const y = Number(parts[0]); const m = Number(parts[1]);
        const nextM = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
        const validUntil = `${nextM}-${String(grace).padStart(2, '0')}`;

        const { data: pkg, error: ePkg } = await sb.from('packages').insert({
          athlete_id: a.id, code: tariff.code, period: period, status: 'Aktif',
          used: 0, carry_in: 0,
          snapshot_sessions: tariff.sessions, snapshot_name: tariff.name,
          snapshot_price: tariff.price, snapshot_extra: tariff.extra,
          snapshot_deposit: tariff.deposit, valid_until: validUntil,
          activated_at: todayStr()
        }).select().maybeSingle();
        if (ePkg) throw new Error(ePkg.message);

        const { data: inv, error: eInv } = await sb.from('invoices').insert({
          athlete_id: a.id, type: 'Paket latihan', amount: tariff.price,
          date: todayStr(), package_id: pkg.id
        }).select().maybeSingle();
        if (eInv) throw new Error(eInv.message);

        await sb.from('packages').update({ invoice_id: inv.id }).eq('id', pkg.id);
      }

      const fee = Number(STATE.settings?.registration_fee || 0);
      if (fee > 0) {
        await sb.from('invoices').insert({
          athlete_id: a.id, type: 'Pendaftaran', amount: fee, date: todayStr()
        });
      }

      toast(`Pendaftaran ${a.name} disetujui. ID: ${a.id}, Password: ${def}`);
      if (refreshCb) refreshCb();
    } catch (e) {
      toast('Gagal approve: ' + e.message, true);
    }
  };

  const renderAccounts = async (box, ctx) => {
    const [rRes, aRes, cRes] = await Promise.all([
      sb.from('user_roles').select('*').order('created_at'),
      sb.from('athletes').select('id,name,status,auth_user_id,parent_name,parent_phone,approved,requested_tariff,created_at').order('created_at', { ascending: false }),
      sb.from('coaches').select('id,name,phone,status,auth_user_id').order('name')
    ]);

    const allAth = aRes.data || [];
    const allCoaches = cRes.data || [];
    const pending = allAth.filter(a => !a.approved || a.status === 'Menunggu aktivasi');
    const noAcc = allAth.filter(a => a.approved && !a.auth_user_id && a.status === 'Aktif');
    const unlinkedCoaches = allCoaches.filter(c => !c.auth_user_id);

    box.innerHTML = `
      <h3>Pendaftar Baru Menunggu Persetujuan (${pending.length})</h3>
      <div class="table-wrap"><table><thead><tr><th>ID</th><th>Nama</th><th>Paket</th><th>Ortu / HP</th><th>Status</th><th class="no-print">Aksi</th></tr></thead><tbody>
        ${pending.map(a => `<tr>
          <td><b>${esc(a.id)}</b></td><td>${esc(a.name)}</td><td>${esc(a.requested_tariff || '-')}</td>
          <td>${esc(a.parent_name || '-')} / ${esc(a.parent_phone || '-')}</td>
          <td>${badge(a.status, 'amber')}</td><td class="no-print" data-pend="${a.id}"></td>
        </tr>`).join('') || '<tr><td colspan="6"><div class="empty">Tidak ada pendaftar baru.</div></td></tr>'}
      </tbody></table></div>

      <h3 style="margin-top:20px">Akun Staf & Pelatih (${(rRes.data || []).length})</h3>
      <div class="table-wrap"><table><thead><tr><th>Nama</th><th>Email</th><th>Role</th><th class="no-print">Aksi</th></tr></thead><tbody>
        ${(rRes.data || []).map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email || '-')}</td><td>${badge(u.role, 'blue')}</td><td class="no-print" data-uid="${u.user_id}"></td></tr>`).join('') || '<tr><td colspan="4"><div class="empty">Belum ada staf/pelatih.</div></td></tr>'}
      </tbody></table></div>
      ${ctx.isSuper ? '<div style="margin-top:10px" class="no-print" id="staffAddWrap"></div>' : ''}

      <h3 style="margin-top:20px">Pelatih Belum Terhubung Akun (${unlinkedCoaches.length})</h3>
      <div class="table-wrap"><table><thead><tr><th>ID</th><th>Nama Pelatih</th><th>No. HP</th><th class="no-print">Aksi</th></tr></thead><tbody>
        ${unlinkedCoaches.map(c => `<tr>
          <td><b>${esc(c.id)}</b></td><td>${esc(c.name)}</td><td>${esc(c.phone || '-')}</td>
          <td class="no-print" data-coach="${c.id}"></td>
        </tr>`).join('') || '<tr><td colspan="4"><div class="empty">Semua pelatih sudah punya akun login.</div></td></tr>'}
      </tbody></table></div>

      <h3 style="margin-top:20px">Atlet Aktif Belum Memiliki Akun (${noAcc.length})</h3>
      <div class="table-wrap"><table><thead><tr><th>ID</th><th>Nama</th><th>Status</th><th>Ortu</th><th class="no-print">Aksi</th></tr></thead><tbody>
        ${noAcc.map(a => `<tr>
          <td><b>${esc(a.id)}</b></td><td>${esc(a.name)}</td><td>${esc(a.status)}</td><td>${esc(a.parent_name || '-')} (${esc(a.parent_phone || '-')})</td>
          <td class="no-print" data-aid="${a.id}"></td>
        </tr>`).join('') || '<tr><td colspan="5"><div class="empty">Semua atlet aktif sudah punya akun login.</div></td></tr>'}
      </tbody></table></div>
      ${(ctx.isSuper || STATE.role === 'field') && noAcc.length ? '<div style="margin-top:10px" class="no-print" id="bulkAccWrap"></div>' : ''}`;

    pending.forEach(a => {
      const td = box.querySelector(`td[data-pend="${a.id}"]`);
      if (!td) return;
      if (ctx.isSuper || STATE.role === 'field') {
        td.append(btn('Setujui & Aktifkan', () => approveAthlete(a, ctx.refresh), 'primary', true), ' ');
        td.append(btn('Tolak', async () => {
          if (!await confirmDialog(`Tolak dan hapus pendaftaran ${a.name}?`)) return;
          await sb.from('athletes').delete().eq('id', a.id);
          toast('Pendaftaran ditolak');
          ctx.refresh();
        }, 'danger', true));
      }
    });

    if (ctx.isSuper) {
      (rRes.data || []).forEach(u => {
        const td = box.querySelector(`td[data-uid="${u.user_id}"]`);
        if (!td) return;
        td.append(btn('Reset Pass', async () => {
          const def = STATE.settings?.default_password || '123456';
          if (!await confirmDialog(`Reset password ${u.name} ke "${def}"?`)) return;
          await callAdminUsers({ action: 'reset_password', user_id: u.user_id, new_password: def });
          toast('Password direset');
        }, 'secondary', true));
      });

      const staffWrap = box.querySelector('#staffAddWrap');
      if (staffWrap) {
        staffWrap.append(btn('+ Tambah Staf / Pelatih (Email)', () => {
          const coachOptions = [['', '— Tidak ditautkan —'], ...allCoaches.map(c => [c.id, `${c.name} (${c.id})`])];
          openFormModal({
            title: 'Tambah Staf / Pelatih',
            fields: [
              { name: 'name', label: 'Nama', required: true },
              { name: 'email', label: 'Email', type: 'email', required: true },
              { name: 'password', label: 'Password', required: true, default: '123456' },
              { name: 'role', label: 'Role', type: 'select', options: [['super', 'Super Admin'], ['field', 'Admin Lapangan'], ['finance', 'Admin Keuangan'], ['coach', 'Pelatih']], required: true },
              { name: 'coach_id', label: 'Tautkan ke Data Pelatih (opsional)', type: 'select', options: coachOptions }
            ],
            values: { role: 'coach', password: '123456', coach_id: '' },
            onSubmit: async v => {
              await createOrSyncStaff({
                name: v.name.trim(),
                email: v.email.trim().toLowerCase(),
                password: v.password,
                role: v.role,
                coach_id: v.coach_id || null
              });
              ctx.refresh();
            }
          });
        }), 'primary', true));
      }
    }

    unlinkedCoaches.forEach(c => {
      const td = box.querySelector(`td[data-coach="${c.id}"]`);
      if (!td || !ctx.isSuper) return;
      td.append(btn('Buat / Sinkron Akun', () => {
        const def = STATE.settings?.default_password || '123456';
        openFormModal({
          title: `Akun Pelatih - ${c.name}`,
          fields: [
            { name: 'email', label: 'Email Login', type: 'email', required: true, full: true },
            { name: 'password', label: 'Password', required: true, default: def }
          ],
          values: { email: c.id.toLowerCase() + CDSC.EMAIL_DOMAIN, password: def },
          onSubmit: async v => {
            await createOrSyncStaff({
              name: c.name,
              email: v.email.trim().toLowerCase(),
              password: v.password,
              role: 'coach',
              coach_id: c.id
            });
            ctx.refresh();
          }
        });
      }, 'primary', true));
    });

    noAcc.forEach(a => {
      const td = box.querySelector(`td[data-aid="${a.id}"]`);
      if (!td) return;
      td.append(btn('Buat Akun', async () => {
        const def = STATE.settings?.default_password || '123456';
        if (!await confirmDialog(`Buat akun login untuk ${a.name} (${a.id})? Password: ${def}`)) return;
        await callAdminUsers({
          action: 'create_user',
          email: a.id.toLowerCase() + CDSC.EMAIL_DOMAIN,
          password: def, role: 'athlete', name: a.name, athlete_id: a.id
        });
        toast('Akun atlet dibuat');
        ctx.refresh();
      }, 'secondary', true));
    });

    const bulkWrap = box.querySelector('#bulkAccWrap');
    if (bulkWrap) {
      bulkWrap.append(btn(`⚡ Buat Akun Massal (${noAcc.length} atlet)`, async () => {
        if (!await confirmDialog(`Buat akun login untuk ${noAcc.length} atlet sekaligus?`)) return;
        const def = STATE.settings?.default_password || '123456';
        const items = noAcc.map(a => ({
          athlete_id: a.id, name: a.name,
          email: a.id.toLowerCase() + CDSC.EMAIL_DOMAIN,
          password: def
        }));
        const res = await callAdminUsers({ action: 'batch_create_athletes', items });
        const ok = (res.results || []).filter(r => r.ok).length;
        toast(`Selesai: ${ok} akun dibuat, ${items.length - ok} gagal`);
        ctx.refresh();
      }, 'primary', true));
    }
  };

  window.SETTINGS_TABS.accounts = {
    label: 'Akun & Role',
    render: renderAccounts
  };
})();
