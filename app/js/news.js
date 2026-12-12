// Actualités : les grands titres de tes sources (fils RSS), en un seul endroit.
// - Radio-Canada se lit directement.
// - Les autres sites ne permettent pas à une page web de lire leur fil : on passe alors par
//   rss2json.com (service gratuit) qui ne reçoit que l'adresse publique du fil, rien de personnel.
// Les titres sont gardés 20 min en cache sur l'appareil (store « cache », jamais synchronisé).

import { db } from './db.js';
import * as U from './util.js';
import * as brain from './brain.js';
import * as habs from './habs.js';
import * as stocks from './stocks.js';

const { esc } = U;
// cat : la section (onglet) de la source
export const SECTIONS = [['general', '📰 Actualités'], ['tech', '💻 Tech'], ['inter', '🌍 International'], ['business', '💼 Business'], ['construction', '🏗️ Construction'],
  ['finance', '💰 Finance'], ['bourse', '📈 Bourse'], ['arts', '🎭 Art & Spectacle'], ['sports', '⚽ Sports'], ['lnh', '🏒 LNH'], ['media', '🍿 Média']];
const FEED_SECTIONS = SECTIONS.filter(([k]) => k !== 'media'); // Média n'a pas de fils RSS
const SECTION_TAGS = { construction: '#construction', lnh: '#lnh #hockey', tech: '#tech', inter: '#international', business: '#business', finance: '#finance', bourse: '#bourse', arts: '#culture', sports: '#sports' };
export const DEFAULT_FEEDS = [
  { id: 'rc', cat: 'general', name: 'Radio-Canada', url: 'https://ici.radio-canada.ca/info/rss/info/a-la-une', color: '#e11d48', on: true },
  { id: 'devoir', cat: 'general', name: 'Le Devoir', url: 'https://www.ledevoir.com/rss/manchettes.xml', color: '#94a3b8', on: true },
  { id: 'presse', cat: 'general', name: 'La Presse', url: 'https://www.lapresse.ca/actualites/rss', color: '#0c4a6e', on: true },
  { id: 'tva', cat: 'general', name: 'TVA Nouvelles', url: 'https://www.tvanouvelles.ca/rss.xml', color: '#2563eb', on: true },
  { id: 'gnews', cat: 'general', name: 'Google Actualités', url: 'https://news.google.com/rss?hl=fr-CA&gl=CA&ceid=CA:fr', color: '#16a34a', on: false },
  // Tech
  { id: 'rc-techno', cat: 'tech', name: 'Radio-Canada Techno', url: 'https://ici.radio-canada.ca/info/rss/info/techno/en-continu', color: '#e11d48', on: true },
  { id: 'presse-techno', cat: 'tech', name: 'La Presse Techno', url: 'https://www.lapresse.ca/affaires/techno/rss', color: '#0c4a6e', on: true },
  { id: 'gnews-tech', cat: 'tech', name: 'Google Actualités Techno', url: 'https://news.google.com/rss/search?q=technologie&hl=fr-CA&gl=CA&ceid=CA:fr', color: '#16a34a', on: false },
  // International
  { id: 'rc-inter', cat: 'inter', name: 'Radio-Canada International', url: 'https://ici.radio-canada.ca/info/rss/info/international/en-continu', color: '#e11d48', on: true },
  { id: 'devoir-monde', cat: 'inter', name: 'Le Devoir Monde', url: 'https://www.ledevoir.com/rss/section/monde.xml', color: '#94a3b8', on: true },
  { id: 'presse-inter', cat: 'inter', name: 'La Presse International', url: 'https://www.lapresse.ca/international/rss', color: '#0c4a6e', on: true },
  // Business
  { id: 'rc-eco', cat: 'business', name: 'Radio-Canada Économie', url: 'https://ici.radio-canada.ca/info/rss/info/economie/en-continu', color: '#e11d48', on: true },
  { id: 'presse-affaires', cat: 'business', name: 'La Presse Affaires', url: 'https://www.lapresse.ca/affaires/rss', color: '#0c4a6e', on: true },
  { id: 'devoir-eco', cat: 'business', name: 'Le Devoir Économie', url: 'https://www.ledevoir.com/rss/section/economie.xml', color: '#94a3b8', on: true },
  // Construction (Québec) : l'industrie, les chantiers, et les nouvelles de la CCQ, de la RBQ et de l'APCHQ
  { id: 'gnews-construction', cat: 'construction', name: 'Google Actualités Construction', url: 'https://news.google.com/rss/search?q=%22industrie+de+la+construction%22+OR+chantier+Qu%C3%A9bec&hl=fr-CA&gl=CA&ceid=CA:fr', color: '#f59e0b', on: true },
  { id: 'gnews-ccq', cat: 'construction', name: 'Google Actualités CCQ · RBQ · APCHQ', url: 'https://news.google.com/rss/search?q=CCQ+OR+RBQ+OR+APCHQ+OR+%22Commission+de+la+construction%22&hl=fr-CA&gl=CA&ceid=CA:fr', color: '#16a34a', on: true },
  // Finance (finances personnelles, placements)
  { id: 'jdm-argent', cat: 'finance', name: 'Journal de Montréal Argent', url: 'https://www.journaldemontreal.com/argent/rss.xml', color: '#f97316', on: true },
  { id: 'presse-finances', cat: 'finance', name: 'La Presse Finances personnelles', url: 'https://www.lapresse.ca/affaires/finances-personnelles/rss', color: '#0c4a6e', on: true },
  { id: 'gnews-finance', cat: 'finance', name: 'Google Actualités Bourse', url: 'https://news.google.com/rss/search?q=bourse+OR+placements&hl=fr-CA&gl=CA&ceid=CA:fr', color: '#16a34a', on: false },
  // Bourse (marchés)
  { id: 'gnews-bourse', cat: 'bourse', name: 'Google Actualités Marchés', url: 'https://news.google.com/rss/search?q=bourse+OR+TSX+OR+%22Wall+Street%22+OR+%22march%C3%A9s+boursiers%22&hl=fr-CA&gl=CA&ceid=CA:fr', color: '#16a34a', on: true },
  { id: 'presse-marches', cat: 'bourse', name: 'La Presse Marchés', url: 'https://www.lapresse.ca/affaires/marches/rss', color: '#0c4a6e', on: true },
  { id: 'yahoo-fin', cat: 'bourse', name: 'Yahoo Finance (anglais)', url: 'https://finance.yahoo.com/news/rssindex', color: '#7c3aed', on: true },
  { id: 'cnbc-markets', cat: 'bourse', name: 'CNBC Markets (anglais)', url: 'https://www.cnbc.com/id/20910258/device/rss/rss.html', color: '#0ea5e9', on: false },
  // Art & Spectacle
  { id: 'rc-culture', cat: 'arts', name: 'Radio-Canada Culture', url: 'https://ici.radio-canada.ca/info/rss/culture/en-continu', color: '#e11d48', on: true },
  { id: 'devoir-culture', cat: 'arts', name: 'Le Devoir Culture', url: 'https://www.ledevoir.com/rss/section/culture.xml', color: '#94a3b8', on: true },
  { id: 'presse-arts', cat: 'arts', name: 'La Presse Arts', url: 'https://www.lapresse.ca/arts/rss', color: '#0c4a6e', on: true },
  { id: 'jdm-spectacles', cat: 'arts', name: 'Journal de Montréal Spectacles', url: 'https://www.journaldemontreal.com/spectacles/rss.xml', color: '#f97316', on: false },
  // Sports
  { id: 'rc-sports', cat: 'sports', name: 'Radio-Canada Sports', url: 'https://ici.radio-canada.ca/info/rss/sports/en-continu', color: '#e11d48', on: true },
  { id: 'presse-sports', cat: 'sports', name: 'La Presse Sports', url: 'https://www.lapresse.ca/sports/rss', color: '#0c4a6e', on: true },
  { id: 'jdm-sports', cat: 'sports', name: 'Journal de Montréal Sports', url: 'https://www.journaldemontreal.com/sports/rss.xml', color: '#f97316', on: true },
  // Nouvelles de la LNH (hockey)
  { id: 'rc-hockey', cat: 'lnh', name: 'Radio-Canada Hockey', url: 'https://ici.radio-canada.ca/info/rss/sports/hockey', color: '#e11d48', on: true },
  { id: 'presse-hockey', cat: 'lnh', name: 'La Presse Hockey', url: 'https://www.lapresse.ca/sports/hockey/rss', color: '#0c4a6e', on: true },
  { id: 'jdm-hockey', cat: 'lnh', name: 'Journal de Montréal Hockey', url: 'https://www.journaldemontreal.com/sports/hockey/rss.xml', color: '#f97316', on: true },
  { id: 'gnews-lnh', cat: 'lnh', name: 'Google Actualités LNH', url: 'https://news.google.com/rss/search?q=LNH&hl=fr-CA&gl=CA&ceid=CA:fr', color: '#16a34a', on: false },
  { id: 'espn-nhl', cat: 'lnh', name: 'ESPN NHL (anglais)', url: 'https://www.espn.com/espn/rss/nhl/news', color: '#dc2626', on: false },
];
const TTL = 20 * 60_000;
const CONVERTER = 'https://api.rss2json.com/v1/api.json?rss_url=';

