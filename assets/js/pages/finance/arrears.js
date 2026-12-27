window.FINANCE_TABS = window.FINANCE_TABS || {};

window.FINANCE_TABS.arrears = {
  label: 'Tunggakan',
  render: async (box, ctx) => {
    box.innerHTML = `<div class="empty">Memuat tunggakan...</div>`;

    const { athletes, invoices, receipts } = await ctx.loadAll();
    const athMap = {};
    athletes.forEach(a => { athMap[a.id] = a; });

    const unpaid = invoices.filter(i => !i.void && ctx.paidOf(i.id, receipts) < i.amount);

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
              const paid = ctx.paidOf(i.id, receipts);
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
        const sisa = i.amount - ctx.paidOf(i.id, receipts);
        const msg = waTemplate('invoice', {
          nama_ortu: ath.parent_name || 'Ayah/Bunda',
          nama_atlet: ath.name,
          jenis_tagihan: i.type,
          tagihan: fmtMoney(sisa)
        });
        openWa(ath.parent_phone, msg);
      }, 'secondary', true));
    });
  }
};
