// Talon de paie (« Rapport de paye » en PDF) : lu directement dans le navigateur, sans librairie ni service externe.
// On décompresse le contenu du PDF (FlateDecode), on relève chaque texte avec sa position, puis on reconnaît
// les lignes : libellé à gauche, montant de la période (colonne du milieu) et cumul de l'année (colonne de droite).
// Gardé dans le réglage synchronisé « paystubs » (jamais dans le code) :
//   { id, payDate, from, to, gross, deductions, net, hours, incomes: [{ label, amount }], cuts: [{ label, amount }], file, at }

import { db } from './db.js';
import * as U from './util.js';

export const KEY = 'paystubs';
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export async function list() { return ((await db.get('settings', KEY)) || []).filter((p) => !p.del).sort((a, b) => b.payDate.localeCompare(a.payDate)); }
async function save(all) { await db.put('settings', all, KEY); }

/** Le talon dont la paie tombe dans la semaine [ws, we[ (dates AAAA-MM-JJ). */
export async function forWeek(ws, we) { return (await list()).find((p) => p.payDate >= ws && p.payDate < we) || null; }

export async function remove(id) {
  const all = (await db.get('settings', KEY)) || [];
  await save(all.filter((p) => p.id !== id));
}

/* ---------- Lecture du PDF ---------- */
const latin1 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return s; };

async function inflate(bytes) {
  // Les flux FlateDecode sont au format zlib : DecompressionStream('deflate') les lit tels quels
  const ds = new DecompressionStream('deflate');
  const out = new Response(new Blob([bytes]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}

/** Textes de la page avec leur position : [{ x, y, s }] */
async function textItems(buf) {
  const bytes = new Uint8Array(buf);
  const raw = latin1(bytes);
  if (!raw.startsWith('%PDF')) throw new Error('Ce fichier n’est pas un PDF.');
  const win = new TextDecoder('windows-1252');
  const items = [];
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(raw))) {
    const start = m.index + m[0].length;
    const end = raw.indexOf('endstream', start);
    if (end < 0) break;
    const dict = raw.slice(Math.max(0, m.index - 300), m.index);
    // Longueur exacte du flux (/Length) : le saut de ligne avant « endstream » ferait échouer la décompression
    const own = dict.slice(dict.lastIndexOf('<<'));
    const len = Number(own.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/)?.[1]);
    let data = bytes.subarray(start, len && start + len <= end ? start + len : end);
    if (/\/FlateDecode/.test(own)) {
      try { data = await inflate(data); } catch { continue; }
    }
    const t = win.decode(data);
    // « 1 0 0 1 x y Tm … (texte) Tj »
    for (const k of t.matchAll(/1 0 0 1 ([\d.]+) ([\d.]+) Tm[^()]*?\(((?:\\.|[^\\)])*)\)\s*Tj/g)) {
      const s = k[3].replace(/\\([()\\])/g, '$1').trim();
      if (s) items.push({ x: Number(k[1]), y: Number(k[2]), s });
    }
    re.lastIndex = end + 9; // après « endstream »
  }
  return items;
}

const num = (s) => { const v = Number(String(s).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(v) ? v : null; };
const isAmount = (s) => /^-?\d[\d ]*[.,]\d{2}$/.test(s.trim());
function frDate(s) {
  const m = String(s).toLowerCase().match(/(\d{1,2})\s+([a-zéû]+)\s+(\d{4})/);
  if (!m) return '';
  const mo = MONTHS.indexOf(m[2]);
  return mo < 0 ? '' : U.iso(new Date(Number(m[3]), mo, Number(m[1])));
}

/** Reconnaît le « Rapport de paye » : revenus, retenues, brut, net, période. */
export async function parse(buf, fileName = '') {
  const items = await textItems(buf);
  if (!items.length) throw new Error('Aucun texte lisible dans ce PDF.');
  const near = (y, test, dy = 2.5) => items.filter((i) => Math.abs(i.y - y) <= dy && test(i));
  const label = (re) => items.find((i) => i.x < 40 && re.test(i.s));
  // Montant de la période : colonne du milieu (entre les libellés et le cumul de l'année, à droite)
  const amountOf = (lab) => { if (!lab) return null; const a = near(lab.y, (i) => i.x > 150 && i.x < 380 && isAmount(i.s)).sort((p, q) => p.x - q.x)[0]; return a ? num(a.s) : null; };
  const rev = label(/^REVENUS$/i), ret = label(/^RETENUES$/i);
  const net = amountOf(label(/^SALAIRE NET/i));
  if (net == null) throw new Error('Talon non reconnu : « SALAIRE NET » introuvable.');
  const gross = amountOf(label(/^SALAIRE BRUT/i));
  const deductions = amountOf(label(/^TOTAL DES RETENUES/i));
  const SKIP = /^(TOTAL DES|SALAIRE BRUT|SALAIRE NET)/i;
  const NAMES = { 'TOTAL SALAIRE': 'Salaire (heures travaillées)', 'AVANT. IMP. PROV.': 'Avantage imposable provincial (non versé)' };
  const rows = (top, bottom) => items
    .filter((i) => i.x < 40 && i.y < top && i.y > bottom && /[A-Za-zÀ-ÿ]/.test(i.s) && !SKIP.test(i.s) && !/^-+PLIER/i.test(i.s))
    .map((i) => { const l = i.s.replace(/\s+/g, ' '); return { label: NAMES[l] || l, amount: amountOf(i) }; })
    .filter((r) => r.amount != null && r.amount !== 0);
  const totalRet = label(/^TOTAL DES RETENUES/i);
  const incomes = rev && ret ? rows(rev.y, ret.y) : [];
  const cuts = ret ? rows(ret.y, totalRet ? totalRet.y - 1 : 0) : [];
  // Période : « PERIODE DU » et « AU », la date est à droite du libellé
  const dateNear = (re) => { const l = label(re); return l ? frDate(near(l.y, (i) => i.x > 40 && i.x < 300 && /\d{4}/.test(i.s))[0]?.s || '') : ''; };
  const from = dateNear(/^PERIODE DU/i), to = dateNear(/^AU$/i);
  // Heures de la période : colonne « HEURE » du haut (avant le cumul)
  const head = items.find((i) => /^HEURE\b/.test(i.s));
  const cumul = items.find((i) => /^CUMUL\/HEURE/.test(i.s));
  const hours = head ? items.filter((i) => i.y < head.y && (!cumul || i.y > cumul.y) && i.x > 440 && i.x < 500 && isAmount(i.s)).reduce((n, i) => n + num(i.s), 0) : 0;
  // Date de la paie : celle du nom du fichier (ex. Talondepaie2026-12-10.pdf), sinon 4 jours après la fin de la période
  const fd = String(fileName).match(/(20\d\d)-(\d\d)-(\d\d)/);
  const payDate = fd ? `${fd[1]}-${fd[2]}-${fd[3]}` : to ? U.iso(U.addDays(U.parseISO(to), 4)) : U.iso(new Date());
  return { payDate, from, to, gross, deductions, net, hours: Math.round(hours * 100) / 100, incomes, cuts };
}

/** Importe un talon (remplace celui de la même date de paie). */
export async function importFile(file) {
  const stub = await parse(await file.arrayBuffer(), file.name);
  const all = ((await db.get('settings', KEY)) || []).filter((p) => p.payDate !== stub.payDate);
  const rec = { id: U.uid(), ...stub, file: file.name, at: Date.now() };
  all.push(rec);
  await save(all);
  return rec;
}