export async function feeds() {
  const saved = (await db.get('settings', 'newsFeeds')) || [];
  const byId = Object.fromEntries(saved.map((f) => [f.id, f]));
  // Sources par défaut (avec ton choix activé/désactivé) puis tes sources ajoutées
  return [...DEFAULT_FEEDS.map((f) => ({ ...f, ...(byId[f.id] || {}), cat: f.cat })), ...saved.filter((f) => f.custom).map((f) => ({ cat: 'general', ...f }))];
}
const saveFeeds = (list) => db.put('settings', list.map(({ id, cat, name, url, color, on, custom }) => ({ id, cat, name, url, color, on, custom })), 'newsFeeds');

const strip = (html = '') => {
  const d = document.createElement('div');
  d.innerHTML = html;
  return (d.textContent || '').replace(/\s+/g, ' ').trim();
};
const firstImg = (html = '') => html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] || '';

function parseXML(text, feed) {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  const items = [...doc.querySelectorAll('item, entry')];
  return items.map((it) => {
    const get = (sel) => it.querySelector(sel)?.textContent?.trim() || '';
    const link = get('link') || it.querySelector('link')?.getAttribute('href') || '';
    const desc = get('description') || get('summary') || get('content');
    const img = it.querySelector('enclosure[type^="image"]')?.getAttribute('url')
      || [...it.getElementsByTagNameNS('*', 'content')].find((m) => m.getAttribute('url'))?.getAttribute('url')
      || [...it.getElementsByTagNameNS('*', 'thumbnail')][0]?.getAttribute('url') || firstImg(desc);
    return { title: strip(get('title')), link, date: Date.parse(get('pubDate') || get('published') || get('updated')) || 0, text: strip(desc).slice(0, 260), img, src: feed.id };
  });
}

