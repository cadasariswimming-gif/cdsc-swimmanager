window.FINANCE_TABS = window.FINANCE_TABS || {};
window.PAGES = window.PAGES || {};

window.PAGES.finance = () => {
  const isFinance = ['super', 'finance'].includes(STATE.role);
  const head = el('div', `<div><h1>Pembayaran</h1><p>Paket latihan, tagihan, verifikasi pembayaran, pengeluaran, honor pelatih, dan tunggakan.</p></div>`, 'page-head');
  const subBar = el('div', '', 'toolbar');
  subBar.style.marginBottom = '14px';
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');

  const order = ['packages', 'receipts', 'expenses', 'honor', 'arrears'];
  const fallbackLabels = {
    packages: 'Paket & Tagihan',
    receipts: 'Pembayaran',
    expenses: 'Pengeluaran',
    honor: 'Honor Pelatih',
    arrears: 'Tunggakan'
  };
  let active = 'packages';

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

  const paidOf = (invId, receipts) => receipts
    .filter(r => r.invoice_id === invId && r.status === 'Terverifikasi')
    .reduce((s, r) => s + Number(r.amount || 0), 0);

  const pendingOf = (invId, receipts) => receipts
    .filter(r => r.invoice_id === invId && r.status === 'Menunggu')
    .reduce((s, r) => s + Number(r.amount || 0), 0);

  const ctx = {
    isFinance,
    box,
    loadAll,
    paidOf,
    pendingOf,
    refresh: () => renderActive()
  };

  const drawSubs = () => {
    subBar.replaceChildren();
    order.forEach(k => {
      const mod = window.FINANCE_TABS[k];
      const label = (mod && mod.label) || fallbackLabels[k] || k;
      subBar.append(btn(label, () => {
        active = k;
        drawSubs();
        renderActive();
      }, active === k ? '' : 'secondary', true));
    });
  };

  const renderActive = () => {
    const mod = window.FINANCE_TABS[active];
    if (!mod) {
      box.innerHTML = `<div class="empty">Modul tab "${esc(fallbackLabels[active] || active)}" belum tersedia.</div>`;
      return;
    }
    Promise.resolve()
      .then(() => mod.render(box, ctx))
      .catch(e => {
        console.error(e);
        box.innerHTML = `<div class="empty">Gagal memuat tab: ${esc(e.message)}</div>`;
      });
  };

  drawSubs();
  renderActive();
  return [head, subBar, box];
};
