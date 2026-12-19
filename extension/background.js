// Vendia · suivi du stock Temu, en arrière-plan.
// Seulement pour les produits que VOUS suivez dans Vendia (« Suivi du stock ») : tant que Chrome est
// ouvert, elle relit leur page Temu toutes les quelques heures (6 h par défaut), comme si vous l'ouvriez,
// note la disponibilité de chaque taille et prévient Vendia, qui vous alerte quand ça change.
// Elle n'achète rien, ne clique sur rien, et ne fait rien sur Vinted. Si Temu demande une vérification
// (robot, connexion), elle s'arrête et vous prévient : la vérification, c'est vous qui la faites.
importScripts("temu-parse.js", "stock-plan.js");

const P = self.VendiaTemuParse;
const Plan = self.VendiaStockPlan;
const APPS = ["https://application-vinted.vercel.app", "http://localhost:3000"];
const KEY = "pliStock";
const TABS = "pliStockTabs";
const ALARM = "vendia-stock";
const LIMITS = {
  tickMin: 10, // réveil toutes les 10 minutes
  spacingMs: 8 * 60e3, // au moins 8 minutes entre deux pages Temu lues automatiquement
  dailyCap: 40, // au plus 40 lectures automatiques par jour
  listEveryMs: 30 * 60e3, // liste des produits suivis relue toutes les 30 minutes
  pauseMs: 6 * 3600e3, // pause quand Temu demande une vérification
  tabTimeoutMs: 60e3, // onglet de vérification fermé au plus tard après 1 minute
  idleSec: 180, // onglet en arrière-plan seulement si personne ne s'est servi du PC depuis 3 minutes
  manualBatch: 6, // « Vérifier maintenant » : 6 produits au plus
};
const PROBLEMS = ["verification", "connexion", "illisible", "reseau"];
const BLOCKING = ["verification", "connexion"];

// Les changements d'état passent l'un après l'autre (alarme, page Temu ouverte, Vendia).
let chain = Promise.resolve();
const serial = (fn) => {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function load() {
  const { [KEY]: saved } = await chrome.storage.local.get(KEY);
  return {
    origin: APPS[0], list: [], listAt: 0, local: {}, pending: [], log: [], day: "", count: 0, lastTemuAt: 0,
    pausedUntil: 0, pauseNotified: false, status: "", statusDetail: "", lastRunAt: 0, lastOkAt: 0, unseen: 0,
    ...(saved || {}),
  };
}
const save = (s) => chrome.storage.local.set({ [KEY]: s });

function ensureAlarm() {
  chrome.alarms.get(ALARM).then((a) => {
    if (!a) chrome.alarms.create(ALARM, { periodInMinutes: LIMITS.tickMin, delayInMinutes: 1 });
  });
}
chrome.runtime.onInstalled.addListener(ensureAlarm);
chrome.runtime.onStartup.addListener(ensureAlarm);
ensureAlarm();
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === ALARM) serial(() => tick());
});

// --- Vendia ---

async function api(s, path, init) {
  let res;
  try {
    res = await fetch(s.origin + path, {
      credentials: "include",
      redirect: "manual",
      cache: "no-store",
      ...init,
      headers: init && init.body ? { "content-type": "application/json" } : {},
    });
  } catch (e) {
    s.status = "vendia-injoignable";
    s.statusDetail = String((e && e.message) || e).slice(0, 160);
    return null;
  }
  if (res.type === "opaqueredirect" || res.status === 401) {
    s.status = "vendia-deconnecte";
    s.statusDetail = "";
    return null;
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.error) {
    s.status = "vendia-erreur";
    s.statusDetail = json && json.error ? String(json.error).slice(0, 200) : `HTTP ${res.status}`;
    return null;
  }
  if (s.status.startsWith("vendia-")) {
    s.status = "";
    s.statusDetail = "";
  }
  return json;
}

const TEMU_URL = /^https:\/\/(www\.)?temu\.(com|to)\//i;

async function syncList(s) {
  const json = await api(s, "/api/stock/liste", { method: "GET" });
  if (!json || !Array.isArray(json.products)) return false;
  s.list = json.products
    .filter((p) => p && typeof p.id === "string" && typeof p.url === "string" && TEMU_URL.test(p.url))
    .slice(0, 300)
    .map((p) => ({
      id: p.id,
      title: String(p.title || "").slice(0, 200),
      url: p.url,
      goodsId: typeof p.goodsId === "string" ? p.goodsId : P.goodsIdOf(p.url),
      choice: p.choice && typeof p.choice === "object" ? p.choice : {},
      state: typeof p.state === "string" ? p.state : "inconnu",
      checkedAt: typeof p.checkedAt === "string" ? p.checkedAt : null,
      hours: Number(p.hours) || 6,
    }));
  s.listAt = Date.now();
  const ids = new Set(s.list.map((p) => p.id));
  for (const id of Object.keys(s.local)) if (!ids.has(id)) delete s.local[id];
  setBadge(s, json.unseen);
  return true;
}