// Sources qui refusent la lecture directe : on va directement au convertisseur (pas d'erreur inutile)
const NEEDS_PROXY = new Set(['devoir', 'presse', 'tva', 'gnews', 'presse-hockey', 'jdm-hockey', 'gnews-lnh',
  'presse-techno', 'gnews-tech', 'devoir-monde', 'presse-inter', 'presse-affaires', 'devoir-eco', 'jdm-argent', 'presse-finances',
  'gnews-finance', 'gnews-bourse', 'presse-marches', 'yahoo-fin', 'cnbc-markets', 'devoir-culture', 'presse-arts', 'jdm-spectacles', 'presse-sports', 'jdm-sports']);
const blocked = new Set(); // sources ajoutées qui ont refusé (pour la session)
async function fetchFeed(feed) {
  // 1) Lecture directe (si le site le permet)
  if (!NEEDS_PROXY.has(feed.id) && !blocked.has(feed.url)) {
    try {
      const r = await fetch(feed.url, { cache: 'no-store' });
      if (r.ok) {
        const items = parseXML(await r.text(), feed);
        if (items.length) return items;
      }
    } catch { blocked.add(feed.url); /* le site bloque la lecture directe : convertisseur */ }
  }
  // 2) Convertisseur RSS -> JSON
  const r = await fetch(CONVERTER + encodeURIComponent(feed.url));
  const d = await r.json();
  if (d.status !== 'ok') {
    // 3) Le convertisseur refuse (trop de nouveaux fils d'un coup) : on lit le fil tel quel par allorigins.win
    try {
      const x = await fetch('https://api.allorigins.win/raw?url=' + encodeURIComponent(feed.url), { signal: AbortSignal.timeout?.(15_000) });
      if (x.ok) { const items = parseXML(await x.text(), feed); if (items.length) return items; }
    } catch { /* on garde l'erreur du convertisseur */ }
    throw new Error(d.message || 'fil illisible');
  }
  return (d.items || []).map((x) => ({
    title: strip(x.title), link: x.link, date: Date.parse((x.pubDate || '').replace(' ', 'T')) || 0,
    text: strip(x.description).slice(0, 260), img: x.thumbnail || x.enclosure?.link || firstImg(x.description), src: feed.id,
  }));
}

/* ---------- Google Actualités : son fil n'a pas d'images ----------
   Le titre finit par « - Nom du journal ». On sépare le journal, on reprend la photo du même article
   s'il est dans une autre source (La Presse, TVA…), sinon on affiche le logo du journal. */
const PUBS = {
  'tva nouvelles': 'tvanouvelles.ca', 'la presse': 'lapresse.ca', 'le devoir': 'ledevoir.com', 'radio-canada': 'ici.radio-canada.ca',
  'radio-canada.ca': 'ici.radio-canada.ca', 'ici radio-canada': 'ici.radio-canada.ca', 'le journal de montréal': 'journaldemontreal.com',
  'journal de montréal': 'journaldemontreal.com', 'le journal de québec': 'journaldequebec.com', 'journal de québec': 'journaldequebec.com',
  'le soleil': 'lesoleil.com', 'le droit': 'ledroit.com', 'la tribune': 'latribune.ca', 'le nouvelliste': 'lenouvelliste.ca',
  'le quotidien': 'lequotidien.com', 'la voix de l\'est': 'lavoixdelest.ca', 'noovo info': 'noovo.info', 'noovo': 'noovo.info',
  '98.5 montréal': 'qub.ca', 'qub': 'qub.ca', 'métro': 'journalmetro.com', 'l\'actualité': 'lactualite.com', 'les affaires': 'lesaffaires.com',
  'rds': 'rds.ca', 'rds.ca': 'rds.ca', 'tva sports': 'tvasports.ca', 'narcity québec': 'narcity.com', 'narcity': 'narcity.com',
  'cbc': 'cbc.ca', 'cbc news': 'cbc.ca', 'ctv news': 'ctvnews.ca', 'global news': 'globalnews.ca', 'montreal gazette': 'montrealgazette.com',
  'the globe and mail': 'theglobeandmail.com', 'cnn': 'cnn.com', 'bbc': 'bbc.com', 'reuters': 'reuters.com', 'le monde': 'lemonde.fr',
  'le figaro': 'lefigaro.fr', 'france 24': 'france24.com', 'tvanouvelles.ca': 'tvanouvelles.ca', 'lapresse.ca': 'lapresse.ca',
};
const normTitle = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
async function enrichGoogle(items) {
  const g = items.filter((x) => /^gnews/.test(x.src) && !x.img);
  if (!g.length) return;
  // Photos connues : titres de cette section et des autres sections déjà chargées
  const pool = [...items];
  for (const k of ['news', ...SECTIONS.map(([s]) => 'news-' + s)]) pool.push(...((await db.get('cache', k))?.items || []));
  const byTitle = pool.filter((x) => x.img && !/^gnews/.test(x.src)).map((x) => [normTitle(x.title), x.img]);
  for (const x of g) {
    const m = x.title.match(/^(.*\S)\s+[-–—|]\s+([^-–—|]{2,60})$/);
    if (m) { x.title = m[1]; x.pub = m[2].trim(); }
    const t = normTitle(x.title);
    const hit = t.length > 20 && byTitle.find(([o]) => o === t || (o.length > 20 && (o.startsWith(t.slice(0, 45)) || t.startsWith(o.slice(0, 45)))));
    if (hit) { x.img = hit[1]; continue; }
    const dom = PUBS[(x.pub || '').toLowerCase()];
    if (dom) x.logo = `https://www.google.com/s2/favicons?domain=${dom}&sz=128`;
  }
}

