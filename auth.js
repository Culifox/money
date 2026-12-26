/* Money Flow — авторизация и облачное сохранение через Supabase (проект noda).
   Каждый пользователь видит и изменяет только свою строку в public.money_flow_state (RLS). */

const SUPABASE_URL = 'https://oqgqkijeisgpekkbdlef.supabase.co';
const SUPABASE_KEY = 'sb_publishable_6OKNGHf8FzBluOGAVVuvpA_W94oKL1V';

let sbClient = null;
let authUser = null;
let authReady = false;
let cloudTimer = null;
let cloudBusy = false;
let cloudStatus = 'не в сети';
let cloudLastAt = null;
const LOCAL_TS_KEY = 'money-app-local-ts-v1';

function getClient() {
  if (sbClient) return sbClient;
  if (window.supabase && typeof window.supabase.createClient === 'function') {
    sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }
  return sbClient;
}

const cloudOn = () => !!authUser;

function cloudStatusText() {
  if (!authUser) return 'войди в аккаунт, чтобы сохранять в облаке';
  if (cloudStatus === 'saving') return 'сохраняю в облако…';
  if (cloudStatus === 'error') return 'ошибка синхронизации, попробую снова позже';
  if (cloudLastAt) {
    const d = new Date(cloudLastAt);
    const t = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
    return 'сохранено в облаке · в ' + t;
  }
  return 'аккаунт подключён';
}

function updateCloudUI() {
  const el = document.getElementById('cloudStatus');
  if (el) el.textContent = cloudStatusText();
}

function setLocalTs(ts) {
  try { localStorage.setItem(LOCAL_TS_KEY, String(ts)); } catch (e) {}
}
function getLocalTs() {
  try { return Number(localStorage.getItem(LOCAL_TS_KEY)) || 0; } catch (e) { return 0; }
}

function cloudTouch() {
  setLocalTs(Date.now());
  if (!authUser) return;
  cloudStatus = 'saving';
  updateCloudUI();
  clearTimeout(cloudTimer);
  cloudTimer = setTimeout(() => cloudPush(true), 1200);
}

async function cloudPush(silent) {
  const sb = getClient();
  if (!sb || !authUser || cloudBusy) return;
  cloudBusy = true;
  try {
    const nowIso = new Date().toISOString();
    const { error } = await sb
      .from('money_flow_state')
      .upsert({ user_id: authUser.id, data: state, updated_at: nowIso }, { onConflict: 'user_id' });
    if (error) throw error;
    const ms = Date.parse(nowIso);
    setLocalTs(ms);
    cloudLastAt = ms;
    cloudStatus = 'ok';
    updateCloudUI();
    if (!silent) toast('Сохранено в облаке');
  } catch (e) {
    cloudStatus = 'error';
    updateCloudUI();
    if (!silent) toast('Не удалось сохранить в облаке');
  }
  cloudBusy = false;
}

function hasAnyData(st) {
  if (!st || typeof st !== 'object') return false;
  const hasMonths = st.months && Object.keys(st.months).length > 0;
  const hasAcc = Array.isArray(st.accounts) && st.accounts.length > 0;
  const hasFixed = Array.isArray(st.fixed) && st.fixed.length > 0;
  const hasLoan = st.loan && (st.loan.balance > 0 || (st.loan.payments || []).length > 0);
  return !!(hasMonths || hasAcc || hasFixed || hasLoan || st.goal);
}

async function cloudPull(silent) {
  const sb = getClient();
  if (!sb || !authUser || cloudBusy) return;
  cloudBusy = true;
  try {
    const { data: row, error } = await sb
      .from('money_flow_state')
      .select('data, updated_at')
      .eq('user_id', authUser.id)
      .maybeSingle();
    if (error) throw error;
    if (!row || !hasAnyData(row.data)) {
      cloudBusy = false;
      if (hasAnyData(state)) return cloudPush(silent);
      cloudStatus = 'ok';
      updateCloudUI();
      return;
    }
    const serverMs = Date.parse(row.updated_at || '') || 0;
    const localMs = getLocalTs();
    if (!hasAnyData(state) || serverMs >= localMs) {
      state = row.data;
      finMigrate();
      saveLocalOnly();
      setLocalTs(serverMs);
      cloudLastAt = serverMs;
      cloudStatus = 'ok';
      render();
      if (!silent) toast('Данные загружены из облака');
    } else {
      cloudBusy = false;
      return cloudPush(silent);
    }
  } catch (e) {
    cloudStatus = 'error';
    updateCloudUI();
    if (!silent) toast('Ошибка загрузки из облака');
  }
  cloudBusy = false;
}

function openAuthSheet(mode) {
  const isReg = mode === 'signup';
  formSheet({
    title: isReg ? 'Регистрация' : 'Вход в Money Flow',
    ok: isReg ? 'Создать аккаунт' : 'Войти',
    fields: [
      { key: 'email', lab: 'Email', ph: 'you@example.com', max: 120 },
      { key: 'password', lab: 'Пароль (минимум 6 символов)', ph: '••••••••', mode: 'password', max: 120 }
    ],
    chips: [{
      key: 'mode',
      value: isReg ? 'signup' : 'signin',
      items: [['signin', 'Вход'], ['signup', 'Регистрация']]
    }],
    valid: v => /@/.test(v.email) && v.password.length >= 6,
    save: async v => {
      const sb = getClient();
      if (!sb) { toast('Supabase не загрузился'); return; }
      try {
        if (v.mode === 'signup') {
          const { data, error } = await sb.auth.signUp({ email: v.email.trim(), password: v.password });
          if (error) throw error;
          if (data.session) {
            authUser = data.user;
            toast('Аккаунт создан!');
            await cloudPull(true);
            render();
          } else {
            toast('Проверь почту, чтобы подтвердить аккаунт');
          }
        } else {
          const { data, error } = await sb.auth.signInWithPassword({ email: v.email.trim(), password: v.password });
          if (error) throw error;
          authUser = data.user;
          toast('Вход выполнен!');
          await cloudPull(true);
          render();
        }
      } catch (e) {
        const msg = String(e.message || e);
        if (/invalid login/i.test(msg)) toast('Неверный email или пароль');
        else if (/already registered/i.test(msg)) toast('Этот email уже зарегистрирован — выбери «Вход»');
        else toast('Ошибка: ' + msg);
        setTimeout(() => openAuthSheet(v.mode), 120);
      }
    }
  });
}

async function authSignOut() {
  const sb = getClient();
  if (sb) {
    try { await sb.auth.signOut(); } catch (e) {}
  }
  authUser = null;
  cloudLastAt = null;
  cloudStatus = 'offline';
  render();
  toast('Вышла из аккаунта');
}

async function authStart() {
  const sb = getClient();
  if (!sb) { authReady = true; return; }
  try {
    const { data } = await sb.auth.getSession();
    authUser = data && data.session ? data.session.user : null;
  } catch (e) { authUser = null; }
  authReady = true;

  sb.auth.onAuthStateChange((event, session) => {
    authUser = session ? session.user : null;
    if (event === 'SIGNED_IN') {
      cloudPull(true);
    }
    render();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && authUser) cloudPull(true);
  });
  window.addEventListener('online', () => {
    if (authUser) cloudPull(true);
  });

  if (authUser) {
    await cloudPull(true);
  }
  render();
}
