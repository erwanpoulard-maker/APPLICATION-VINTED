// Vendia · l'arrière-plan : la recherche d'objets sur Temu (chasse.js) et l'envoi à votre Gemini (envoi.js),
// que vous lancez dans Vendia, et le suivi du stock Temu.
//
// --- Suivi du stock ---
// Seulement pour les objets que VOUS avez pris dans Vendia (« Suivi du stock ») : tant que Chrome tourne
// sur ce PC, même sa fenêtre fermée, elle relit leur page Temu (toutes les heures par défaut), une à la fois,
// note la disponibilité de chaque taille et prévient Vendia, qui vous alerte quand ça change.
// Elle n'achète rien, ne clique sur rien, et ne fait rien sur Vinted. Si Temu demande une vérification
// (robot, connexion), elle s'arrête et vous prévient : la vérification, c'est vous qui la faites.
importScripts("temu-parse.js", "stock-plan.js", "chasse.js", "envoi.js");

const P = self.VendiaTemuParse;
const Plan = self.VendiaStockPlan;
const Chasse = self.VendiaChasse;
const Envoi = self.VendiaEnvoi;
const APPS = ["https://application-vinted.vercel.app", "http://localhost:3000"];
const KEY = "pliStock";
const TABS = "pliStockTabs";
const ALARM = "vendia-stock";
const LIMITS = {
  tickMin: 1, // un coup d'œil chaque minute : y a-t-il un objet à revoir ?
  spacingMs: 3 * 60e3, // au moins 3 minutes entre deux pages Temu lues automatiquement
  hourlyCap: 10, // au plus 10 lectures automatiques par heure
  slowMs: 48 * 3600e3, // après une vérification demandée par Temu, deux fois moins vite pendant 2 jours
  listEveryMs: 30 * 60e3, // liste des produits suivis relue toutes les 30 minutes
  pauseMs: 6 * 3600e3, // pause quand Temu demande une vérification
  tabTimeoutMs: 60e3, // onglet de vérification fermé au plus tard après 1 minute
  idleSec: 180, // onglet en arrière-plan seulement si personne ne s'est servi du PC depuis 3 minutes
  manualBatch: 6, // « Vérifier maintenant » : 6 objets au plus, avec 2 secondes entre deux
  manualGapMs: 2e3,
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
    reads: [], slowUntil: 0, eveil: false, pausedUntil: 0, pauseNotified: false, status: "", statusDetail: "", lastRunAt: 0, lastOkAt: 0, unseen: 0,
    ...(saved || {}),
  };
}
const save = (s) => chrome.storage.local.set({ [KEY]: s });

function ensureAlarm() {
  chrome.alarms.get(ALARM).then((a) => {
    if (!a || a.periodInMinutes !== LIMITS.tickMin) chrome.alarms.create(ALARM, { periodInMinutes: LIMITS.tickMin, delayInMinutes: 1 });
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
      hours: Number(p.hours) || 1,
    }));
  s.listAt = Date.now();
  s.eveil = json.eveil === true;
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
  for (const a of Array.isArray(json.alerts) ? json.alerts.slice(0, 5) : []) notify(`vendia-stock-${a.id}`, a.title, a.body, a.page);
  setBadge(s, json.unseen);
}

function setBadge(s, n) {
  if (typeof n !== "number") return;
  s.unseen = n;
  chrome.action.setBadgeText({ text: n > 0 ? String(Math.min(n, 99)) : "" });
  chrome.action.setBadgeBackgroundColor({ color: "#c2410c" });
}

/** page : la page de Vendia qui s'ouvre quand vous cliquez sur l'alerte (gardée dans son nom). */
function notify(id, title, message, page) {
  const name = `${id}${typeof page === "string" && /^\/[a-z]/.test(page) ? `|${page}` : ""}`;
  try {
    chrome.notifications.create(name.slice(0, 300), { type: "basic", iconUrl: "icon-128.png", title: String(title || "Vendia").slice(0, 120), message: String(message || "").slice(0, 300), priority: 2 });
  } catch {
    // notifications coupées dans Windows : l'alerte reste dans Vendia
  }
}