/** Tous les titres des sources activées (cache 20 min, ou force = true). */
export async function load(force = false, cat = 'general') {
  const list = (await feeds()).filter((f) => f.on && f.cat === cat);
  const ckey = cat === 'general' ? 'news' : 'news-' + cat;
  const cache = (await db.get('cache', ckey)) || { at: 0, items: [], errors: [], key: '' };
  const key = list.map((f) => f.id + f.url).join('|');
  // Une source a échoué (souvent : trop de fils convertis d'un coup) : on réessaie après 2 min au lieu de 20
  const ttl = cache.errors?.length ? 2 * 60_000 : TTL;
  if (!force && cache.key === key && Date.now() - cache.at < ttl && cache.items.length) {
    if (cache.items.some((x) => /^gnews/.test(x.src) && !x.img && !x.logo && !x.pub)) await enrichGoogle(cache.items).catch(() => {}); // titres gardés avant cette version
    return cache;
  }
  const errors = [];
  const results = await Promise.all(list.map((f) => fetchFeed(f).catch((e) => { errors.push(`${f.name} : ${e.message}`); return []; })));
  const seen = new Set();
  const items = results.flat().filter((x) => x.title && x.link && !seen.has(x.title) && seen.add(x.title)).sort((a, b) => b.date - a.date).slice(0, 120);
  await enrichGoogle(items).catch(() => {});
  const out = { at: Date.now(), items, errors, key };
  if (items.length) await db.put('cache', out, ckey);
  else if (cache.items.length) return { ...cache, errors }; // hors ligne : on garde les derniers titres
  return out;
}

const ago = (t) => {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'à l’instant';
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  return U.fmtShort(new Date(t));
};

/** Garde un article dans le Cerveau (note « Ressource » à classer). */
async function saveToBrain(it, feed) {
  const notes = await brain.allNotes();
  if (notes.some((n) => (n.body || '').includes(it.link))) return false;
  const n = await brain.createNote({ title: it.title.slice(0, 80), body: `🔗 ${it.link}\n${feed?.name || ''}${it.date ? ' · ' + U.fmtShort(new Date(it.date)) : ''}\n\n${it.text ? '> ' + it.text : ''}\n\n#actualite${SECTION_TAGS[feed?.cat] ? ' ' + SECTION_TAGS[feed.cat] : ''}`, type: 'ressource', inbox: true });
  // Image et titre complet de l'article : la carte du Cerveau les affiche (au lieu du lien)
  n.source = { kind: 'news', url: it.link, img: /^https:\/\//.test(it.img || '') ? it.img : '', title: it.title.slice(0, 300) };
  await brain.saveNote(n, { touch: false });
  return true;
}

/** Articles déjà gardés avant que l'image soit enregistrée : on la retrouve dans les titres en cache. */
export async function recoverImages(notes) {
  const todo = notes.filter((n) => !n.source && (n.tags || []).includes('actualite'));
  if (!todo.length) return 0;
  const caches = await Promise.all(['news', 'news-lnh'].map((k) => db.get('cache', k).catch(() => null)));
  const byLink = new Map();
  for (const c of caches) for (const it of c?.items || []) byLink.set(it.link, it);
  let fixed = 0;
  for (const n of todo) {
    const link = (n.body || '').match(/https?:\/\/\S+/)?.[0];
    const it = link && byLink.get(link);
    if (!it?.img) continue;
    n.source = { kind: 'news', url: link, img: it.img, title: it.title.slice(0, 300) };
    await brain.saveNote(n, { touch: false });
    fixed++;
  }
  return fixed;
}

/** Liens d'articles déjà gardés dans le Cerveau. */
async function savedLinks() {
  const out = new Set();
  for (const n of await brain.allNotes()) for (const m of (n.body || '').matchAll(/https?:\/\/\S+/g)) out.add(m[0]);
  return out;
}
const saveBtn = (x, saved, mini = false) => saved.has(x.link)
  ? `<button class="nw-save done" disabled title="Déjà dans ton Cerveau">✓${mini ? '' : ' Dans le Cerveau'}</button>`
  : `<button class="nw-save" data-save="${esc(x.link)}" title="Ajouter cet article au Cerveau (note Ressource, à classer)">🧠${mini ? '' : ' Au Cerveau'}</button>`;
function bindSave(root, items, byId, toast) {
  root.querySelectorAll('[data-save]').forEach((b) => (b.onclick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const it = items.find((x) => x.link === b.dataset.save);
    if (!it) return;
    b.disabled = true;
    const ok = await saveToBrain(it, byId[it.src]);
    b.classList.add('done');
    b.textContent = b.textContent.includes('Cerveau') ? '✓ Dans le Cerveau' : '✓';
    toast(ok ? '🧠 Article ajouté au Cerveau (dans « À classer »)' : 'Déjà dans ton Cerveau');
  }));
}

