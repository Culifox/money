/* Синхронизация с Google Диском через код подключения MD1. (совместима со старым планировщиком).
   Если на Диске лежат данные старого планировщика (с привычками, задачами и т.д.),
   при сохранении мы бережно возвращаем остальные разделы обратно, не затирая их. */

const SYNC_KEY = 'money-app-sync-v1';
let syncCfg = null;
let syncTimer = null;
let syncBusy = false;

function syncLoadCfg() {
  try { syncCfg = JSON.parse(localStorage.getItem(SYNC_KEY)) || null; } catch (e) { syncCfg = null; }
}
function syncSaveCfg() {
  try {
    if (syncCfg) localStorage.setItem(SYNC_KEY, JSON.stringify(syncCfg));
    else localStorage.removeItem(SYNC_KEY);
  } catch (e) {}
}
const syncOn = () => !!(syncCfg && syncCfg.url && syncCfg.key);

async function syncCall(op, extra) {
  const r = await fetch(syncCfg.url, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ key: syncCfg.key, op }, extra || {}))
  });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error === 'key' ? 'неверный ключ' : 'ошибка скрипта');
  return j;
}

function syncStatusText() {
  if (!syncOn()) return 'не подключена';
  if (syncCfg.err) return 'ошибка: ' + syncCfg.err;
  if (!syncCfg.last) return 'подключена, ещё не синхронизировалась';
  const d = new Date(syncCfg.last);
  const k = keyOf(d);
  const time = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
  return 'включена · ' + (k === keyOf(new Date()) ? 'сегодня' : nearDate(k)) + ' в ' + time +
    (syncCfg.dirty ? ' · есть неотправленные изменения' : '');
}

function syncUpdateStatusEl() {
  const el = document.getElementById('syncStatus');
  if (el) el.textContent = syncStatusText();
}

function syncDone(err) {
  if (!syncCfg) return;
  syncCfg.last = Date.now();
  syncCfg.err = err ? String(err.message || err) : '';
  syncSaveCfg();
  syncUpdateStatusEl();
}

function syncBuildPayload() {
  if (window.__plannerExtra && typeof window.__plannerExtra === 'object') {
    return Object.assign({}, window.__plannerExtra, { fin: state });
  }
  return { fin: state };
}

function syncTouch() {
  if (!syncOn()) return;
  syncCfg.dirty = true;
  syncCfg.localAt = Date.now();
  syncSaveCfg();
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncPush, 1500);
}

async function syncPush() {
  if (!syncOn() || syncBusy) return;
  syncBusy = true;
  const at = syncCfg.localAt || Date.now();
  try {
    await syncCall('put', { data: JSON.stringify(syncBuildPayload()), at });
    syncCfg.serverAt = at;
    if (syncCfg.localAt === at) syncCfg.dirty = false;
    syncDone();
  } catch (e) {
    syncDone(e);
  }
  syncBusy = false;
}

function syncAdopt(j) {
  try {
    const parsed = JSON.parse(j.data);
    if (parsed && parsed.fin) {
      const extra = Object.assign({}, parsed);
      delete extra.fin;
      if (Object.keys(extra).length) {
        window.__plannerExtra = extra;
        try { localStorage.setItem('money-app-extra-v1', JSON.stringify(extra)); } catch (e) {}
      }
      state = parsed.fin;
    } else if (parsed && parsed.months) {
      state = parsed;
    }
    finMigrate();
    saveLocalOnly();
  } catch (e) {}
  syncCfg.serverAt = j.at;
  syncCfg.localAt = j.at;
  syncCfg.dirty = false;
  render();
}

async function syncPull(silent) {
  if (!syncOn() || syncBusy) return;
  syncBusy = true;
  try {
    const j = await syncCall('get');
    if (!j.data) {
      syncBusy = false;
      return syncPush();
    }
    if (j.at > (syncCfg.serverAt || 0)) {
      if (syncCfg.dirty && (syncCfg.localAt || 0) > j.at) {
        syncBusy = false;
        return syncPush();
      }
      if (syncCfg.dirty) {
        await syncCall('backup', { data: JSON.stringify(syncBuildPayload()), at: syncCfg.localAt || Date.now() });
      }
      syncAdopt(j);
      if (!silent) toast('Данные обновлены с Диска');
    } else if (syncCfg.dirty) {
      syncBusy = false;
      return syncPush();
    } else if (!silent) {
      toast('Всё уже актуально');
    }
    syncDone();
  } catch (e) {
    syncDone(e);
    if (!silent) toast('Не удалось синхронизировать');
  }
  syncBusy = false;
}

function syncParse(code) {
  const s = String(code || '').trim().replace(/^MD1\./, '');
  try {
    const o = JSON.parse(decodeURIComponent(escape(atob(s))));
    if (o && /^https:\/\/script\.google(usercontent)?\.com\//.test(o.u) && o.k) {
      return { url: o.u, key: o.k };
    }
  } catch (e) {}
  return null;
}

async function syncConnect(code) {
  const c = syncParse(code);
  const msg = document.getElementById('syncMsg');
  if (!c) {
    if (msg) msg.textContent = 'Код не подходит: скопируй его целиком.';
    return;
  }
  if (msg) msg.textContent = 'Подключаю…';
  syncCfg = { url: c.url, key: c.key };
  try {
    const j = await syncCall('get');
    if (!j.data) {
      syncCfg.localAt = Date.now();
      syncCfg.dirty = true;
      syncSaveCfg();
      await syncPush();
      syncListen();
      toast('Синхронизация подключена');
      render();
      return;
    }
    syncSaveCfg();
    ask('На Google Диске уже есть данные. Загрузить их сюда? (Текущие данные на устройстве заменятся.) Если нажмёшь «Отмена», на Диск отправятся данные с этого устройства.', async ok => {
      if (ok) {
        syncAdopt(j);
        toast('Данные из планировщика загружены');
      } else {
        syncCfg.localAt = Date.now();
        syncCfg.dirty = true;
        await syncPush();
        toast('Данные отправлены на Диск');
      }
      syncDone();
      syncListen();
      render();
    });
  } catch (e) {
    syncCfg = null;
    syncSaveCfg();
    if (msg) msg.textContent = 'Не получилось подключиться: ' + e.message + '. Проверь интернет и код.';
  }
}

let syncListening = false;
function syncListen() {
  if (syncListening) return;
  syncListening = true;
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncPull(true); });
  window.addEventListener('online', () => syncPull(true));
}

function syncStart() {
  try {
    const extraRaw = localStorage.getItem('money-app-extra-v1');
    if (extraRaw) window.__plannerExtra = JSON.parse(extraRaw);
  } catch (e) {}
  syncLoadCfg();
  if (!syncOn()) return;
  syncListen();
  syncPull(true);
}