chrome.notifications.onClicked.addListener((id) => {
  if (!id.startsWith("vendia-")) return;
  chrome.notifications.clear(id);
  const page = id.split("|")[1] || "/recherche/stock";
  load().then(async (s) => {
    const url = s.origin + page;
    // Chrome tourne sans fenêtre : il en faut une.
    const wins = await chrome.windows.getAll({ windowTypes: ["normal"] }).catch(() => []);
    if (!wins.length) return chrome.windows.create({ url });
    const tab = await chrome.tabs.create({ url });
    return chrome.windows.update(tab.windowId, { focused: true });
  });
});

/** « Garder le PC éveillé » : l'écran peut s'éteindre, le PC ne se met pas en veille tant que des objets sont suivis. */
function stayAwake(s) {
  if (s.eveil && s.list.length) chrome.power.requestKeepAwake("system");
  else chrome.power.releaseKeepAwake();
}

function pause(s, problem) {
  s.pausedUntil = Date.now() + LIMITS.pauseMs;
  s.slowUntil = Date.now() + LIMITS.slowMs;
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

/**
 * Ouvre la page dans un onglet en arrière-plan (lu puis fermé par temu-stock.js). Si vous êtes sur le PC,
 * seulement pour un objet très en retard ; sans aucune fenêtre ouverte, dans une petite fenêtre réduite.
 */
async function openCheckTab(p, manual) {
  const late = Plan.late(p, Date.now());
  if (!manual && !late) {
    const idle = await chrome.idle.queryState(LIMITS.idleSec).catch(() => "active");
    if (idle === "active") return false;
  }
  const wins = await chrome.windows.getAll({ windowTypes: ["normal"] }).catch(() => []);
  if (!wins.length && !late) return false;
  const win = wins.find((w) => w.focused) || wins[0];
  const tab = win
    ? await chrome.tabs.create({ url: p.url, active: false, windowId: win.id }).catch(() => null)
    : await chrome.windows.create({ url: p.url, state: "minimized" }).then((w) => w.tabs && w.tabs[0], () => null);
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
  s.reads = [...(s.reads || []).filter((t) => s.lastTemuAt - t < Plan.HOUR), s.lastTemuAt];
  s.count++;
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
  stayAwake(s);
  if (s.pending.length) await upload(s, []);
  if (s.pausedUntil > now || !Plan.mayRead(s, LIMITS, now)) return save(s);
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
    if (i) await sleep(LIMITS.manualGapMs);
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
    slowUntil: s.slowUntil > Date.now() ? s.slowUntil : null,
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

// --- Recherche d'objets lancée depuis Vendia (chasse.js, temu-chasse.js) ---

// Une file à part : une vérification de stock en cours ne retarde jamais votre recherche.
let huntChain = Promise.resolve();
const inHunt = (fn) => {
  const run = huntChain.then(fn, fn);
  huntChain = run.catch(() => {});
  return run;
};
const readHunt = () => chrome.storage.local.get(Chasse.STATE).then((x) => x[Chasse.STATE] || null);
const saveHunt = (s) => chrome.storage.local.set({ [Chasse.STATE]: s });
const isHuntTab = (s, sender) => !!s && sender.tab != null && sender.tab.id === s.tabId;

async function keepProducts(raw) {
  const { [Chasse.KEPT]: list = [] } = await chrome.storage.local.get(Chasse.KEPT);
  const r = Chasse.merge(Array.isArray(list) ? list : [], Chasse.clean(raw));
  await chrome.storage.local.set({ [Chasse.KEPT]: r.list });
  return { added: r.added, total: r.list.length };
}

/** Vendia a rangé ces articles : on les efface d'ici (tous, si aucun numéro n'est donné). */
async function forgetProducts(ids) {
  if (!Array.isArray(ids)) return chrome.storage.local.remove(Chasse.KEPT);
  const gone = new Set(ids.map(String));
  const { [Chasse.KEPT]: list = [] } = await chrome.storage.local.get(Chasse.KEPT);
  return chrome.storage.local.set({ [Chasse.KEPT]: list.filter((p) => !gone.has(p.id)) });
}

/** Le Vendia qui demande : le site en ligne, ou la version d'essai de ce PC. Rien d'autre. */
const appOf = (sender) => {
  const origin = sender.url ? new URL(sender.url).origin : "";
  return APPS.includes(origin) ? origin : null;
};
/** Un onglet ouvert devant vous, juste à côté de Vendia. */
function openBeside(from, url) {
  return chrome.tabs.create({ url, active: true, ...(from.windowId != null ? { windowId: from.windowId, index: from.index + 1 } : {}) });
}
/** Retour à Vendia, puis l'onglet ouvert pour vous se referme. */
async function backToVendia(s, page) {
  const tab = s.retour != null ? await chrome.tabs.update(s.retour, { active: true }).catch(() => null) : null;
  if (!tab) await chrome.tabs.create({ url: s.origin + page }).catch(() => null);
  if (s.tabId != null) await chrome.tabs.remove(s.tabId).catch(() => {});
}

async function startHunt(msg, sender) {
  const origin = appOf(sender);
  if (!origin) return { error: "origine" };
  const before = await readHunt();
  const s = Chasse.create(msg.recherches, origin, Date.now());
  if (!s) return { error: "vide" };
  if (Chasse.active(before) && before.tabId != null) {
    // D'abord marquée finie : la fermeture de l'ancien onglet ne doit rien changer à la nouvelle.
    await saveHunt(Chasse.stop(before, "vous", Date.now()));
    await chrome.tabs.remove(before.tabId).catch(() => {});
  }
  const from = sender.tab || {};
  const tab = await openBeside(from, Chasse.searchUrl(s.recherches[0].mots));
  const next = { ...s, tabId: tab.id, retour: from.id ?? null };
  await saveHunt(next);
  return { chasse: Chasse.view(next) };
}

/** Une page Temu vient de s'ouvrir : est-ce l'onglet de la recherche ? */
async function huntHello(sender) {
  const s = await readHunt();
  if (!Chasse.active(s) || !isHuntTab(s, sender)) return { active: false };
  return { active: true, pauseSec: Chasse.PAUSE_SEC, chasse: Chasse.view(s) };
}

async function huntPage(msg, sender) {
  const s = await readHunt();
  if (!Chasse.active(s) || !isHuntTab(s, sender)) return { active: false };
  // Chaque objet garde les mots qui l'ont trouvé : Vendia les trie et les retrouve par recherche.
  const mots = msg.i === s.i ? s.recherches[s.i].mots : "";
  const kept = msg.probleme ? { added: 0 } : await keepProducts((Array.isArray(msg.products) ? msg.products : []).map((p) => ({ ...p, mots })));
  const next = Chasse.read(s, msg, kept.added, Date.now());
  if (next !== s) await saveHunt(next);
  return { active: true, chasse: Chasse.view(next) };
}

async function huntNext(msg, sender) {
  const s = await readHunt();
  if (!Chasse.active(s) || !isHuntTab(s, sender)) return { active: false };
  const next = Chasse.next(s, msg.i, Date.now());
  if (next === s) return { active: true, chasse: Chasse.view(s) };
  await saveHunt(next);
  if (next.etat === "finie") await backToVendia(next, "/recherche");
  else await chrome.tabs.update(next.tabId, { url: Chasse.searchUrl(next.recherches[next.i].mots) }).catch(() => {});
  return { active: next.etat !== "finie", chasse: Chasse.view(next) };
}

/** « Continuer » : la page de la recherche en cours se rouvre. */
async function huntAgain(sender) {
  const s = await readHunt();
  if (!Chasse.active(s) || !isHuntTab(s, sender)) return { active: false };
  await chrome.tabs.update(s.tabId, { url: Chasse.searchUrl(s.recherches[s.i].mots) }).catch(() => {});
  return { active: true, chasse: Chasse.view(s) };
}

async function stopHunt() {
  const s = await readHunt();
  if (!Chasse.active(s)) return { chasse: Chasse.view(s) };
  const next = Chasse.stop(s, "vous", Date.now());
  await saveHunt(next);
  await backToVendia(next, "/recherche");
  return { chasse: Chasse.view(next) };
}

// --- Envoi à votre Gemini, lancé depuis Vendia (envoi.js, gemini-envoi.js) ---

let sendChain = Promise.resolve();
const inSend = (fn) => {
  const run = sendChain.then(fn, fn);
  sendChain = run.catch(() => {});
  return run;
};
const readSend = () => chrome.storage.local.get(Envoi.STATE).then((x) => x[Envoi.STATE] || null);
const saveSend = (s) => chrome.storage.local.set({ [Envoi.STATE]: s });
/** L'envoi en cours, seulement pour l'onglet Gemini que Vendia a ouvert. */
async function mySend(sender) {
  const s = await readSend();
  return Envoi.active(s) && sender.tab != null && sender.tab.id === s.tabId ? s : null;
}

const base64Of = (bytes) => {
  let raw = "";
  for (let k = 0; k < bytes.length; k += 0x8000) raw += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
  return btoa(raw);
};

/** Les photos à joindre, toutes ou rien : une seule d'habitude, l'avant et l'arrière pour une photo mannequin. */
async function objectPhotos(origin, o) {
  const wanted = o.photos ? o.photos.map((id) => ({ id, source: "photo" })) : [o];
  const photos = await Promise.all(wanted.map((w) => objectPhoto(origin, w)));
  return photos.every(Boolean) ? photos : null;
}

/** Écrit sur l'image, en bas, qu'elle est créée par IA : l'acheteur doit le savoir sans rien lire d'autre. */
async function labelled(dataUrl) {
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  // 1600 px au plus, comme vos autres photos dans Vendia.
  const k = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * k), Math.round(bitmap.height * k));
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const band = Math.round(canvas.height * 0.055);
  const words = "Image créée par IA. Vraies photos dans l’annonce.";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, canvas.height - band, canvas.width, band);
  ctx.fillStyle = "#0a0a14";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = Math.round(band * 0.55);
  const font = () => (ctx.font = `600 ${size}px system-ui, sans-serif`);
  for (font(); size > 8 && ctx.measureText(words).width > canvas.width * 0.94; font()) size -= 1;
  ctx.fillText(words, canvas.width / 2, canvas.height - band / 2);
  const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
  return `data:image/jpeg;base64,${base64Of(new Uint8Array(await blob.arrayBuffer()))}`;
}