let filter = 'all';
let section = 'general'; // onglet ouvert : Actualités ou LNH
let lnhView = 'habs'; // dans LNH : 'habs' (Canadiens de Montréal) ou 'all' (toute la LNH)

/** LNH › Canadiens : résultat, classement, stats (ESPN) et articles de tes sources LNH sur le Canadien. */
/* ---------- Média : top 10 films, séries et documentaires (palmarès iTunes Canada, sans clé) ---------- */
const MEDIA = [
  ['films', '🎬 Films', 'https://itunes.apple.com/ca/rss/topmovies/limit=10/l=fr/json'],
  ['series', '📺 Séries', 'https://itunes.apple.com/ca/rss/toptvseasons/limit=10/l=fr/json'],
  ['docs', '🎞 Documentaires', 'https://itunes.apple.com/ca/rss/topmovies/limit=10/genre=4405/l=fr/json'],
];
const MEDIA_TTL = 6 * 3600_000;

/* ---------- Où regarder (Canada) : JustWatch ----------
   Recherche publique de JustWatch (sans clé) : on ne lui envoie que le titre. Pour chaque titre :
   les services où il est inclus (abonnement ou gratuit) et, sinon, où le louer ou l'acheter. */
const JW = 'https://apis.justwatch.com/graphql';
const JW_Q = `query S($q:String!){ popularTitles(country:CA, first:5, filter:{searchQuery:$q}){ edges{ node{ objectType
  content(country:CA, language:"fr"){ title originalReleaseYear fullPath }
  offers(country:CA, platform:WEB){ monetizationType package{ clearName } standardWebURL } } } } }`;
const cleanTitle = (t) => t.replace(/,?\s*(Season|Saison)\s*\d+.*$/i, '').replace(/,?\s*The Complete (Collection|Series)$/i, '').replace(/\s*\(\d{4}\)\s*$/, '').trim();
// Un seul nom par service : « Netflix Standard with Ads », « Paramount+ Amazon Channel »… -> Netflix, Paramount+
function svcName(raw) {
  let s = raw.replace(/\s+(Amazon|Apple TV|Roku Premium) Channel$/i, '')
    .replace(/\s+(Standard|Basic)?\s*with Ads$/i, '').replace(/\s+(Premium|Standard|Basic|Essential)$/i, '').trim();
  if (/^Paramount\s*(\+|Plus)/i.test(s)) s = 'Paramount+';
  if (/^Amazon Prime Video/i.test(s)) s = 'Prime Video';
  if (/^Disney\s*(\+|Plus)/i.test(s)) s = 'Disney+';
  if (/^Apple TV\s*(\+|Plus)$/i.test(s)) s = 'Apple TV+';
  if (/^JustWatch TV/i.test(s)) return ''; // la chaîne maison de JustWatch : pas un vrai service
  return s;
}