async function upload(s, results) {
  s.pending = [...(s.pending || []), ...results].slice(-60);
  if (!s.pending.length) return;
  const json = await api(s, "/api/stock/releve", { method: "POST", body: JSON.stringify({ results: s.pending }) });
  if (!json) return;
  s.pending = [];
  s.lastOkAt = Date.now();
  for (const a of Array.isArray(json.alerts) ? json.alerts.slice(0, 5) : []) notify(`vendia-stock-${a.id}`, a.title, a.body);
  setBadge(s, json.unseen);
}

function setBadge(s, n) {
  if (typeof n !== "number") return;
  s.unseen = n;
  chrome.action.setBadgeText({ text: n > 0 ? String(Math.min(n, 99)) : "" });
  chrome.action.setBadgeBackgroundColor({ color: "#c2410c" });
}

function notify(id, title, message) {
  try {
    chrome.notifications.create(String(id).slice(0, 120), { type: "basic", iconUrl: "icon-128.png", title: String(title || "Vendia").slice(0, 120), message: String(message || "").slice(0, 300), priority: 2 });
  } catch {
    // notifications coupées dans Windows : l'alerte reste dans Vendia
  }
}

chrome.notifications.onClicked.addListener((id) => {
  if (!id.startsWith("vendia-")) return;
  chrome.notifications.clear(id);
  load().then((s) => chrome.tabs.create({ url: `${s.origin}/recherche/stock` }));
});

function pause(s, problem) {
  s.pausedUntil = Date.now() + LIMITS.pauseMs;
  s.status = problem;
  if (s.pauseNotified) return;
  s.pauseNotified = true;
  if (problem === "connexion") notify("vendia-pause", "Temu demande de vous connecter", "Connectez-vous à Temu dans Chrome : le suivi du stock reprendra ensuite.");
  else notify("vendia-pause", "Temu demande une vérification", "Ouvrez Temu dans Chrome et faites la vérification vous-même : le suivi du stock reprendra ensuite. Vendia ne la fait jamais à votre place.");
}

function resume(s) {
  if (!s.pausedUntil && !BLOCKING.includes(s.status)) return;
  s.pausedUntil = 0;
  s.pauseNotified = false;
  if (BLOCKING.includes(s.status)) s.status = "";
}

// --- Lecture d'une page Temu ---

/** Version courte et sûre d'une page lue (envoyée à Vendia). */
function compact(page) {
  if (!page || page.ok !== true) return { ok: false, problem: page && PROBLEMS.includes(page.problem) ? page.problem : "illisible" };
  const int = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
  return {
    ok: true,
    removed: !!page.removed,
    available: !!page.available,
    goodsId: typeof page.goodsId === "string" ? page.goodsId.slice(0, 24) : null,
    title: typeof page.title === "string" ? page.title.slice(0, 200) : null,
    priceCents: int(page.priceCents),
    variants: (Array.isArray(page.variants) ? page.variants : []).slice(0, 250).map((v) => ({
      specs: Object.fromEntries(Object.entries((v && v.specs) || {}).slice(0, 6).map(([k, x]) => [String(k).slice(0, 40), String(x).slice(0, 60)])),
      available: !!(v && v.available),
      left: int(v && v.left),
      priceCents: int(v && v.priceCents),
    })),
  };
}

function log(s, p, info, page) {
  s.log = [
    ...(s.log || []),
    {
      at: Date.now(),
      title: p ? String(p.title).slice(0, 60) : "",
      ...info,
      result: page && page.ok ? (page.removed ? "page supprimée" : `${page.variants.length} variante(s), ${page.available ? "en vente" : "épuisé"}`) : (page && page.problem) || "?",
    },
  ].slice(-20);
}

async function readByFetch(url) {
  let res;
  try {
    res = await fetch(url, { credentials: "include", redirect: "follow", cache: "no-store", headers: { accept: "text/html,application/xhtml+xml" } });
  } catch (e) {
    return { page: { ok: false, problem: "reseau" }, info: { how: "lecture", error: String((e && e.message) || e).slice(0, 120) } };
  }
  const html = await res.text().catch(() => "");
  const blocked = res.status === 403 || res.status === 429;
  const page = blocked ? { ok: false, problem: "verification" } : P.fromHtml(html, res.url);
  return { page, info: { how: "lecture", status: res.status, finalUrl: String(res.url || "").split("?")[0], size: html.length, rawData: html.includes("window.rawData") } };
}