/** La vraie photo de l'objet (ou la vôtre), lue dans Vendia avec votre connexion. */
async function objectPhoto(origin, o) {
  const res = await fetch(`${origin}/api/recherche/photo?id=${encodeURIComponent(o.id)}${o.source ? `&source=${o.source}` : ""}`, { credentials: "include", redirect: "manual", cache: "no-store" }).catch(() => null);
  const type = res && res.ok ? res.headers.get("content-type") || "" : "";
  if (!type.startsWith("image/")) return null;
  return `data:${type};base64,${base64Of(new Uint8Array(await res.arrayBuffer()))}`;
}

/** La même image en petit, pour les listes de Vendia. */
async function smaller(dataUrl, max) {
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * k), Math.round(bitmap.height * k));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
  return `data:image/jpeg;base64,${base64Of(new Uint8Array(await blob.arrayBuffer()))}`;
}

async function startSend(msg, sender) {
  const origin = appOf(sender);
  if (!origin) return { error: "origine" };
  const before = await readSend();
  const s = Envoi.create(msg.objets, msg.prompt, origin, Date.now(), msg.page);
  if (!s) return { error: "vide" };
  if (Envoi.active(before) && before.tabId != null) {
    await saveSend(Envoi.stop(before, "vous", Date.now()));
    await chrome.tabs.remove(before.tabId).catch(() => {});
  }
  const from = sender.tab || {};
  const tab = await openBeside(from, Envoi.NEW_CHAT);
  const next = { ...s, tabId: tab.id, retour: from.id ?? null };
  await saveSend(next);
  return { envoi: Envoi.view(next) };
}