async function whereToWatch(x, show) {
  const res = await fetch(JW, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: JW_Q, variables: { q: cleanTitle(x.title) } }) });
  const nodes = ((await res.json())?.data?.popularTitles?.edges || []).map((e) => e.node).filter((n) => n.objectType === (show ? 'SHOW' : 'MOVIE'));
  const y = Number(x.year) || 0;
  const n = (!show && y && nodes.find((m) => Math.abs((m.content?.originalReleaseYear || 0) - y) <= 1)) || nodes[0];
  if (!n) return null;
  const pick = (types) => {
    const seen = new Map();
    for (const o of n.offers || []) {
      if (!types.includes(o.monetizationType)) continue;
      const name = svcName(o.package?.clearName || '');
      if (name && !seen.has(name)) seen.set(name, o.standardWebURL || '');
    }
    return [...seen].slice(0, 4).map(([name, url]) => ({ name, url }));
  };
  return { stream: pick(['FLATRATE', 'FREE', 'ADS']), rent: pick(['RENT', 'BUY']), jw: n.content?.fullPath ? 'https://www.justwatch.com' + n.content.fullPath : '' };
}
async function addWhere(lists) {
  const jobs = [];
  for (const [k, list] of Object.entries(lists)) for (const x of list) jobs.push([x, k === 'series']);
  // 4 recherches à la fois
  for (let i = 0; i < jobs.length; i += 4) {
    await Promise.all(jobs.slice(i, i + 4).map(async ([x, show]) => { try { x.where = await whereToWatch(x, show); } catch { /* ignore */ } }));
  }
}
async function loadMedia(force) {
  const cache = await db.get('cache', 'media');
  if (!force && cache?.v === 2 && Date.now() - cache.at < MEDIA_TTL) return cache; // v2 : avec « où regarder »
  const lists = {};
  await Promise.all(MEDIA.map(async ([k, , url]) => {
    try {
      const d = await (await fetch(url)).json();
      lists[k] = [].concat(d.feed?.entry || []).slice(0, 10).map((e) => ({
        title: e['im:name']?.label || '',
        by: e['im:artist']?.label || '',
        genre: e.category?.attributes?.label || '',
        year: (e['im:releaseDate']?.label || '').slice(0, 4),
        img: ([].concat(e['im:image'] || []).pop()?.label || '').replace(/\/\d+x\d+bb\./, '/300x450bb.'),
        link: e.link?.attributes?.href || [].concat(e.link || [])[0]?.attributes?.href || '',
        text: (e.summary?.label || '').slice(0, 300),
      })).filter((x) => x.title);
    } catch { lists[k] = cache?.lists?.[k] || []; }
  }));
  await addWhere(lists).catch(() => {});
  const out = { v: 2, at: Date.now(), lists };
  if (Object.values(lists).some((l) => l.length)) await db.put('cache', out, 'media');
  return out;
}
// Pastilles « où regarder » : services inclus (abonnement / gratuit), sinon location ou achat
function whereHTML(w) {
  if (!w) return '';
  const chip = (s, cls) => `<a class="md-svc ${cls}" href="${esc(s.url || w.jw || '#')}" target="_blank" rel="noopener">${esc(s.name)}</a>`;
  if (w.stream.length) return `<span class="md-where" title="Inclus dans l’abonnement (ou gratuit)">📺 ${w.stream.map((s) => chip(s, 'inc')).join('')}</span>`;
  if (w.rent.length) return `<span class="md-where" title="Pas inclus dans un abonnement : location ou achat">💳 ${w.rent.slice(0, 3).map((s) => chip(s, 'rent')).join('')}</span>`;
  return w.jw ? `<a class="md-where md-none" href="${esc(w.jw)}" target="_blank" rel="noopener">Pas encore en streaming au Canada</a>` : '';
}

