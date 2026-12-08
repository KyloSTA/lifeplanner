// 🧠 Bouton de la barre d'outils : envoie la page ouverte dans le Cerveau de Life Planner.
// La page est lue au clic (permission « activeTab » : rien n'est lu sans clic), mise en file d'attente,
// puis livrée à un onglet Life Planner ouvert (relay.js). Si aucun n'est ouvert, elle attend sa prochaine ouverture.

const LP_URLS = ['http://localhost:5173/*', 'https://kylosta.github.io/lifeplanner/*'];
const isLP = (url = '') => /^(http:\/\/localhost:5173\/|https:\/\/kylosta\.github\.io\/lifeplanner\/)/.test(url);

const getQueue = async () => (await chrome.storage.local.get('queue')).queue || [];
const setQueue = (queue) => chrome.storage.local.set({ queue });

/** Lu dans la page : description, image et texte surligné (balises Open Graph en premier). */
function readPage() {
  const meta = (sel) => document.querySelector(sel)?.getAttribute('content')?.trim() || '';
  const sel = String(window.getSelection?.() || '').trim();
  return {
    title: meta('meta[property="og:title"]') || document.title || '',
    desc: meta('meta[property="og:description"]') || meta('meta[name="description"]') || meta('meta[name="twitter:description"]'),
    img: meta('meta[property="og:image"]') || meta('meta[name="twitter:image"]'),
    site: meta('meta[property="og:site_name"]'),
    selection: sel.slice(0, 3000),
    canonical: document.querySelector('link[rel="canonical"]')?.href || '',
  };
}

async function badge(text, color, ms = 2500) {
  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setBadgeText({ text });
  if (ms) setTimeout(() => chrome.action.setBadgeText({ text: '' }).catch(() => {}), ms);
}

async function deliverTo(tabId) {
  const queue = await getQueue();
  if (!queue.length) return 0;
  let res;
  try { res = await chrome.tabs.sendMessage(tabId, { type: 'lp-deliver', clips: queue }); } catch { return 0; }
  const acked = new Set(res?.acked || []);
  if (!acked.size) return 0;
  await setQueue((await getQueue()).filter((c) => !acked.has(c.id)));
  return acked.size;
}
async function deliver() {
  const tabs = await chrome.tabs.query({ url: LP_URLS });
  tabs.sort((a, b) => Number(b.active) - Number(a.active));
  for (const t of tabs) if (await deliverTo(t.id)) return true;
  return false;
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab?.url || !/^https?:/.test(tab.url) || isLP(tab.url)) { await badge('×', '#6b7280'); return; }
  let page = {};
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage });
    page = r?.result || {};
  } catch { /* page protégée : on garde au moins l'adresse et le titre */ }
  const host = (() => { try { return new URL(tab.url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  const text = [page.desc, page.selection && page.selection !== page.desc ? page.selection : ''].filter(Boolean).join('\n\n');
  const clip = {
    id: `pg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    kind: 'page',
    savedAt: Date.now(),
    url: tab.url,
    title: page.title || tab.title || host,
    sub: page.site || host,
    text,
    img: /^https?:\/\//.test(page.img || '') ? page.img : '',
  };
  await setQueue([...(await getQueue()), clip]);
  await badge('…', '#7c3aed', 0);
  if (await deliver()) await badge('✓', '#16a34a');
  else await badge('1', '#d97706', 0); // en attente : livrée à la prochaine ouverture de Life Planner
});

// Life Planner vient de s'ouvrir (relay.js) : on lui livre ce qui attend
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type === 'lp-ready' && sender.tab?.id != null) {
    deliverTo(sender.tab.id).then(async (n) => { if (n) await badge('✓', '#16a34a'); }).catch(() => {});
  }
});
