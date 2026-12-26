window.STATE = {
  user: null,
  role: null,
  profile: null,
  settings: null,
  kuGroups: [],
  activePage: 'dashboard'
};

window.loadSettings = async () => {
  const { data, error } = await sb.from('settings').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error('Gagal memuat settings: ' + error.message);
  STATE.settings = data || {};
  return STATE.settings;
};

window.loadKuGroups = async () => {
  const { data, error } = await sb.from('ku_groups').select('*').order('sort_order');
  if (error) throw new Error('Gagal memuat KU: ' + error.message);
  STATE.kuGroups = data || [];
  return STATE.kuGroups;
};

window.calcKu = (birthDate) => {
  if (!birthDate) return '-';
  const ref = STATE.settings?.ku_reference_year || new Date().getFullYear();
  const age = ref - new Date(birthDate).getFullYear();
  const groups = STATE.kuGroups || [];
  for (const g of groups) {
    if (g.active && age >= g.min_age && (g.max_age == null || age <= g.max_age)) {
      return g.name;
    }
  }
  return '-';
};