/** Ouvre la page dans un onglet en arrière-plan (lu puis fermé par temu-stock.js). */
async function openCheckTab(p, manual) {
  if (!manual) {
    const idle = await chrome.idle.queryState(LIMITS.idleSec).catch(() => "active");
    if (idle === "active") return false;
  }
  const wins = await chrome.windows.getAll({ windowTypes: ["normal"] }).catch(() => []);
  if (!wins.length) return false;
  const win = wins.find((w) => w.focused) || wins[0];
  const tab = await chrome.tabs.create({ url: p.url, active: false, windowId: win.id }).catch(() => null);
  if (!tab || tab.id == null) return false;
  const { [TABS]: tabs = {} } = await chrome.storage.session.get(TABS);
  tabs[tab.id] = { ids: [p.id], at: Date.now() };
  await chrome.storage.session.set({ [TABS]: tabs });
  return true;
}

async function closeStaleTabs(s) {
  const { [TABS]: tabs = {} } = await chrome.storage.session.get(TABS);
  const now = Date.now();
  const results = [];
  let changed = false;
  for (const [tabId, entry] of Object.entries(tabs)) {
    if (now - entry.at < LIMITS.tabTimeoutMs) continue;
    chrome.tabs.remove(Number(tabId)).catch(() => {});
    delete tabs[tabId];
    changed = true;
    for (const id of entry.ids) results.push({ id, at: now, page: { ok: false, problem: "illisible" } });
  }
  if (changed) await chrome.storage.session.set({ [TABS]: tabs });
  if (results.length) {
    log(s, null, { how: "onglet", note: "page pas lue en 1 minute" }, { ok: false, problem: "illisible" });
    await upload(s, results);
  }
}

/** Lit un produit : la page d'abord, sinon un onglet en arrière-plan. */
async function checkOne(s, p, manual) {
  s.lastTemuAt = Date.now();
  if (!manual) s.count++;
  const { page, info } = await readByFetch(p.url);
  if (!page.ok && page.problem === "illisible") {
    if (await openCheckTab(p, manual)) {
      log(s, p, { ...info, then: "onglet en arrière-plan" }, page);
      return { deferred: true };
    }
    log(s, p, { ...info, then: "réessai dans 30 min" }, page);
    return { retry: true };
  }
  log(s, p, info, page);
  return { result: { id: p.id, at: Date.now(), page: compact(page) } };
}

async function tick() {
  const s = await load();
  const now = Date.now();
  s.lastRunAt = now;
  await closeStaleTabs(s);
  if (Plan.dayKey(now) !== s.day) {
    s.day = Plan.dayKey(now);
    s.count = 0;
  }
  if (!s.list.length || now - s.listAt > LIMITS.listEveryMs) await syncList(s);
  if (s.pending.length) await upload(s, []);
  if (s.pausedUntil > now || s.count >= LIMITS.dailyCap || now - s.lastTemuAt < LIMITS.spacingMs) return save(s);
  if (s.pausedUntil && s.pausedUntil <= now) resume(s);
  const p = Plan.nextDue(s.list, s.local, now);
  if (p) {
    const r = await checkOne(s, p, false);
    if (r.result) {
      s.local[p.id] = Date.now();
      if (!r.result.page.ok && BLOCKING.includes(r.result.page.problem)) pause(s, r.result.page.problem);
      await upload(s, [r.result]);
    } else if (r.retry) s.local[p.id] = Plan.retryMark(p, Date.now(), 30 * 60e3);
    else if (r.deferred) s.local[p.id] = Date.now();
  }
  return save(s);
}