async function drawMedia(view, force) {
  const $ = (s) => view.querySelector(s);
  $('#nw-filters').innerHTML = '';
  let data;
  try { data = await loadMedia(force); } catch { data = null; }
  if (!data || !Object.values(data.lists).some((l) => l.length)) {
    $('#nw-list').innerHTML = '<div class="card empty-card"><p>Palmarès indisponible pour l’instant (connexion ?).</p></div>';
    return;
  }
  const trailer = (x) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(`${x.title.replace(/,? (Season|Saison) \d+.*$/i, '')} bande annonce`);
  $('#nw-list').innerHTML = `<div class="md-cols">${MEDIA.map(([k, label]) => `<section class="card md-col">
      <div class="card-head"><h2>${label}</h2><span class="muted">Top 10</span></div>
      <ol class="md-list">${(data.lists[k] || []).map((x, i) => `<li class="md-item" title="${esc(x.text)}">
        <span class="md-rank">${i + 1}</span>
        ${x.img ? `<img class="md-poster" src="${esc(x.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="md-poster"></span>'}
        <span class="md-info"><a class="md-title" href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.title)}</a>
          <small class="muted">${esc([x.genre, x.year].filter(Boolean).join(' · '))}</small>
          ${whereHTML(x.where)}
          <a class="md-trailer" href="${esc(trailer(x))}" target="_blank" rel="noopener">▶ Bande-annonce</a></span>
      </li>`).join('') || '<li class="empty-sm">Indisponible.</li>'}</ol></section>`).join('')}</div>
    <p class="hint muted">Palmarès des achats et locations sur iTunes Canada · mis à jour ${ago(data.at)}.</p>`;
}

async function drawHabs(view, force, toast, byId) {
  const list = view.querySelector('#nw-list');
  view.querySelector('#nw-filters').innerHTML = '';
  let d;
  try { d = await habs.load(force); } catch {
    list.innerHTML = '<div class="card empty-card"><p>Impossible de charger les données du Canadien (connexion ?).</p></div>';
  }
  const news = await load(false, 'lnh').catch(() => ({ items: [] }));
  const items = news.items.filter(habs.isHabs).slice(0, 12);
  if (!d) return;
  list.innerHTML = habs.render(d, items);
  const saved = await savedLinks();
  const box = view.querySelector('#habs-news');
  if (items.length) box.innerHTML = `<div class="habs-news-list">${items.map((x) => `<article class="habs-art">
      ${x.img ? `<a class="nw-img" href="${esc(x.link)}" target="_blank" rel="noopener"><img src="${esc(x.img)}" alt="" loading="lazy" referrerpolicy="no-referrer"></a>` : ''}
      <div><p class="nw-meta"><i class="nw-dot" style="--c:${esc(byId[x.src]?.color || '#888')}"></i>${esc(byId[x.src]?.name || '')} · ${ago(x.date)}</p>
      <a class="nw-title" href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.title)}</a>${saveBtn(x, saved, true)}</div></article>`).join('')}</div>`;
  bindSave(view, items, byId, toast);
}
export async function renderPage(ctx, force = false) {
  const { view, toast, modal } = ctx;
  const fl = (await feeds()).filter((f) => f.cat === section);
  const byId = Object.fromEntries(fl.map((f) => [f.id, f]));
  let shown = 23; // 1 à la une + 23 titres, puis « Voir plus »
  view.innerHTML = `
    <header class="page-head">
      <div><p class="eyebrow">Ce qui se passe</p><h1>${section === 'lnh' ? (lnhView === 'habs' ? '🏒 Canadiens de Montréal' : '🏒 Nouvelles LNH')
        : section === 'general' ? 'Actualités' : esc(SECTIONS.find(([k]) => k === section)?.[1] || 'Actualités')}</h1></div>
      <div class="head-actions">
        <button class="btn" id="nw-src">⚙ Sources</button><button class="btn" id="nw-ref">↻ Actualiser</button>
      </div>
    </header>
    <div class="seg nw-tabs" role="tablist" aria-label="Sections des actualités">${SECTIONS.map(([k, l]) => `<button role="tab" data-sec="${k}" class="${section === k ? 'on' : ''}" aria-selected="${section === k}">${l}</button>`).join('')}</div>
    ${section === 'lnh' ? `<div class="seg lnh-tabs" role="tablist" aria-label="LNH">
      <button role="tab" data-lv="habs" class="${lnhView === 'habs' ? 'on' : ''}" aria-selected="${lnhView === 'habs'}"><img src="https://a.espncdn.com/i/teamlogos/nhl/500/mtl.png" alt="" referrerpolicy="no-referrer"> Canadiens</button>
      <button role="tab" data-lv="all" class="${lnhView === 'all' ? 'on' : ''}" aria-selected="${lnhView === 'all'}">Toute la LNH</button></div>` : ''}
    ${section === 'bourse' ? '<section class="card sk-panel" id="sk-panel"></section>' : ''}
    <div class="nw-filters filters" id="nw-filters"></div>
    <div id="nw-list"><div class="card empty-card"><p>Chargement des titres…</p></div></div>`;
  const draw = async (f) => {
    if (section === 'lnh' && lnhView === 'habs') return drawHabs(view, f, toast, byId);
    if (section === 'media') return drawMedia(view, f);
    const data = await load(f, section);
    const counts = {};
    data.items.forEach((x) => (counts[x.src] = (counts[x.src] || 0) + 1));
    if (filter !== 'all' && !counts[filter]) filter = 'all';
    $('#nw-filters').innerHTML = `<button class="chip-btn ${filter === 'all' ? 'on' : ''}" data-nf="all">Toutes <small>${data.items.length}</small></button>`
      + fl.filter((x) => x.on && counts[x.id]).map((x) => `<button class="chip-btn ${filter === x.id ? 'on' : ''}" data-nf="${x.id}"><i class="nw-dot" style="--c:${esc(x.color)}"></i>${esc(x.name)} <small>${counts[x.id]}</small></button>`).join('')
      + `<span class="muted nw-at">Mis à jour ${ago(data.at)}</span>`;
    const items = data.items.filter((x) => filter === 'all' || x.src === filter);
    const saved = await savedLinks();
    const [top, ...rest] = items;
    const card = (x, big = false) => `<article class="card nw-item ${big ? 'nw-top' : ''}">
        ${x.img ? `<a class="nw-img" href="${esc(x.link)}" target="_blank" rel="noopener"><img src="${esc(x.img)}" alt="" loading="lazy" referrerpolicy="no-referrer"></a>`
          : x.logo || x.pub ? `<a class="nw-img nw-logo" href="${esc(x.link)}" target="_blank" rel="noopener" aria-label="${esc(x.pub || '')}">${x.logo ? `<img src="${esc(x.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" onload="if(this.naturalWidth<48)this.classList.add('sm')">` : ''}<span>${esc(x.pub || '')}</span></a>` : ''}
        <div class="nw-body">
          <p class="nw-meta"><i class="nw-dot" style="--c:${esc(byId[x.src]?.color || '#888')}"></i>${esc(byId[x.src]?.name || '')}${x.pub ? ` · <b>${esc(x.pub)}</b>` : ''} · ${ago(x.date)}</p>
          <a class="nw-title" href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.title)}</a>
          ${x.text && big ? `<p class="nw-text">${esc(x.text)}</p>` : ''}
          ${saveBtn(x, saved)}
        </div>
      </article>`;
    $('#nw-list').innerHTML = items.length
      ? `${card(top, true)}<div class="nw-grid">${rest.slice(0, shown).map((x) => card(x)).join('')}</div>
        ${rest.length > shown ? `<p class="nw-more"><button class="btn" id="nw-more">Voir plus de titres (${rest.length - shown})</button></p>` : ''}`
      : `<div class="card empty-card"><p>${data.errors.length ? 'Impossible de charger les actualités (connexion ?).' : 'Aucune source activée : choisis-en dans ⚙ Sources.'}</p></div>`;
    if (data.errors.length && items.length) $('#nw-list').insertAdjacentHTML('beforeend', `<p class="hint muted">Non chargé : ${data.errors.map(esc).join(' · ')}</p>`);
    $$('[data-nf]').forEach((b) => (b.onclick = () => { filter = b.dataset.nf; shown = 23; draw(false); }));
    bindSave(view, data.items, byId, toast);
    $('#nw-more')?.addEventListener('click', () => { shown += 24; draw(false); });
  };
  const $ = (s) => view.querySelector(s), $$ = (s) => [...view.querySelectorAll(s)];
  $('#nw-ref').onclick = () => { if (section === 'bourse') stocks.drawPanel($('#sk-panel'), { modal, toast }, true); $('#nw-list').innerHTML = '<div class="card empty-card"><p>Actualisation…</p></div>'; draw(true); };
  $('#nw-src').onclick = () => sourcesModal(modal, toast, () => renderPage(ctx, true));
  $$('[data-sec]').forEach((b) => (b.onclick = () => { if (section === b.dataset.sec) return; section = b.dataset.sec; filter = 'all'; renderPage(ctx); }));
  $$('[data-lv]').forEach((b) => (b.onclick = () => { if (lnhView === b.dataset.lv) return; lnhView = b.dataset.lv; filter = 'all'; renderPage(ctx); }));
  draw(force);
  if (section === 'bourse') stocks.drawPanel($('#sk-panel'), { modal, toast }, force);
}

function sourcesModal(modal, toast, onDone) {
  modal('<h2>Sources d’actualités</h2><div id="nw-srcs"></div>', async (m, close) => {
    let list = await feeds();
    const draw = () => {
      const row = (f, i) => `<label class="check-line nw-src"><input type="checkbox" data-i="${i}" ${f.on ? 'checked' : ''}><i class="nw-dot" style="--c:${esc(f.color)}"></i><span>${esc(f.name)}</span>${f.custom ? `<button type="button" class="btn sm" data-rm="${i}" aria-label="Retirer">×</button>` : ''}</label>`;
      m.querySelector('#nw-srcs').innerHTML = FEED_SECTIONS.map(([k, l]) => `<h3 class="nw-src-h">${l}</h3><div class="nw-src-list">${list.map((f, i) => (f.cat === k ? row(f, i) : '')).join('')}</div>`).join('') + `
        <form class="nw-add" id="nw-add"><input name="name" placeholder="Nom (ex. Le Soleil)" required autocomplete="off"><input name="url" placeholder="Adresse du fil RSS (https://…)" required autocomplete="off" spellcheck="false">
          <select name="cat" aria-label="Section">${FEED_SECTIONS.map(([k, l]) => `<option value="${k}" ${k === section ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="btn">Ajouter</button></form>
        <p class="hint muted">Astuce : la plupart des journaux ont un fil RSS (cherche « RSS » au bas de leur site).</p>
        <div class="modal-actions"><button class="btn primary" id="nw-ok">Enregistrer</button></div>`;
      m.querySelectorAll('[data-i]').forEach((c) => (c.onchange = () => { list[c.dataset.i].on = c.checked; }));
      m.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = (e) => { e.preventDefault(); list.splice(Number(b.dataset.rm), 1); draw(); }));
      m.querySelector('#nw-add').onsubmit = (e) => {
        e.preventDefault();
        let url = e.target.url.value.trim();
        if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
        list.push({ id: U.uid(), cat: e.target.cat.value, name: e.target.name.value.trim(), url, color: '#a855f7', on: true, custom: true });
        draw();
      };
      m.querySelector('#nw-ok').onclick = async () => { await saveFeeds(list); close(); toast('Sources enregistrées'); onDone(); };
    };
    draw();
  });
}

/** Petite carte « À la une » pour la page Aujourd'hui (3 titres). */
export async function todayCard(el, toast = () => {}) {
  if (!el) return;
  try {
    const data = await load();
    const fl = Object.fromEntries((await feeds()).map((f) => [f.id, f]));
    const saved = await savedLinks();
    el.innerHTML = `<div class="card-head"><h2>📰 À la une</h2><a href="#/news">Tout voir →</a></div>
      ${data.items.slice(0, 4).map((x) => `<div class="nw-mini-row"><a class="nw-mini" href="${esc(x.link)}" target="_blank" rel="noopener"><b>${esc(x.title)}</b><small class="muted">${esc(fl[x.src]?.name || '')} · ${ago(x.date)}</small></a>${saveBtn(x, saved, true)}</div>`).join('')
      || '<p class="empty-sm">Actualités indisponibles pour l’instant.</p>'}`;
    bindSave(el, data.items, fl, toast);
  } catch { el.innerHTML = '<div class="card-head"><h2>📰 À la une</h2><a href="#/news">Ouvrir →</a></div><p class="empty-sm">Actualités indisponibles hors ligne.</p>'; }
}
