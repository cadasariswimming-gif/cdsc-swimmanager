window.CDSC = {
  SUPABASE_URL: 'https://rcdqitgsmjyobtuywbjy.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_S0R3MCiGLnodlCStBY9hbg_GDoy13U1',
  EMAIL_DOMAIN: '@cdsc.local',
  APP_NAME: 'CDSC SwimmingManager',
  VERSION: 'V2.2'
};

window.STATE = {
  user: null,
  role: null,
  profile: null,
  settings: null,
  kuGroups: [],
  tariffs: [],
  permissions: {},
  activePage: 'dashboard',
  showRegister: false
};

window.DEFAULT_PERMISSIONS = {
  super: ['dashboard','registration','database','attendance','development','finance','cashbook','report','settings'],
  field: ['registration','database','attendance','report','settings'],
  finance: ['finance','cashbook','report','settings'],
  coach: ['attendance','development','report'],
  athlete: ['attendance','development','report']
};

window.sb = supabase.createClient(CDSC.SUPABASE_URL, CDSC.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});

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

window.loadTariffs = async () => {
  const { data, error } = await sb.from('tariffs').select('*').eq('active', true).order('code');
  if (error) throw new Error('Gagal memuat tarif: ' + error.message);
  STATE.tariffs = data || [];
  return STATE.tariffs;
};

window.loadPermissions = async () => {
  try {
    const { data, error } = await sb.from('role_permissions').select('*');
    if (error) throw error;
    const map = {};
    (data || []).forEach(r => map[r.role] = Array.isArray(r.menus) ? r.menus : []);
    ['super','field','finance','coach','athlete'].forEach(r => {
      if (!map[r]) map[r] = [...(DEFAULT_PERMISSIONS[r] || [])];
    });
    map.super = [...DEFAULT_PERMISSIONS.super];
    STATE.permissions = map;
  } catch (e) {
    console.warn('Permissions fallback:', e.message);
    STATE.permissions = JSON.parse(JSON.stringify(DEFAULT_PERMISSIONS));
  }
  return STATE.permissions;
};

window.hasMenu = (key, role = STATE.role) => {
  const allowed = STATE.permissions?.[role] || DEFAULT_PERMISSIONS[role] || [];
  return allowed.includes(key);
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

window.callAdminUsers = async (body) => {
  const { data, error } = await sb.functions.invoke('admin-users', { body });
  if (error) {
    let msg = error.message;
    try {
      const ctx = await error.context?.json?.();
      if (ctx?.error) msg = ctx.error;
    } catch (_) {}
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
};
