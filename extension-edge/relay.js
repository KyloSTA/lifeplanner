// S'exécute dans les pages Life Planner : transmet à l'app les posts Reddit sauvegardés,
// et confirme à l'extension ceux que l'app a bien enregistrés.
// Extension rechargée ou mise à jour : le script resté dans la page n'a plus accès à l'extension (« Extension context invalidated »).
// lpSend ne lance jamais d'erreur tout de suite : il renvoie une promesse rejetée, attrapée par les .catch() et try existants.
var lpSend = (m) => { try { return chrome.runtime?.id ? chrome.runtime.sendMessage(m) : Promise.reject(new Error('extension rechargée')); } catch (e) { return Promise.reject(e); } };


let appReady = false;
const acks = new Map(); // id -> resolve

window.addEventListener('message', (e) => {
  if (e.source !== window || !e.data || typeof e.data !== 'object') return;
  if (e.data.type === 'lp-hello') {
    // L'app principale est chargée et écoute (le widget, lui, ne dit pas bonjour)
    if (!appReady) {
      appReady = true;
      lpSend({ type: 'lp-ready' }).catch(() => {});
    }
  } else if (e.data.type === 'lp-clip-ack') {
    acks.get(e.data.id)?.(true);
  } else if (e.data.type === 'lp-lw-list') {
    // Pages ouvertes depuis le Lanceur (Reddit, YouTube…) : l'app les montre à côté de sa loupe
    lpSend({ type: 'lp-launcher-list' })
      .then((r) => window.postMessage({ type: 'lp-lw-list-res', tabs: r?.tabs || [] }, location.origin))
      .catch(() => {});
  } else if (e.data.type === 'lp-lw-expect') {
    // Le Lanceur ouvre un site : l'extension le reconnaîtra comme page du Lanceur (même en app installée, plein écran)
    lpSend({ type: 'lp-launcher-expect', url: e.data.url }).catch(() => {});
  } else if (e.data.type === 'lp-fs-pref') {
    // Option de l'app : ouvrir (ou non) les pages du Lanceur en plein écran
    lpSend({ type: 'lp-set-pref', launcherFullscreen: !!e.data.on }).catch(() => {});
  } else if (e.data.type === 'lp-win-state') {
    // Bouton plein écran de l'app : sort la fenêtre du plein écran mis par l'extension
    lpSend({ type: 'lp-window-state', state: e.data.state }).catch(() => {});
  } else if (e.data.type === 'lp-lw-focus') {
    lpSend({ type: 'lp-launcher-focus', tabId: e.data.tabId })
      .then((r) => window.postMessage({ type: 'lp-lw-focus-res', tabId: e.data.tabId, ok: !!r?.ok }, location.origin))
      .catch(() => {});
  }
});

function sendClip(clip) {
  return new Promise((resolve) => {
    const t = setTimeout(() => { acks.delete(clip.id); resolve(false); }, 4000);
    acks.set(clip.id, (ok) => { clearTimeout(t); acks.delete(clip.id); resolve(ok); });
    window.postMessage({ type: 'lp-clip', clip }, location.origin);
  });
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== 'lp-deliver') return false;
  if (!appReady) { reply({ acked: [] }); return false; }
  (async () => {
    const acked = [];
    for (const clip of msg.clips || []) if (await sendClip(clip)) acked.push(clip.id);
    reply({ acked });
  })();
  return true;
});
