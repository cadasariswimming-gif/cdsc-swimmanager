window.PAGES = window.PAGES || {};
window.PAGES.dashboard = () => {
  const isSuper = STATE.role === 'super';
  const p = STATE.profile || {};
  const head = el('div', `<div><h1>Dashboard</h1><p>Ringkasan statistik klub.</p></div>`, 'page-head');

  if (!isSuper) {
    const box = el('div', `<div class="box"><h2>Selamat datang, ${esc(p.name || 'Pengguna')}</h2>
      <p class="subtext">Gunakan menu di sebelah kiri untuk mulai bekerja.</p></div>`, 'box');
    return [head, box];
  }

  const box = el('div', `<div class="empty">Memuat statistik...</div>`, 'box');

  (async () => {
    try {
      const [athRes, coachRes, invRes, recRes] = await Promise.all([
        sb.from('athletes').select('id,name,status,level,class_name,approved,parent_name,created_at'),
        sb.from('coaches').select('id,status'),
        sb.from('invoices').select('id,athlete_id,type,amount,void,date'),
        sb.from('receipts').select('invoice_id,amount,status')
      ]);
      if (athRes.error) throw new Error(athRes.error.message);
      if (invRes.error) throw new Error(invRes.error.message);
      if (recRes.error) throw new Error(recRes.error.message);

      const athletes = athRes.data || [];
      const coaches = coachRes.data || [];
      const invoices = invRes.data || [];
      const receipts = recRes.data || [];

      const activeAthletes = athletes.filter(a => a.status === 'Aktif');
      const activeCoaches = coaches.filter(c => c.status === 'Aktif');
      const pendingRegs = athletes.filter(a => !a.approved || a.status === 'Menunggu aktivasi').length;

      const paidByInv = {};
      receipts.forEach(r => {
        if (r.status === 'Terverifikasi') {
          paidByInv[r.invoice_id] = (paidByInv[r.invoice_id] || 0) + Number(r.amount || 0);
        }
      });

      const validInv = invoices.filter(i => !i.void);
      let lunasCount = 0, belumCount = 0, totalTagihan = 0, totalTerbayar = 0;
      validInv.forEach(i => {
        const amt = Number(i.amount || 0);
        const paid = paidByInv[i.id] || 0;
        totalTagihan += amt;
        totalTerbayar += paid;
        if (paid >= amt) lunasCount++; else belumCount++;
      });
      const tunggakan = Math.max(0, totalTagihan - totalTerbayar);

      const byClass = {};
      activeAthletes.forEach(a => {
        const key = a.class_name || a.level || 'Lainnya';
        byClass[key] = (byClass[key] || 0) + 1;
      });
      const classEntries = Object.entries(byClass).sort((a,b) => b[1] - a[1]);
      const maxClass = classEntries.reduce((m, [,v]) => Math.max(m, v), 0);

      box.innerHTML = `
        <div class="cards cards-dash">
          <div class="card"><div class="label">Total Atlet Aktif</div><strong>${activeAthletes.length}</strong><div class="detail">Semua level</div></div>
          <div class="card"><div class="label">Total Pelatih Aktif</div><strong>${activeCoaches.length}</strong><div class="detail">Aktif</div></div>
          <div class="card"><div class="label">Tagihan Lunas</div><strong>${lunasCount}</strong><div class="detail">${fmtMoney(totalTerbayar)} terbayar</div></div>
          <div class="card"><div class="label">Belum Bayar</div><strong style="color:var(--red)">${belumCount}</strong><div class="detail">Tunggakan ${fmtMoney(tunggakan)}</div></div>
        </div>

        <div class="cards cards-dash" style="margin-top:12px">
          <div class="card"><div class="label">Pendaftar Menunggu</div><strong>${pendingRegs}</strong><div class="detail">Perlu persetujuan</div></div>
          <div class="card"><div class="label">Total Tagihan</div><strong>${fmtMoney(totalTagihan)}</strong><div class="detail">${validInv.length} invoice</div></div>
        </div>

        <h3 style="margin-top:22px">Jumlah Atlet per Kelas / Level</h3>
        <div class="bar-chart">
          ${classEntries.length ? classEntries.map(([label, val]) => {
            const pct = maxClass ? Math.round(val / maxClass * 100) : 0;
            return `<div class="bar-row">
              <div class="bar-label">${esc(label)}</div>
              <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
              <div class="bar-val">${val}</div>
            </div>`;
          }).join('') : '<div class="empty">Belum ada atlet aktif.</div>'}
        </div>`;
    } catch (e) {
      box.innerHTML = `<div class="empty">Gagal memuat statistik: ${esc(e.message)}</div>`;
    }
  })();

  return [head, box];
};