/** « Vérifier maintenant » (Vendia ou la fenêtre de l'extension) : quelques produits, l'un après l'autre. */
async function runNow(msg) {
  const s = await load();
  if (msg && APPS.includes(msg.origin)) s.origin = msg.origin;
  await syncList(s);
  resume(s);
  const ids = msg && Array.isArray(msg.ids) ? msg.ids.filter((x) => typeof x === "string") : [];
  const wanted = ids.length ? s.list.filter((p) => ids.includes(p.id)) : [...s.list].sort((a, b) => Plan.lastCheck(a, s.local) - Plan.lastCheck(b, s.local));
  const results = [];
  let tabs = 0;
  for (const [i, p] of wanted.slice(0, LIMITS.manualBatch).entries()) {
    if (i) await sleep(1500 + Math.random() * 1500);
    const r = await checkOne(s, p, true);
    s.local[p.id] = Date.now();
    if (r.deferred) tabs++;
    if (!r.result) continue;
    results.push(r.result);
    if (!r.result.page.ok && BLOCKING.includes(r.result.page.problem)) {
      pause(s, r.result.page.problem);
      break;
    }
  }
  await upload(s, results);
  await save(s);
  return { checked: results.length, tabs, total: wanted.length, status: statusOf(s) };
}

function statusOf(s) {
  const last = Object.values(s.local || {}).reduce((m, x) => Math.max(m, Number(x) || 0), 0);
  return {
    version: chrome.runtime.getManifest().version,
    watched: s.list.length,
    lastCheckAt: last || null,
    lastRunAt: s.lastRunAt || null,
    lastOkAt: s.lastOkAt || null,
    pausedUntil: s.pausedUntil > Date.now() ? s.pausedUntil : null,
    status: s.status,
    statusDetail: s.statusDetail,
    checksToday: s.count,
    pending: (s.pending || []).length,
    unseen: s.unseen,
    log: (s.log || []).slice(-12),
  };
}

// --- Pages Temu (temu-stock.js) et Vendia (pli-bridge.js) ---

async function onHello(msg, sender) {
  const s = await load();
  const tabId = sender.tab && sender.tab.id;
  const { [TABS]: tabs = {} } = await chrome.storage.session.get(TABS);
  const check = tabId != null && !!tabs[tabId];
  const goodsId = typeof msg.goodsId === "string" ? msg.goodsId : null;
  const watched = goodsId ? s.list.filter((p) => p.goodsId === goodsId).map((p) => ({ title: p.title, choice: p.choice })) : [];
  return { read: check || watched.length > 0, check, watched };
}

async function onPage(msg, sender) {
  const s = await load();
  const tabId = sender.tab && sender.tab.id;
  const { [TABS]: tabs = {} } = await chrome.storage.session.get(TABS);
  const entry = tabId != null ? tabs[tabId] : null;
  const page = compact(msg.page);
  const goodsId = typeof msg.goodsId === "string" ? msg.goodsId : null;
  if (entry) {
    delete tabs[tabId];
    await chrome.storage.session.set({ [TABS]: tabs });
    chrome.tabs.remove(tabId).catch(() => {});
  }
  const ids = entry ? entry.ids : goodsId ? s.list.filter((p) => p.goodsId === goodsId).map((p) => p.id) : [];
  // Une page que vous ouvrez vous-même et qui demande une vérification : vous êtes sans doute en train de la faire.
  if (!ids.length || (!entry && !page.ok)) return {};
  const now = Date.now();
  for (const id of ids) s.local[id] = now;
  if (page.ok) resume(s);
  else if (BLOCKING.includes(page.problem)) pause(s, page.problem);
  const p = s.list.find((x) => x.id === ids[0]);
  log(s, p, { how: entry ? "onglet en arrière-plan" : "page ouverte par vous", finalUrl: String(msg.url || "").split("?")[0] }, page);
  await upload(s, ids.map((id) => ({ id, at: now, page })));
  await save(s);
  return { ok: true };
}

/** Alertes vues dans Vendia : l'icône s'efface tout de suite. */
async function onSeen() {
  const s = await load();
  setBadge(s, 0);
  await save(s);
  return { ok: true };
}

async function onAppOrigin(msg) {
  if (!APPS.includes(msg.origin)) return {};
  const s = await load();
  const changed = s.origin !== msg.origin;
  s.origin = msg.origin;
  if (changed || !s.list.length || Date.now() - s.listAt > LIMITS.listEveryMs) await syncList(s);
  await save(s);
  return { ok: true };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== "object" || sender.id !== chrome.runtime.id) return;
  const handlers = {
    "temu-hello": () => onHello(msg, sender),
    "temu-page": () => onPage(msg, sender),
    "stock-status": () => load().then(statusOf),
    "stock-run": () => runNow(msg),
    "stock-seen": () => onSeen(),
    "app-origin": () => onAppOrigin(msg),
  };
  const h = handlers[msg.type];
  if (!h) return;
  const run = msg.type === "stock-status" || msg.type === "temu-hello" ? h() : serial(h);
  run.then(sendResponse, (e) => sendResponse({ error: String((e && e.message) || e) }));
  return true;
});
