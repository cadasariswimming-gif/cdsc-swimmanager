window.FINANCE_TABS = window.FINANCE_TABS || {};

window.FINANCE_TABS.packages = {
  label: 'Paket & Tagihan',
  render: async (box, ctx) => {
    const isFinance = ctx.isFinance;
    box.innerHTML = `<div class="empty">Memuat paket & tagihan...</div>`;

    const data = await ctx.loadAll();
    const { athletes, packages, invoices, receipts, tariffs, attendance } = data;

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
      const paid = inv ? ctx.paidOf(inv.id, receipts) : 0;
      const invAmt = inv ? Number(inv.amount || 0) : Number(p.snapshot_price || 0);
      const totalSesi = Number(p.snapshot_sessions || 0) + Number(p.carry_in || 0);
      const sisa = Math.max(0, totalSesi - Number(p.used || 0));

      let ket = 'Belum';
      if (inv) {
        if (paid >= invAmt) ket = 'Lunas';
        else if (paid > 0) ket = 'Sebagian';
        else ket = 'Belum';
      }

      return { kind: 'pkg', pkg: p, ath, inv, paid, invAmt, sisa, totalSesi, ket };
    });

    const pkgAthIds = new Set(rows.map(r => r.pkg.athlete_id));
    Object.keys(attByAth).forEach(athId => {
      if (pkgAthIds.has(athId)) return;
      const ath = athMap[athId];
      if (!ath) return;
      rows.push({
        kind: 'extra', pkg: null, ath, inv: null, paid: 0, invAmt: 0,
        sisa: 0, totalSesi: 0, attCount: attByAth[athId], ket: 'Belum'
      });
    });

    const periods = Array.from(new Set(packages.map(p => p.period).filter(Boolean))).sort().reverse();

    box.innerHTML = `
      <div class="filter-bar no-print">
        <div class="filter-item"><label>Periode</label>
          <select id="pkgPeriod">
            <option value="">Semua Periode</option>
            ${periods.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('')}
          </select>
        </div>
        <div class="filter-item"><label>Status Bayar</label>
          <select id="pkgStatus">
            <option value="">Semua</option>
            <option value="Lunas">Lunas</option>
            <option value="Belum">Belum</option>
            <option value="Sebagian">Sebagian</option>
          </select>
        </div>
        <div class="filter-item"><label>Cari</label>
          <input id="pkgQ" placeholder="Nama / ID / paket...">
        </div>
        <div class="filter-item"><label>&nbsp;</label>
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

    const drawRows = () => {
      const period = box.querySelector('#pkgPeriod').value;
      const status = box.querySelector('#pkgStatus').value;
      const q = box.querySelector('#pkgQ').value.trim().toLowerCase();

      let list = rows.slice();
      if (period) list = list.filter(r => (r.pkg ? r.pkg.period : '') === period);
      if (status) list = list.filter(r => r.ket === status);
      if (q) {
        list = list.filter(r => [
          r.ath?.id || '', r.ath?.name || '', r.pkg?.snapshot_name || '', r.pkg?.code || ''
        ].join(' ').toLowerCase().includes(q));
      }
      list.sort((a, b) => (a.ath?.name || '').localeCompare(b.ath?.name || ''));

      tbody.replaceChildren();
      if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="10"><div class="empty">Belum ada data paket/tagihan.</div></td></tr>';
        return;
      }

      list.forEach(r => {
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
            ctx.refresh();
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
                ctx.refresh();
              }
            });
          }, 'secondary', true), ' ');
        }

        if (pkg) {
          if (pkg.status === 'Menunggu') {
            tdAct.append(btn('Setujui', async () => {
              const { error } = await sb.from('packages').update({ status: 'Disetujui' }).eq('id', pkg.id);
              if (error) return toast(error.message, true);
              ctx.refresh();
            }, 'secondary', true), ' ');
          }
          if (pkg.status === 'Disetujui' || pkg.status === 'Menunggu') {
            tdAct.append(btn('Aktifkan', async () => {
              const { error } = await sb.from('packages').update({ status: 'Aktif', activated_at: todayStr() }).eq('id', pkg.id);
              if (error) return toast(error.message, true);
              await sb.from('athletes').update({ status: 'Aktif' }).eq('id', pkg.athlete_id);
              toast('Paket aktif');
              ctx.refresh();
            }, 'secondary', true), ' ');
          }
          if (pkg.status === 'Menunggu') {
            tdAct.append(btn('Tolak', async () => {
              const { error } = await sb.from('packages').update({ status: 'Ditolak' }).eq('id', pkg.id);
              if (error) return toast(error.message, true);
              ctx.refresh();
            }, 'danger', true));
          }
        }
      });
    };

    box.querySelector('#pkgPeriod').onchange = drawRows;
    box.querySelector('#pkgStatus').onchange = drawRows;
    box.querySelector('#pkgQ').oninput = drawRows;
    box.querySelector('#pkgReset').onclick = () => {
      box.querySelector('#pkgPeriod').value = '';
      box.querySelector('#pkgStatus').value = '';
      box.querySelector('#pkgQ').value = '';
      drawRows();
    };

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
            ctx.refresh();
          }
        });
      }), 'primary'));
    }

    drawRows();
  }
};
