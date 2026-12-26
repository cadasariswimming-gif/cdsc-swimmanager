window.PAGES = window.PAGES || {};
window.PAGES.development = () => {
  const isCoachOrSuper = ['super', 'coach', 'field'].includes(STATE.role);
  const head = el('div', `<div><h1>Perkembangan</h1><p>Kurikulum latihan, penilaian atlet oleh pelatih, dan kenaikan level.</p></div>`, 'page-head');
  const box = el('div', `<div class="empty">Memuat...</div>`, 'box');
  const subBar = el('div', '', 'toolbar');
  subBar.style.marginBottom = '14px';
  const subs = [['assess', 'Penilaian Atlet'], ['curriculum', 'Kurikulum'], ['history', 'Riwayat & Promosi']];
  let active = 'assess';

  const drawSubs = () => {
    subBar.replaceChildren();
    subs.forEach(([k, l]) => subBar.append(btn(l, () => { active = k; drawSubs(); renderActive(); }, active === k ? '' : 'secondary', true)));
  };

  const renderCurriculum = async () => {
    const [catRes, itemRes] = await Promise.all([
      sb.from('curriculum_categories').select('*').order('sort_order'),
      sb.from('curriculum_items').select('*').order('sort_order')
    ]);
    const cats = catRes.data || [];
    const items = itemRes.data || [];

    box.innerHTML = `
      <div class="actions" style="margin-bottom:12px" id="currAct"></div>
      ${cats.map(c => {
        const subItems = items.filter(i => i.category_id === c.id);
        return `<div style="margin-bottom:16px;padding:12px;border:1px solid var(--line);border-radius:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
            <div><b>${esc(c.title)}</b><div class="subtext" style="margin:0">${esc(c.description || '')}</div></div>
            <div class="no-print" data-cat="${c.id}"></div>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Subjudul / Target</th><th>Level</th><th>Target Reps</th><th>Deskripsi</th><th class="no-print">Aksi</th></tr></thead>
            <tbody>
              ${subItems.map(it => `<tr>
                <td><b>${esc(it.name)}</b></td><td>${esc(it.level || '-')}</td>
                <td>${it.target_reps || 3}</td><td>${esc(it.description || '-')}</td>
                <td class="no-print" data-item="${it.id}"></td>
              </tr>`).join('') || '<tr><td colspan="5"><div class="empty" style="padding:10px">Belum ada subjudul.</div></td></tr>'}
            </tbody>
          </table></div>
        </div>`;
      }).join('') || '<div class="empty">Belum ada kategori kurikulum.</div>'}`;

    if (isCoachOrSuper) {
      box.querySelector('#currAct').append(btn('+ Tambah Judul / Kategori', () => openFormModal({
        title: 'Tambah Kategori Kurikulum',
        fields: [
          { name: 'title', label: 'Judul', required: true },
          { name: 'description', label: 'Deskripsi', type: 'textarea', full: true },
          { name: 'sort_order', label: 'Urutan', type: 'number', default: cats.length + 1 }
        ],
        onSubmit: async v => {
          const { error } = await sb.from('curriculum_categories').insert({
            title: v.title.trim(), description: v.description || null,
            sort_order: Number(v.sort_order) || 0
          });
          if (error) throw new Error(error.message);
          renderCurriculum(); toast('Kategori ditambahkan');
        }
      }), 'primary'));
    }

    cats.forEach(c => {
      const actCell = box.querySelector(`[data-cat="${c.id}"]`);
      if (actCell && isCoachOrSuper) {
        actCell.append(
          btn('+ Subjudul', () => openFormModal({
            title: 'Tambah Subjudul — ' + c.title,
            fields: [
              { name: 'name', label: 'Nama Target / Subjudul', required: true },
              { name: 'level', label: 'Level', type: 'select', options: ['', 'DSR', 'P1', 'P2', 'P3', 'LJT', 'PRS'] },
              { name: 'target_reps', label: 'Target Repetisi', type: 'number', default: 3 },
              { name: 'description', label: 'Deskripsi', type: 'textarea', full: true }
            ],
            onSubmit: async v => {
              const { error } = await sb.from('curriculum_items').insert({
                category_id: c.id, name: v.name.trim(), level: v.level || null,
                target_reps: Number(v.target_reps) || 3, description: v.description || null
              });
              if (error) throw new Error(error.message);
              renderCurriculum(); toast('Subjudul ditambahkan');
            }
          }), 'secondary', true), ' ',
          btn('Hapus Judul', async () => {
            if (!await confirmDialog(`Hapus kategori "${c.title}" beserta subjudulnya?`)) return;
            await sb.from('curriculum_categories').delete().eq('id', c.id);
            renderCurriculum();
          }, 'danger', true)
        );
      }
      items.filter(i => i.category_id === c.id).forEach(it => {
        const td = box.querySelector(`[data-item="${it.id}"]`);
        if (!td || !isCoachOrSuper) return;
        td.append(btn('Edit', () => openFormModal({
          title: 'Edit Subjudul',
          fields: [
            { name: 'name', label: 'Nama Target', required: true },
            { name: 'level', label: 'Level', type: 'select', options: ['', 'DSR', 'P1', 'P2', 'P3', 'LJT', 'PRS'] },
            { name: 'target_reps', label: 'Target Repetisi', type: 'number', default: 3 },
            { name: 'description', label: 'Deskripsi', type: 'textarea', full: true }
          ],
          values: it,
          onSubmit: async v => {
            await sb.from('curriculum_items').update({
              name: v.name.trim(), level: v.level || null,
              target_reps: Number(v.target_reps) || 3, description: v.description || null
            }).eq('id', it.id);
            renderCurriculum(); toast('Subjudul diperbarui');
          }
        }), 'secondary', true), ' ', btn('Hapus', async () => {
          await sb.from('curriculum_items').delete().eq('id', it.id);
          renderCurriculum();
        }, 'danger', true));
      });
    });
  };

  let selectedAthlete = '';
  const renderAssess = async () => {
    const [athRes, itemRes, sessRes, assRes] = await Promise.all([
      sb.from('athletes').select('id,name,ku,level,class_name').in('status', ['Aktif']).order('name'),
      sb.from('curriculum_items').select('*').order('sort_order'),
      sb.from('sessions').select('id,date,status').order('date', { ascending: false }).limit(30),
      sb.from('assessments').select('*').order('date', { ascending: false }).limit(100)
    ]);
    const athletes = athRes.data || [];
    const items = itemRes.data || [];
    if (STATE.role === 'athlete' && STATE.profile?.id) selectedAthlete = STATE.profile.id;
    if (!selectedAthlete && athletes.length) selectedAthlete = athletes[0].id;
    const ath = athletes.find(a => a.id === selectedAthlete);

    box.innerHTML = `
      <div class="toolbar">
        <label>Pilih Atlet:</label>
        <select id="devAth" ${STATE.role === 'athlete' ? 'disabled' : ''}>
          ${athletes.map(a => `<option value="${a.id}" ${a.id === selectedAthlete ? 'selected' : ''}>${esc(a.name)} (${esc(a.id)}) · ${esc(a.ku || '-')}</option>`).join('') || '<option value="">Belum ada atlet</option>'}
        </select>
      </div>
      ${!ath ? '<div class="empty">Pilih atlet terlebih dahulu.</div>' : `
        <p class="subtext">Atlet: <b>${esc(ath.name)}</b> · KU ${esc(ath.ku || '-')} · Level ${esc(ath.level)}</p>
        <div class="table-wrap"><table><thead><tr><th>Target / Subjudul</th><th>Level</th><th>Status Terakhir</th><th>Reps</th><th class="no-print">Aksi</th></tr></thead>
          <tbody>
            ${items.filter(it => !it.level || it.level === ath.level).map(it => {
              const last = (assRes.data || []).find(a => a.athlete_id === ath.id && a.item_id === it.id);
              return `<tr>
                <td><b>${esc(it.name)}</b></td>
                <td>${esc(it.level || 'Semua')}</td>
                <td>${last ? badge(last.status, last.status === 'Tercapai' ? 'green' : last.status === 'Perlu latihan' ? 'red' : 'blue') : badge('Belum dinilai', 'amber')}</td>
                <td>${last?.reps ?? '-'}</td>
                <td class="no-print" data-item="${it.id}"></td>
              </tr>`;
            }).join('') || '<tr><td colspan="5"><div class="empty">Belum ada item kurikulum untuk level ini.</div></td></tr>'}
          </tbody>
        </table></div>`}`;

    const selAth = box.querySelector('#devAth');
    if (selAth) selAth.onchange = e => { selectedAthlete = e.target.value; renderAssess(); };
    if (!ath) return;

    items.filter(it => !it.level || it.level === ath.level).forEach(it => {
      const td = box.querySelector(`td[data-item="${it.id}"]`);
      if (!td) return;
      const last = (assRes.data || []).find(a => a.athlete_id === ath.id && a.item_id === it.id);
      td.append(btn(last && ['super','coach','field'].includes(STATE.role) ? 'Update Nilai' : 'Nilai', () => {
        if (!isCoachOrSuper) return toast('Hanya pelatih/admin yang dapat menilai', true);
        openFormModal({
          title: 'Penilaian: ' + it.name,
          fields: [
            { name: 'status', label: 'Hasil', type: 'select', options: ['Perlu latihan', 'Berkembang', 'Tercapai'], required: true },
            { name: 'reps', label: 'Repetisi Benar', type: 'number', required: true, min: 0, default: last?.reps || 0 },
            { name: 'session_id', label: 'Sesi (opsional)', type: 'select', options: [['', '— Tanpa sesi —'], ...(sessRes.data || []).map(s => [s.id, `${fmtDate(s.date)} (${s.status})`])] },
            { name: 'note', label: 'Catatan Pelatih', type: 'textarea', full: true }
          ],
          values: last ? { status: last.status, reps: last.reps, session_id: last.session_id || '', note: last.note || '' } : { status: 'Berkembang', reps: 0 },
          onSubmit: async v => {
            const coachId = STATE.role === 'coach' ? (STATE.profile?.id || null) : null;
            const { error } = await sb.from('assessments').insert({
              athlete_id: ath.id, item_id: it.id, item_name: it.name,
              status: v.status, reps: Number(v.reps),
              session_id: v.session_id || null,
              coach_id: coachId, note: v.note || null, date: todayStr()
            });
            if (error) throw new Error(error.message);
            toast('Penilaian disimpan'); renderAssess();
          }
        });
      }, 'primary', true));
    });
  };

  const renderHistory = async () => {
    const [assRes, promoRes, athRes] = await Promise.all([
      sb.from('assessments').select('*').order('date', { ascending: false }).limit(150),
      sb.from('promotions').select('*').order('date', { ascending: false }).limit(100),
      sb.from('athletes').select('id,name,level,class_name').order('name')
    ]);
    const athMap = {}; (athRes.data || []).forEach(a => athMap[a.id] = a);

    box.innerHTML = `
      <h3>Riwayat Penilaian</h3>
      <div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Atlet</th><th>Target</th><th>Status</th><th>Reps</th><th>Catatan</th></tr></thead>
        <tbody>
          ${(assRes.data || []).map(a => `<tr>
            <td>${fmtDate(a.date)}</td>
            <td><b>${esc(athMap[a.athlete_id]?.name || a.athlete_id)}</b></td>
            <td>${esc(a.item_name || '-')}</td>
            <td>${badge(a.status, a.status === 'Tercapai' ? 'green' : a.status === 'Perlu latihan' ? 'red' : 'blue')}</td>
            <td>${a.reps}</td><td>${esc(a.note || '-')}</td>
          </tr>`).join('') || '<tr><td colspan="6"><div class="empty">Belum ada penilaian.</div></td></tr>'}
        </tbody>
      </table></div>
      <h3 style="margin-top:20px">Riwayat Kenaikan Level</h3>
      <div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Atlet</th><th>Dari</th><th>Ke</th><th>Alasan</th></tr></thead>
        <tbody>
          ${(promoRes.data || []).map(p => `<tr>
            <td>${fmtDate(p.date)}</td>
            <td><b>${esc(athMap[p.athlete_id]?.name || p.athlete_id)}</b></td>
            <td>${esc(p.from_level || '-')}</td><td>${esc(p.to_level || '-')}</td>
            <td>${esc(p.reason || '-')}</td>
          </tr>`).join('') || '<tr><td colspan="5"><div class="empty">Belum ada kenaikan level.</div></td></tr>'}
        </tbody>
      </table></div>`;

    if (['super', 'coach'].includes(STATE.role)) {
      box.append(btn('+ Naikkan Level Atlet', () => {
        const levels = ['DSR', 'P1', 'P2', 'P3', 'LJT', 'PRS'];
        openFormModal({
          title: 'Kenaikan Level / Kelas',
          fields: [
            { name: 'athlete_id', label: 'Atlet', type: 'select', options: (athRes.data || []).map(a => [a.id, `${a.name} (${a.level})`]), required: true },
            { name: 'to_level', label: 'Level Baru', type: 'select', options: levels, required: true },
            { name: 'reason', label: 'Alasan / Evaluasi', type: 'textarea', full: true }
          ],
          onSubmit: async v => {
            const a = athMap[v.athlete_id];
            const levelMap = { DSR: 'Dasar', P1: 'Pemula Awal', P2: 'Pemula Berkembang', P3: 'Pemula Berkembang', LJT: 'Lanjutan', PRS: 'Prestasi' };
            await sb.from('promotions').insert({
              athlete_id: v.athlete_id, from_level: a?.level || null,
              to_level: v.to_level, reason: v.reason || null, date: todayStr()
            });
            await sb.from('athletes').update({
              level: v.to_level, class_name: levelMap[v.to_level] || 'Dasar'
            }).eq('id', v.athlete_id);
            toast('Level atlet diperbarui'); renderHistory();
          }
        });
      }, 'primary'));
    }
  };

  const renderActive = () => {
    if (active === 'assess') renderAssess();
    else if (active === 'curriculum') renderCurriculum();
    else renderHistory();
  };

  drawSubs();
  renderActive();
  return [head, subBar, box];
};
