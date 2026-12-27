window.PAGES = window.PAGES || {};
window.PAGES.finance = () => {
  const isFinance = ['super', 'finance'].includes(STATE.role);
  const head = el('div', `<div><h1>Pembayaran</h1><p>Paket latihan, tagihan, verifikasi pembayaran, pengeluaran, honor pelatih, dan tunggakan.</p></div>`, 'page-head');
  const subBar = el('div', '', 'toolbar');
  subBar.style.marginBottom = '14px';
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');

  const subs = [
    ['packages', 'Paket & Tagihan'],
    ['receipts', 'Pembayaran'],
    ['expenses', 'Pengeluaran'],
    ['honor', 'Honor Pelatih'],
    ['arrears', 'Tunggakan']
  ];
  let active = 'packages';
  let pkgFilter = { period: '', status: '', q: '' };

  const drawSubs = () => {
    subBar.replaceChildren();
    subs.forEach(([k, l]) => {
      subBar.append(btn(l, () => { active = k; drawSubs(); renderActive(); }, active === k ? '' : 'secondary', true));
    });
  };

  const loadAll = async () => {
    const [ath, inv, rec, pkgs, tar, exp, att] = await Promise.all([
      sb.from('athletes').select('id,name,parent_name,parent_phone,program,status').order('name'),
      sb.from('invoices').select('*').order('date', { ascending: false }),
      sb.from('receipts').select('*').order('date', { ascending: false }),
      sb.from('packages').select('*').order('created_at', { ascending: false }),
      sb.from('tariffs').select('*').order('code'),
      sb.from('expenses').select('*').order('date', { ascending: false }),
      sb.from('attendance').select('id,athlete_id,status,package_id,alloc_type,session_id').eq('status', 'Hadir')
    ]);
    return {
      athletes: ath.data || [],
      invoices: inv.data || [],
      receipts: rec.data || [],
      packages: pkgs.data || [],
      tariffs: tar.data || [],
      expenses: exp.data || [],
      attendance: att.data || []
    };
  };

  const paidOf = (invId, receipts) => {
    return receipts
      .filter(r => r.invoice_id === invId && r.status === 'Terverifikasi')
      .reduce((s, r) => s + Number(r.amount || 0), 0);
  };

  const pendingOf = (invId, receipts) => {
    return receipts
      .filter(r => r.invoice_id === invId && r.status === 'Menunggu')
      .reduce((s, r) => s + Number(r.amount || 0), 0);
  };

  const renderPackages = async () => {
    box.innerHTML = `<div class="empty">Memuat paket & tagihan...</div>`;
    const data = await loadAll();
    const athletes = data.athletes;
    const packages = data.packages;
    const invoices = data.invoices;
    const receipts = data.receipts;
    const tariffs = data.tariffs;
    const attendance = data.attendance;

    const athMap = {};
    athletes.forEach(a => { athMap[a.id] = a; });

    const invByPkg = {};
    invoices.forEach(i => { if (i.package_id) invByPkg[i.package_id] = i; });

    const attByAth = {};
    attendance.forEach(a => {
      attByAth[a.athlete_id] = (attByAth[a.athlete_id] || 0) + 1;
    });

    let rows = packages.map(p => {
      const ath = athMap[p.athlete_id] || {};
      let inv = invByPkg[p.id];
      if (!inv) {
        inv = invoices.find(i => i.athlete_id === p.athlete_id && i.type === 'Paket latihan' && !i.void);
      }
      const paid = inv ? paidOf(inv.id, receipts) : 0;
      const invAmt = inv ? Number(inv.amount || 0) : Number(p.snapshot_price || 0);
      const totalSesi = Number(p.snapshot_sessions || 0) + Number(p.carry_in || 0);
      const sisa = Math.max(0, totalSesi - Number(p.used || 0));

      let ket = 'Belum';
      if (inv) {
        if (paid >= invAmt) ket = 'Lunas';
        else if (paid > 0) ket = 'Sebagian';
        else ket = 'Belum';
      }

      return {
        kind: 'pkg',
        pkg: p,
        ath,
        inv,
        paid,
        invAmt,
        sisa,
        totalSesi,
        ket
      };
    });

    const pkgAthIds = new Set(rows.map(r => r.pkg.athlete_id));
    Object.keys(attByAth).forEach(athId => {
      if (pkgAthIds.has(athId)) return;
      const ath = athMap[athId];
      if (!ath) return;
      rows.push({
        kind: 'extra',
        pkg: null,
        ath,
        inv: null,
        paid: 0,
        invAmt: 0,
        sisa: 0,
        totalSesi: 0,
        attCount: attByAth[athId],
        ket: 'Belum'
      });
    });

    if (pkgFilter.period) {
      rows = rows.filter(r => (r.pkg ? r.pkg.period : '') === pkgFilter.period);
    }
    if (pkgFilter.status) {
      rows = rows.filter(r => r.ket === pkgFilter.status);
    }
    if (pkgFilter.q.trim()) {
      const q = pkgFilter.q.trim().toLowerCase();
      rows = rows.filter(r => {
        const text = [
          r.ath?.id || '',
          r.ath?.name || '',
          r.pkg?.snapshot_name || '',
          r.pkg?.code || ''
        ].join(' ').toLowerCase();
        return text.includes(q);
      });
    }

    rows.sort((a, b) => (a.ath?.name || '').localeCompare(b.ath?.name || ''));

    const periods = Array.from(new Set(packages.map(p => p.period).filter(Boolean))).sort().reverse();

    box.innerHTML = `
      <div class="filter-bar no-print">
        <div class="filter-item">
          <label>Periode</label>
          <select id="pkgPeriod">
            <option value="">Semua Periode</option>
            ${periods.map(p => `<option value="${esc(p)}" ${pkgFilter.period === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
          </select>
        </div>
        <div class="filter-item">
          <label>Status Bayar</label>
          <select id="pkgStatus">
            <option value="">Semua</option>
            <option value="Lunas" ${pkgFilter.status === 'Lunas' ? 'selected' : ''}>Lunas</option>
            <option value="Belum" ${pkgFilter.status === 'Belum' ? 'selected' : ''}>Belum</option>
            <option value="Sebagian" ${pkgFilter.status === 'Sebagian' ? 'selected' : ''}>Sebagian</option>
          </select>
        </div>
        <div class="filter-item">
          <label>Cari</label>
          <input id="pkgQ" value="${esc(pkgFilter.q)}" placeholder="Nama / ID / paket...">
        </div>
        <div class="filter-item">
          <label>&nbsp;</label>
          <button class="btn secondary small" id="pkgReset">Reset</button>
        </div>
      </div>
      <div class="actions" style="margin-bottom:12px" id="pkgAct"></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th><th>Nama Atlet</th><th>Paket</th><th>Periode</th><th>Harga</th>
              <th>Terpakai</th><th>Berlaku s.d.</th><th>Sisa</th><th>Ket</th><th class="no-print">Aksi</th>
            </tr>
          </thead>
          <tbody id="pkgTbody"></tbody>
        </table>
      </div>`;

    const tbody = box.querySelector('#pkgTbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="10"><div class="empty">Belum ada data paket/tagihan.</div></td></tr>';
    } else {
      rows.forEach((r, idx) => {
        const ath = r.ath || {};
        const p = r.pkg;
        const paketName = p ? (p.snapshot_name || p.code) : 'Tanpa Paket / Extra';
        const periode = p ? p.period : '-';
        const harga = p ? fmtMoney(p.snapshot_price) : '-';
        const terpakai = p ? `${p.used || 0} / ${r.totalSesi}` : `${r.attCount || 0} sesi`;
        const valid = p ? fmtDate(p.valid_until) : '-';
        const sisaTxt = p ? `Carry ${p.carry_in || 0} / Sisa ${r.sisa}` : '0';
        const ketLabel = (r.ket === 'Sebagian' && r.inv)
          ? `Sebagian (Sisa ${fmtMoney(Math.max(0, r.invAmt - r.paid))})`
          : r.ket;
        const ketColor = r.ket === 'Lunas' ? 'green' : (r.ket === 'Sebagian' ? 'amber' : 'red');

        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td><b>${esc(ath.id || '-')}</b></td>
          <td><b>${esc(ath.name || '-')}</b></td>
          <td>${esc(paketName)}</td>
          <td>${esc(periode)}</td>
          <td>${harga}</td>
          <td>${terpakai}</td>
          <td>${valid}</td>
          <td>${sisaTxt}</td>
          <td>${badge(ketLabel, ketColor)}</td>
          <td class="no-print"></td>`;
        const tdAct = tr.lastElementChild;
        tbody.appendChild(tr);

        if (!isFinance) return;
        const inv = r.inv;
        const pkg = r.pkg;

        if (inv && r.paid < r.invAmt) {
          const sisaBayar = r.invAmt - r.paid;

          tdAct.append(btn('✅ Tandai Lunas', async () => {
            if (!await confirmDialog(`Tandai LUNAS tagihan ${ath.name} sebesar ${fmtMoney(sisaBayar)}?`)) return;
            const { error } = await sb.from('receipts').insert({
              invoice_id: inv.id,
              athlete_id: ath.id,
              amount: sisaBayar,
              method: 'Tunai',
              date: todayStr(),
              ref: 'Tandai Lunas Cepat',
              status: 'Terverifikasi',
              verified_at: new Date().toISOString(),
              verified_by: STATE.profile?.name || STATE.role
            });
            if (error) return toast(error.message, true);
            toast('Tagihan ditandai lunas');
            renderPackages();
          }, 'primary', true), ' ');

          tdAct.append(btn('💵 Bayar Sebagian', () => {
            openFormModal({
              title: `Bayar Sebagian - ${ath.name}`,
              fields: [
                { name: 'amount', label: `Nominal (sisa ${fmtMoney(sisaBayar)})`, type: 'number', required: true, min: 1, default: sisaBayar },
                { name: 'method', label: 'Metode', type: 'select', options: ['Transfer', 'Tunai', 'QRIS'], required: true },
                { name: 'ref', label: 'Referensi / Catatan', full: true }
              ],
              values: { method: 'Transfer' },
              onSubmit: async v => {
                const amt = Number(v.amount);
                if (amt <= 0) throw new Error('Nominal tidak valid');
                const { error } = await sb.from('receipts').insert({
                  invoice_id: inv.id,
                  athlete_id: ath.id,
                  amount: amt,
                  method: v.method,
                  date: todayStr(),
                  ref: v.ref || null,
                  status: 'Terverifikasi',
                  verified_at: new Date().toISOString(),
                  verified_by: STATE.profile?.name || STATE.role
                });
                if (error) throw new Error(error.message);
                toast('Pembayaran sebagian dicatat');
                renderPackages();
              }
            });
          }, 'secondary', true), ' ');
        }

        if (pkg) {
          if (pkg.status === 'Menunggu') {
            tdAct.append(btn('Setujui', async () => {
              const { error } = await sb.from('packages').update({ status: 'Disetujui' }).eq('id', pkg.id);
              if (error) return toast(error.message, true);
              renderPackages();
            }, 'secondary', true), ' ');
          }
          if (pkg.status === 'Disetujui' || pkg.status === 'Menunggu') {
            tdAct.append(btn('Aktifkan', async () => {
              const { error } = await sb.from('packages').update({ status: 'Aktif', activated_at: todayStr() }).eq('id', pkg.id);
              if (error) return toast(error.message, true);
              await sb.from('athletes').update({ status: 'Aktif' }).eq('id', pkg.athlete_id);
              toast('Paket aktif');
              renderPackages();
            }, 'secondary', true), ' ');
          }
          if (pkg.status === 'Menunggu') {
            tdAct.append(btn('Tolak', async () => {
              const { error } = await sb.from('packages').update({ status: 'Ditolak' }).eq('id', pkg.id);
              if (error) return toast(error.message, true);
              renderPackages();
            }, 'danger', true));
          }
        }
      });
    }

    const bindFilter = (selId, key) => {
      const elx = box.querySelector(selId);
      if (!elx) return;
      elx.oninput = elx.onchange = () => {
        pkgFilter[key] = elx.value;
        renderPackages();
      };
    };
    bindFilter('#pkgPeriod', 'period');
    bindFilter('#pkgStatus', 'status');
    bindFilter('#pkgQ', 'q');

    const resetF = box.querySelector('#pkgReset');
    if (resetF) {
      resetF.onclick = () => {
        pkgFilter = { period: '', status: '', q: '' };
        renderPackages();
      };
    }

    if (isFinance) {
      box.querySelector('#pkgAct').append(btn('+ Buat Paket & Tagihan', () => {
        const activeAth = athletes.filter(a => ['Aktif', 'Menunggu aktivasi'].includes(a.status));
        openFormModal({
          title: 'Buat Paket Latihan',
          fields: [
            { name: 'athlete_id', label: 'Atlet', type: 'select', options: activeAth.map(a => [a.id, `${a.name} (${a.id}) · ${a.program}`]), required: true },
            { name: 'code', label: 'Paket', type: 'select', options: tariffs.map(t => [t.code, `${t.name} · ${fmtMoney(t.price)} (${t.sessions} sesi)`]), required: true },
            { name: 'period', label: 'Periode (YYYY-MM)', type: 'month', required: true, default: ymNow() }
          ],
          onSubmit: async v => {
            const t = tariffs.find(x => x.code === v.code);
            if (!t) throw new Error('Tarif tidak ditemukan');
            const grace = Number(STATE.settings?.carry_over_deadline_day || 15);
            const parts = v.period.split('-');
            const y = Number(parts[0]);
            const m = Number(parts[1]);
            const nextM = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
            const validUntil = `${nextM}-${String(grace).padStart(2, '0')}`;

            const { data: pkg, error: e1 } = await sb.from('packages').insert({
              athlete_id: v.athlete_id,
              code: t.code,
              period: v.period,
              status: 'Menunggu',
              used: 0,
              carry_in: 0,
              snapshot_sessions: t.sessions,
              snapshot_name: t.name,
              snapshot_price: t.price,
              snapshot_extra: t.extra,
              snapshot_deposit: t.deposit,
              valid_until: validUntil
            }).select().maybeSingle();
            if (e1) throw new Error(e1.message);

            const { data: inv, error: e2 } = await sb.from('invoices').insert({
              athlete_id: v.athlete_id,
              type: 'Paket latihan',
              amount: t.price,
              date: todayStr(),
              package_id: pkg.id
            }).select().maybeSingle();
            if (e2) throw new Error(e2.message);

            await sb.from('packages').update({ invoice_id: inv.id }).eq('id', pkg.id);
            toast('Paket & tagihan dibuat');
            renderPackages();
          }
        });
      }), 'primary'));
    }
  };

  const renderReceipts = async () => {
    box.innerHTML = `<div class="empty">Memuat pembayaran...</div>`;
    const { athletes, invoices, receipts } = await loadAll();
    const athMap = {};
    athletes.forEach(a => { athMap[a.id] = a; });
    const invMap = {};
    invoices.forEach(i => { invMap[i.id] = i; });

    box.innerHTML = `
      <div class="actions" style="margin-bottom:12px" id="recAct"></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th><th>Atlet</th><th>Jenis Tagihan</th><th>Nominal</th>
              <th>Metode</th><th>Status</th><th>Keterangan</th><th class="no-print">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${receipts.map(r => {
              const inv = invMap[r.invoice_id];
              const ath = athMap[(inv && inv.athlete_id) || r.athlete_id];
              return `<tr>
                <td>${fmtDate(r.date)}</td>
                <td><b>${esc((ath && ath.name) || '-')}</b></td>
                <td>${esc((inv && inv.type) || '-')}</td>
                <td><b>${fmtMoney(r.amount)}</b></td>
                <td>${esc(r.method)}</td>
                <td>${badge(r.status, r.status === 'Terverifikasi' ? 'green' : r.status === 'Menunggu' ? 'amber' : 'red')}</td>
                <td>${esc(r.ref || r.reason || r.void_reason || '-')}</td>
                <td class="no-print" data-rid="${r.id}"></td>
              </tr>`;
            }).join('') || '<tr><td colspan="8"><div class="empty">Belum ada pembayaran.</div></td></tr>'}
          </tbody>
        </table>
      </div>`;

    if (isFinance) {
      box.querySelector('#recAct').append(btn('+ Catat Pembayaran', () => {
        const openInv = invoices.filter(i => !i.void && i.amount - paidOf(i.id, receipts) - pendingOf(i.id, receipts) > 0);
        if (!openInv.length) return toast('Tidak ada tagihan terbuka', true);

        openFormModal({
          title: 'Catat Pembayaran',
          fields: [
            {
              name: 'invoice_id',
              label: 'Tagihan',
              type: 'select',
              options: openInv.map(i => {
                const athName = (athMap[i.athlete_id] && athMap[i.athlete_id].name) || i.athlete_id;
                const sisa = i.amount - paidOf(i.id, receipts);
                return [i.id, `${athName} · ${i.type} · sisa ${fmtMoney(sisa)}`];
              }),
              required: true
            },
            { name: 'amount', label: 'Nominal (Rp)', type: 'number', required: true, min: 1 },
            { name: 'method', label: 'Metode', type: 'select', options: ['Transfer', 'Tunai', 'QRIS'], required: true },
            { name: 'date', label: 'Tanggal', type: 'date', required: true, default: todayStr() },
            { name: 'ref', label: 'Referensi / Bukti', full: true }
          ],
          onSubmit: async v => {
            const inv = invMap[v.invoice_id];
            const { error } = await sb.from('receipts').insert({
              invoice_id: v.invoice_id,
              athlete_id: inv ? inv.athlete_id : null,
              amount: Number(v.amount),
              method: v.method,
              date: v.date,
              ref: v.ref || null,
              status: 'Menunggu',
              created_by: STATE.profile?.name || STATE.role
            });
            if (error) throw new Error(error.message);
            toast('Pembayaran dicatat');
            renderReceipts();
          }
        });
      }), 'primary'));
    }

    receipts.forEach(r => {
      const td = box.querySelector(`td[data-rid="${r.id}"]`);
      if (!td) return;

      if (isFinance && r.status === 'Menunggu') {
        td.append(btn('Verifikasi', async () => {
          const { error } = await sb.from('receipts').update({
            status: 'Terverifikasi',
            verified_at: new Date().toISOString(),
            verified_by: STATE.profile?.name || STATE.role
          }).eq('id', r.id);
          if (error) return toast(error.message, true);
          toast('Pembayaran terverifikasi');
          renderReceipts();
        }, 'primary', true), ' ');

        td.append(btn('Tolak', () => {
          openFormModal({
            title: 'Tolak Pembayaran',
            fields: [{ name: 'reason', label: 'Alasan', type: 'textarea', required: true, full: true }],
            onSubmit: async v => {
              await sb.from('receipts').update({ status: 'Ditolak', reason: v.reason }).eq('id', r.id);
              renderReceipts();
              toast('Pembayaran ditolak');
            }
          });
        }, 'danger', true), ' ');
      }

      if (STATE.role === 'super' && r.status === 'Terverifikasi') {
        td.append(btn('Void', () => {
          openFormModal({
            title: 'Void Pembayaran',
            fields: [{ name: 'reason', label: 'Alasan koreksi', type: 'textarea', required: true, full: true }],
            onSubmit: async v => {
              await sb.from('receipts').update({ status: 'Void', void_reason: v.reason }).eq('id', r.id);
              renderReceipts();
              toast('Pembayaran di-void');
            }
          });
        }, 'danger', true));
      }
    });
  };

  const renderExpenses = async () => {
    box.innerHTML = `<div class="empty">Memuat pengeluaran...</div>`;
    const { expenses } = await loadAll();

    box.innerHTML = `
      <div class="actions" style="margin-bottom:12px" id="expAct"></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th><th>Keterangan</th><th>Kategori</th><th>Nominal</th>
              <th>Status</th><th>Tanggal Bayar</th><th class="no-print">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${expenses.map(e => `<tr>
              <td>${fmtDate(e.date)}</td>
              <td><b>${esc(e.description)}</b></td>
              <td>${esc(e.category)}</td>
              <td>${fmtMoney(e.amount)}</td>
              <td>${badge(e.status, e.status === 'Dibayar' ? 'green' : e.status === 'Disetujui' ? 'blue' : e.status === 'Ditolak' ? 'red' : 'amber')}</td>
              <td>${fmtDate(e.paid_date)}</td>
              <td class="no-print" data-eid="${e.id}"></td>
            </tr>`).join('') || '<tr><td colspan="7"><div class="empty">Belum ada pengeluaran.</div></td></tr>'}
          </tbody>
        </table>
      </div>`;

    if (isFinance) {
      box.querySelector('#expAct').append(btn('+ Tambah Pengeluaran', () => {
        openFormModal({
          title: 'Tambah Pengeluaran',
          fields: [
            { name: 'description', label: 'Keterangan', required: true, full: true },
            { name: 'category', label: 'Kategori', type: 'select', options: ['Operasional', 'Peralatan', 'Transportasi', 'Konsumsi', 'Lainnya'], required: true },
            { name: 'amount', label: 'Nominal (Rp)', type: 'number', required: true, min: 1 },
            { name: 'date', label: 'Tanggal', type: 'date', required: true, default: todayStr() }
          ],
          onSubmit: async v => {
            const { error } = await sb.from('expenses').insert({
              description: v.description.trim(),
              category: v.category,
              amount: Number(v.amount),
              date: v.date,
              status: 'Menunggu'
            });
            if (error) throw new Error(error.message);
            toast('Pengeluaran ditambahkan');
            renderExpenses();
          }
        });
      }), 'primary'));
    }

    expenses.forEach(e => {
      const td = box.querySelector(`td[data-eid="${e.id}"]`);
      if (!td || !isFinance) return;

      if (e.status === 'Menunggu') {
        td.append(btn('Setujui', async () => {
          await sb.from('expenses').update({ status: 'Disetujui' }).eq('id', e.id);
          renderExpenses();
        }, 'secondary', true), ' ');
      }
      if (e.status === 'Disetujui') {
        td.append(btn('Bayar', async () => {
          await sb.from('expenses').update({ status: 'Dibayar', paid_date: todayStr() }).eq('id', e.id);
          renderExpenses();
          toast('Pengeluaran dibayar & masuk Buku Kas');
        }, 'primary', true), ' ');
      }
      if (e.status === 'Menunggu' || e.status === 'Disetujui') {
        td.append(btn('Tolak', async () => {
          await sb.from('expenses').update({ status: 'Ditolak' }).eq('id', e.id);
          renderExpenses();
        }, 'danger', true));
      }
    });
  };

  const renderHonor = async () => {
    box.innerHTML = `<div class="empty">Memuat honor...</div>`;
    const ym = ymNow();
    const [payeesRes, coachesRes, sessRes, cattRes, hpRes] = await Promise.all([
      sb.from('honor_payees').select('*').eq('status', 'Aktif'),
      sb.from('coaches').select('*'),
      sb.from('sessions').select('id,date,status').eq('status', 'Selesai'),
      sb.from('coach_attendance').select('*').eq('status', 'Hadir'),
      sb.from('honor_payments').select('*').order('year', { ascending: false }).order('month', { ascending: false })
    ]);

    const ymParts = ym.split('-');
    const y = Number(ymParts[0]);
    const m = Number(ymParts[1]);

    const sessionsThisMonth = (sessRes.data || []).filter(s => (s.date || '').slice(0, 7) === ym);
    const sessIds = new Set(sessionsThisMonth.map(s => s.id));
    const cattMonth = (cattRes.data || []).filter(c => sessIds.has(c.session_id));

    const countByCoach = {};
    cattMonth.forEach(c => {
      countByCoach[c.coach_id] = (countByCoach[c.coach_id] || 0) + 1;
    });

    const coachPayees = (coachesRes.data || []).filter(c => c.status === 'Aktif');

    box.innerHTML = `
      <p class="subtext">Honor bulan ${ymLabel(ym)}: jumlah sesi selesai × tarif per sesi pelatih. Klik "Rekap & Bayar" agar otomatis masuk Buku Kas sebagai pengeluaran.</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Pelatih</th><th>Tarif / Sesi</th><th>Sesi Selesai (${ymLabel(ym)})</th><th>Honor Pokok</th><th>Status</th><th class="no-print">Aksi</th></tr>
          </thead>
          <tbody>
            ${coachPayees.map(c => {
              const cnt = countByCoach[c.id] || 0;
              const rate = Number(c.session_rate || 0);
              const base = cnt * rate;
              return `<tr>
                <td><b>${esc(c.name)}</b><div class="subtext" style="margin:0">${esc(c.id)}</div></td>
                <td>${fmtMoney(rate)}</td>
                <td>${cnt} sesi</td>
                <td><b>${fmtMoney(base)}</b></td>
                <td>${badge('Belum direkap', 'amber')}</td>
                <td class="no-print" data-hc="${c.id}"></td>
              </tr>`;
            }).join('') || '<tr><td colspan="6"><div class="empty">Belum ada pelatih aktif.</div></td></tr>'}
          </tbody>
        </table>
      </div>
      <h3 style="margin-top:20px">Riwayat Honor Dibayar</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Periode</th><th>Penerima</th><th>Sesi</th><th>Total</th><th>Status</th><th>Dibayar</th></tr>
          </thead>
          <tbody>
            ${(hpRes.data || []).map(h => {
              const p = (payeesRes.data || []).find(x => x.id === h.payee_id);
              const periodStr = `${h.year}-${String(h.month).padStart(2, '0')}`;
              return `<tr>
                <td>${ymLabel(periodStr)}</td>
                <td>${esc((p && p.name) || '-')}</td>
                <td>${h.sessions_count}</td>
                <td><b>${fmtMoney(h.total)}</b></td>
                <td>${badge(h.status, h.status === 'dibayar' ? 'green' : h.status === 'disetujui' ? 'blue' : 'amber')}</td>
                <td>${fmtDate(h.paid_at)}</td>
              </tr>`;
            }).join('') || '<tr><td colspan="6"><div class="empty">Belum ada riwayat honor.</div></td></tr>'}
          </tbody>
        </table>
      </div>`;

    if (!isFinance) return;

    coachPayees.forEach(c => {
      const td = box.querySelector(`td[data-hc="${c.id}"]`);
      if (!td) return;
      const cnt = countByCoach[c.id] || 0;
      const rate = Number(c.session_rate || 0);
      const base = cnt * rate;

      td.append(btn('Rekap & Bayar', () => {
        openFormModal({
          title: `Honor ${c.name} - ${ymLabel(ym)}`,
          fields: [
            { name: 'sessions_count', label: 'Jumlah Sesi', type: 'number', default: cnt, required: true },
            { name: 'base', label: 'Honor Pokok (Rp)', type: 'number', default: base, required: true },
            { name: 'bonus', label: 'Bonus / Tambahan (Rp)', type: 'number', default: 0 },
            { name: 'deduction', label: 'Potongan (Rp)', type: 'number', default: 0 },
            { name: 'note', label: 'Catatan', full: true }
          ],
          submitLabel: 'Simpan & Tandai Dibayar',
          onSubmit: async v => {
            const { data: existingPayee } = await sb.from('honor_payees').select('*').eq('coach_id', c.id).maybeSingle();
            let payeeId = existingPayee ? existingPayee.id : null;

            if (!payeeId) {
              const { data: newP, error: eP } = await sb.from('honor_payees').insert({
                kind: 'pelatih',
                coach_id: c.id,
                name: c.name,
                pay_type: 'per_sesi',
                rate: rate,
                status: 'Aktif'
              }).select().maybeSingle();
              if (eP) throw new Error(eP.message);
              payeeId = newP.id;
            }

            const total = Number(v.base) + Number(v.bonus) - Number(v.deduction);
            const { data: hp, error: eH } = await sb.from('honor_payments').upsert({
              payee_id: payeeId,
              month: m,
              year: y,
              sessions_count: Number(v.sessions_count),
              base: Number(v.base),
              bonus: Number(v.bonus),
              deduction: Number(v.deduction),
              total: total,
              status: 'dibayar',
              paid_at: todayStr(),
              note: v.note || null
            }, { onConflict: 'payee_id,month,year' }).select().maybeSingle();
            if (eH) throw new Error(eH.message);

            await sb.from('expenses').insert({
              description: `Honor pelatih ${c.name} ${ymLabel(ym)}`,
              category: 'Honor pelatih',
              amount: total,
              date: todayStr(),
              paid_date: todayStr(),
              status: 'Dibayar',
              honor_payment_id: hp.id
            });

            toast('Honor dibayar & tercatat di Buku Kas');
            renderHonor();
          }
        });
      }, 'primary', true));
    });
  };

  const renderArrears = async () => {
    box.innerHTML = `<div class="empty">Memuat tunggakan...</div>`;
    const { athletes, invoices, receipts } = await loadAll();
    const athMap = {};
    athletes.forEach(a => { athMap[a.id] = a; });

    const unpaid = invoices.filter(i => !i.void && paidOf(i.id, receipts) < i.amount);

    box.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Atlet</th><th>Jenis</th><th>Tanggal</th><th>Tagihan</th>
              <th>Terbayar</th><th>Sisa</th><th class="no-print">WA</th>
            </tr>
          </thead>
          <tbody>
            ${unpaid.map(i => {
              const ath = athMap[i.athlete_id];
              const paid = paidOf(i.id, receipts);
              const sisa = i.amount - paid;
              return `<tr>
                <td><b>${esc((ath && ath.name) || i.athlete_id)}</b></td>
                <td>${esc(i.type)}</td>
                <td>${fmtDate(i.date)}</td>
                <td>${fmtMoney(i.amount)}</td>
                <td>${fmtMoney(paid)}</td>
                <td><b style="color:var(--red)">${fmtMoney(sisa)}</b></td>
                <td class="no-print" data-wid="${i.id}"></td>
              </tr>`;
            }).join('') || '<tr><td colspan="7"><div class="empty">Tidak ada tunggakan. 🎉</div></td></tr>'}
          </tbody>
        </table>
      </div>`;

    unpaid.forEach(i => {
      const td = box.querySelector(`td[data-wid="${i.id}"]`);
      const ath = athMap[i.athlete_id];
      if (!td || !ath) return;

      td.append(btn('WA', () => {
        const sisa = i.amount - paidOf(i.id, receipts);
        const msg = waTemplate('invoice', {
          nama_ortu: ath.parent_name || 'Ayah/Bunda',
          nama_atlet: ath.name,
          jenis_tagihan: i.type,
          tagihan: fmtMoney(sisa)
        });
        openWa(ath.parent_phone, msg);
      }, 'secondary', true));
    });
  };

  const renderActive = () => {
    if (active === 'packages') renderPackages();
    else if (active === 'receipts') renderReceipts();
    else if (active === 'expenses') renderExpenses();
    else if (active === 'honor') renderHonor();
    else renderArrears();
  };

  drawSubs();
  renderActive();
  return [head, subBar, box];
};