async function sendHello(msg, sender) {
  const s = await mySend(sender);
  // Déjà envoyé (page Gemini rechargée après coup) : on n'envoie pas deux fois le même objet.
  if (!s || s.objets[s.i].etat !== "attente") return { active: false };
  return { active: true, pauseSec: Envoi.PAUSE_SEC, envoi: Envoi.view(s), prompt: Envoi.textOf(s), photos: await objectPhotos(s.origin, s.objets[s.i]) };
}

async function sendImage(msg, sender) {
  const s = await mySend(sender);
  if (!s || msg.i !== s.i || typeof msg.image !== "string") return { active: false };
  const { id, source, photos } = s.objets[s.i];
  const mannequin = source === "mannequin";
  // Sans la mention « créée par IA », une photo mannequin n'est pas rangée.
  const image = mannequin ? await labelled(msg.image).catch(() => null) : msg.image;
  if (!image) return { active: true, range: false };
  const vignette = source ? await smaller(image, 400).catch(() => undefined) : undefined;
  // Le dos du vêtement porté, quand Gemini l'a créé aussi.
  const arriere = mannequin && typeof msg.dos === "string" ? await labelled(msg.dos).catch(() => null) : null;
  const dos = arriere ? { image: arriere, vignette: await smaller(arriere, 400).catch(() => undefined) } : undefined;
  const res = await fetch(`${s.origin}/api/recherche/gemini`, {
    method: "POST",
    credentials: "include",
    redirect: "manual",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, source, photos, image, vignette, dos }),
  }).catch(() => null);
  const json = res && res.ok ? await res.json().catch(() => null) : null;
  if (!json || json.error) return { active: true, range: false };
  const next = json.refuse ? Envoi.refused(s, msg.i, json.refuse, Date.now()) : Envoi.done(s, msg.i, Date.now());
  await saveSend(next);
  return { active: true, range: true, envoi: Envoi.view(next) };
}

