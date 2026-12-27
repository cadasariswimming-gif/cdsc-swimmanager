window.FINANCE_TABS = window.FINANCE_TABS || {};

window.FINANCE_TABS.honor = {
  label: 'Honor Pelatih',
  render: async (box, ctx) => {
    const isFinance = ctx.isFinance;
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
            ctx.refresh();
          }
        });
      }, 'primary', true));
    });
  }
};