async function sendTrouble(msg, sender) {
  const s = await mySend(sender);
  if (!s) return { active: false };
  const next = Envoi.trouble(s, msg.i, msg.raison, Date.now());
  await saveSend(next);
  return { active: true, envoi: Envoi.view(next) };
}

async function sendNext(msg, sender) {
  const s = await mySend(sender);
  if (!s) return { active: false };
  const next = Envoi.next(s, msg.i, Date.now());
  if (next === s) return { active: true, envoi: Envoi.view(s) };
  await saveSend(next);
  if (next.etat === "finie") await backToVendia(next, next.page || "/recherche/mise-en-vente");
  else await chrome.tabs.update(next.tabId, { url: Envoi.NEW_CHAT }).catch(() => {});
  return { active: next.etat !== "finie", envoi: Envoi.view(next) };
}

/** « Réessayer » : le même objet, dans une nouvelle discussion. */
async function sendAgain(msg, sender) {
  const s = await mySend(sender);
  if (!s) return { active: false };
  const next = Envoi.again(s, Date.now());
  await saveSend(next);
  await chrome.tabs.update(s.tabId, { url: Envoi.NEW_CHAT }).catch(() => {});
  return { active: true, envoi: Envoi.view(next) };
}

async function stopSend() {
  const s = await readSend();
  if (!Envoi.active(s)) return { envoi: Envoi.view(s) };
  const next = Envoi.stop(s, "vous", Date.now());
  await saveSend(next);
  await backToVendia(next, next.page || "/recherche/mise-en-vente");
  return { envoi: Envoi.view(next) };
}

// Vous fermez l'onglet ouvert par Vendia : la recherche ou l'envoi s'arrête, ce qui est déjà rangé reste.
// Même chose quand Chrome a été fermé entre-temps : cet onglet n'existe plus.
function tabGone(is) {
  inHunt(async () => {
    const s = await readHunt();
    if (Chasse.active(s) && is(s.tabId)) await saveHunt(Chasse.stop(s, "onglet", Date.now()));
  });
  inSend(async () => {
    const s = await readSend();
    if (Envoi.active(s) && is(s.tabId)) await saveSend(Envoi.stop(s, "onglet", Date.now()));
  });
}
chrome.tabs.onRemoved.addListener((tabId) => tabGone((id) => id === tabId));
chrome.runtime.onStartup.addListener(() => tabGone(() => true));

const HUNT = {
  "chasse-start": startHunt,
  "chasse-hello": (msg, sender) => huntHello(sender),
  "chasse-page": huntPage,
  "chasse-suivante": huntNext,
  "chasse-reprendre": (msg, sender) => huntAgain(sender),
  "chasse-stop": stopHunt,
  "chasse-etat": async () => ({ chasse: Chasse.view(await readHunt()) }),
  "temu-keep": (msg) => keepProducts(msg.products),
  "temu-done": async (msg) => {
    await forgetProducts(msg.ids);
    return { ok: true };
  },
};

const SEND = {
  "gemini-start": startSend,
  "gemini-hello": sendHello,
  "gemini-image": sendImage,
  "gemini-probleme": sendTrouble,
  "gemini-suivant": sendNext,
  "gemini-reprendre": sendAgain,
  "gemini-stop": stopSend,
  "gemini-etat": async () => ({ envoi: Envoi.view(await readSend()) }),
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== "object" || sender.id !== chrome.runtime.id) return;
  for (const [table, queue] of [[HUNT, inHunt], [SEND, inSend]]) {
    if (!Object.hasOwn(table, msg.type)) continue;
    queue(() => table[msg.type](msg, sender)).then(sendResponse, (e) => sendResponse({ error: String((e && e.message) || e) }));
    return true;
  }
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
