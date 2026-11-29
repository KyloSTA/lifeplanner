// Démo publique (demo/index.html) : remplit une base séparée avec des données fictives en anglais,
// datées autour d'aujourd'hui, et affiche un bandeau « Demo » avec un bouton pour tout remettre à zéro.
// Rien ici ne touche la vraie base de Life Planner (APP.db = « lpdemo »).

import { APP } from './config.js';
import { db, STORES } from './db.js';
import * as U from './util.js';

const SEED_VERSION = 5;
const DAY = 86_400_000;
const today = U.startOfDay(new Date());
const d = (n) => U.iso(U.addDays(today, n)); // date ISO à n jours d'aujourd'hui
const at = (n, h = 9, m = 0) => { const x = U.addDays(today, n); x.setHours(h, m, 0, 0); return +x; };
let n = 0;
const id = (p) => `demo-${p}-${(n++).toString(36)}`;
// Hasard reproductible : la démo a toujours le même air
let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rnd() * a.length)];

/* ---------- Objectifs, projets, missions ---------- */
async function seedPlanner() {
  const projects = [
    { id: 'demo-p-cabin', title: 'Cabin weekend trip', body: 'Plan a 3-day trip with friends.\n\n- Book the cabin\n- Split groceries\n- Canoe rental?\n\nRelated: [[Packing list]]' },
    { id: 'demo-p-site', title: 'Portfolio website', body: 'A simple site to show my woodworking projects.\n\nStack: static HTML + a gallery.\nSee [[Photography tips]].' },
    { id: 'demo-p-garden', title: 'Backyard garden', body: 'Raised beds along the fence. Tomatoes, peppers, herbs.\n\nSoil: 60% topsoil, 40% compost.' },
  ];
  for (const p of projects) await db.put('notes', { ...p, type: 'projet', inbox: false, captured: false, pinned: false, createdAt: at(-40), updatedAt: at(-2), reviewedAt: 0, reviews: 0, links: [], tags: [] });

  const goals = [
    { id: 'demo-g-run', title: 'Run a 10K under 55 minutes', horizon: 'annee', progress: 60, projectId: null },
    { id: 'demo-g-save', title: 'Save $5,000 emergency fund', horizon: 'annee', progress: 45, projectId: null },
    { id: 'demo-g-read', title: 'Read 2 books this month', horizon: 'mois', progress: 50, projectId: null },
    { id: 'demo-g-cabin', title: 'Book the cabin weekend', horizon: 'semaine', progress: 25, projectId: 'demo-p-cabin' },
    { id: 'demo-g-site', title: 'Launch my portfolio website', horizon: 'mois', progress: 75, projectId: 'demo-p-site' },
    { id: 'demo-g-spanish', title: 'Hold a 10-minute conversation in Spanish', horizon: 'vie', progress: 25, projectId: null },
  ];
  let o = 0;
  for (const g of goals) await db.put('goals', { ...g, createdAt: at(-30) + o, order: o++ });

  // [titre, jour, objectif, projet, options]
  const T = [
    ['Call the dentist to book a cleaning', 0, null, null, { prio: true, time: '10:00', dur: 15 }],
    ['Finish the gallery page', 0, 'demo-g-site', 'demo-p-site', { urgent: true, subtasks: [['Resize the photos', true], ['Write captions', false], ['Test on phone', false]] }],
    ['Grocery run for the week', 0, null, null, { time: '17:30', dur: 45 }],
    ['30-minute easy run', 0, 'demo-g-run', null, { done: true }],
    ['Reply to Sam about Saturday', 0, null, null, { done: true }],
    ['Read 20 pages of Atomic Habits', 0, 'demo-g-read', null, {}],
    ['Transfer $200 to savings', 1, 'demo-g-save', null, { prio: true }],
    ['Compare cabin listings', 1, 'demo-g-cabin', 'demo-p-cabin', { subtasks: [['Check 3 listings', false], ['Ask the group for dates', false]] }],
    ['Oil change', 2, null, null, { time: '08:00', dur: 60 }],
    ['Spanish lesson (Duolingo + podcast)', 2, 'demo-g-spanish', null, {}],
    ['Interval run 6 x 400 m', 3, 'demo-g-run', null, {}],
    ['Buy seeds and compost', 4, null, 'demo-p-garden', {}],
    ['Renew passport', 6, null, null, { prio: true }],
    ['Plan meals for next week', 6, null, null, {}],
    ['Pay credit card', -1, 'demo-g-save', null, { done: true }],
    ['Fix the squeaky door', -2, null, null, { done: true }],
    ['Back up phone photos', -1, null, null, {}],
    ['Clean out the garage', null, null, null, {}],
    ['Learn to make sourdough', null, null, null, {}],
    ['Write a domain name shortlist', null, 'demo-g-site', 'demo-p-site', { done: true }],
  ];
  o = 0;
  for (const [title, day, goalId, projectId, x] of T) {
    const done = !!x.done;
    await db.put('tasks', {
      id: id('t'), title, date: day === null ? null : d(day), goalId, projectId, done, doneAt: done ? at(day ?? 0, 12) : null,
      createdAt: at(-5), notes: '', order: (o += 10), prio: !!x.prio, urgent: !!x.urgent, time: x.time || null, dur: x.dur || null,
      subtasks: (x.subtasks || []).map(([t, dn]) => ({ id: id('s'), title: t, done: dn })),
    });
  }
  // Missions faites les semaines passées : l'historique et les séries de jours ont l'air vrais
  const past = ['Laundry', 'Meal prep', 'Call mom', 'Water the plants', 'Inbox zero', 'Stretch 10 minutes', 'Tidy the desk', 'Pay phone bill', 'Read 20 pages', 'Walk 8,000 steps'];
  for (let k = 3; k <= 30; k++) {
    for (let j = 0; j < 1 + Math.floor(rnd() * 3); j++) {
      await db.put('tasks', { id: id('t'), title: pick(past), date: d(-k), goalId: null, projectId: null, done: true, doneAt: at(-k, 10 + j), createdAt: at(-k - 1), notes: '', order: 1000 + k, subtasks: [] });
    }
  }
}

/* ---------- Cerveau (notes) ---------- */
async function seedBrain() {
  const N = [
    ['idee', 'App idea: shared grocery list', 'A grocery list that sorts itself by store aisle. Could plug into [[Meal planning]].', true],
    ['idee', 'Gift idea for Alex', 'A beginner pottery class. Ask about weekends.', true],
    ['note', 'Meal planning', 'Plan 5 suppers on Sunday, cook double on Monday and Wednesday.\n\n#food #routine', false],
    ['note', 'Packing list', 'Headlamp, rain jacket, board games, cooler, bug spray, first-aid kit. #travel', false],
    ['savoir', 'Photography tips', 'Shoot in the golden hour. Rule of thirds. Lower the camera for products.\n\n#photo', false],
    ['savoir', 'How compound interest works', 'Money grows on its own growth. $100/month at 6% is about $16,400 after 10 years. #money', false],
    ['savoir', 'Spanish: ser vs estar', 'Ser = permanent traits, estar = states and locations. "Estoy cansado", "Soy alto". #spanish', false],
    ['ressource', 'Atomic Habits — James Clear', 'Make it obvious, attractive, easy, satisfying. Habit stacking: after [current habit], I will [new habit]. #books', false],
    ['ressource', 'Couch to 10K plan', 'https://example.com/10k-plan\n12 weeks, 3 runs per week. #running', false],
    ['personne', 'Sam', 'Friend from the climbing gym. Loves board games. Birthday in March.', false],
    ['personne', 'Dr. Patel', 'Dentist. Cleaning every 6 months.', false],
    ['citation', 'Small steps', '"We are what we repeatedly do. Excellence, then, is not an act, but a habit." — Will Durant', false],
    ['note', 'Weekly review checklist', '1. Clear the inbox\n2. Review goals\n3. Plan the week\n4. Pick 3 priorities\n\n[[Meal planning]] on Sunday too.', false],
    ['idee', 'Workbench upgrade', 'Add a vise and a pegboard above the bench. See [[Portfolio website]] for photos later.', false],
  ];
  let k = 0;
  for (const [type, title, body, inbox] of N) {
    const links = [...body.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]);
    const tags = [...body.matchAll(/#(\w+)/g)].map((m) => m[1]);
    await db.put('notes', { id: id('n'), title, body, type, inbox, captured: inbox, pinned: k === 2, createdAt: at(-20 + k), updatedAt: at(-10 + Math.min(k, 9)), reviewedAt: 0, reviews: 0, links, tags });
    k++;
  }
}

/* ---------- Habitudes ---------- */
async function seedHabits() {
  try { localStorage.setItem('lp.habitsPreset1', '1'); } catch { /* ignore */ }
  const H = [
    ['💧', 'Drink 8 glasses of water', [0, 1, 2, 3, 4, 5, 6], ['09:00'], 1, 0.85],
    ['🧘', 'Meditate 10 minutes', [0, 1, 2, 3, 4, 5, 6], ['07:00'], 1, 0.7],
    ['📚', 'Read 20 pages', [0, 1, 2, 3, 4, 5, 6], ['21:00'], 1, 0.75],
    ['🦷', 'Floss', [0, 1, 2, 3, 4, 5, 6], ['22:00'], 1, 0.6],
    ['🇪🇸', 'Spanish practice', [1, 2, 3, 4, 5], ['12:30'], 1, 0.8],
    ['🚶', 'Walk after lunch', [1, 2, 3, 4, 5], ['13:00'], 1, 0.65],
  ];
  let o = Date.now();
  for (const [emoji, name, days, times, target, rate] of H) {
    const log = {};
    for (let k = 1; k <= 60; k++) {
      const dt = U.addDays(today, -k);
      if (days.includes(dt.getDay()) && rnd() < rate) log[U.iso(dt)] = target;
    }
    if (rnd() < 0.5) log[d(0)] = target;
    await db.put('habits', { id: id('h'), emoji, name, days, times, target, log, createdAt: at(-60), order: o++, archived: false });
  }
}

/* ---------- Entraînement ---------- */
async function seedWorkouts() {
  const TPL = [
    ['wk-upper', 'Upper body', '💪', [['Bench press', 3, '10', 135], ['Dumbbell row', 3, '10', 50], ['Overhead press', 3, '8', 75], ['Pull-ups', 3, '8', ''], ['Biceps curl', 3, '12', 30]]],
    ['wk-lower', 'Lower body', '🦵', [['Squat', 4, '8', 185], ['Romanian deadlift', 3, '10', 135], ['Walking lunges', 3, '10', 30], ['Calf raises', 3, '15', 90]]],
    ['wk-cardio', 'Cardio & mobility', '🏃', [['Run or bike', 1, '30 min', ''], ['Plank', 3, '45 s', ''], ['Stretching', 1, '10 min', '']]],
  ];
  let i = 0;
  for (const [tid, name, emoji, ex] of TPL) {
    await db.put('workouts', { id: tid, kind: 'tpl', name, emoji, order: i++, exercises: ex.map(([nm, sets, reps, weight]) => ({ id: id('x'), name: nm, sets, reps, weight })) });
  }
  await db.put('settings', { days: { 1: 'wk-upper', 3: 'wk-lower', 5: 'wk-cardio' }, unit: 'lb', rest: 90 }, 'workoutPlan');
  await db.put('settings', true, 'workoutSeeded');
  // Séances passées : lundi, mercredi, vendredi des 6 dernières semaines, avec une petite progression
  for (let k = 42; k >= 1; k--) {
    const dt = U.addDays(today, -k);
    const tid = { 1: 'wk-upper', 3: 'wk-lower', 5: 'wk-cardio' }[dt.getDay()];
    if (!tid || rnd() < 0.15) continue;
    const [, name, emoji, ex] = TPL.find((t) => t[0] === tid);
    const bump = Math.floor((42 - k) / 14) * 5;
    const start = at(-k, 18, 10);
    await db.put('workouts', {
      id: id('w'), kind: 'log', date: U.iso(dt), tplId: tid, name, emoji, startedAt: start, finishedAt: start + (45 + Math.floor(rnd() * 20)) * 60_000, done: true, note: '', prs: [],
      exercises: ex.map(([nm, sets, reps, weight]) => ({ name: nm, target: `${sets} × ${reps}`, note: '', sets: Array.from({ length: sets }, () => ({ reps: String(reps).replace(/\D.*$/, '') || reps, weight: weight === '' ? '' : weight + bump, done: true, warm: false })) })),
    });
  }
}

/* ---------- Journal ---------- */
async function seedJournal() {
  const INT = ['Stay focused on one thing at a time', 'Be patient with myself', 'Move my body', 'Finish what I start', 'Get outside for a bit'];
  const TXT = ['Good day overall. The morning run felt easy.', 'Busy at work but got the important stuff done.', 'Tired, went to bed early.', 'Tried a new recipe, turned out great.', 'Long walk with Sam, good talk.'];
  const GR = ['Sunny weather, a good coffee, my comfy bed', 'Friends who check in, a quiet evening, leftovers', 'Health, music on the drive, a finished task'];
  for (let k = 0; k <= 21; k++) {
    if (k > 0 && rnd() < 0.3) continue;
    const e = { date: d(-k), mood: 3 + Math.floor(rnd() * 3), intention: pick(INT), updatedAt: at(-k, 21) };
    if (k > 0) Object.assign(e, { text: pick(TXT), grat: pick(GR) });
    await db.put('journal', e);
  }
}

/* ---------- Agenda (événements fictifs, comme s'ils venaient de Google Agenda) ---------- */
async function seedEvents() {
  const cal = { id: 'demo', name: 'Personal', color: '#4f46e5' };
  const work = { id: 'demo-work', name: 'Work', color: '#0ea5e9' };
  const E = [
    [0, '09:30', 60, 'Team stand-up', work], [0, '12:00', 60, 'Lunch with Jordan', cal], [0, '19:00', 90, 'Climbing gym', cal],
    [1, '10:00', 30, 'Project review', work], [1, '18:30', 60, 'Yoga class', cal],
    [2, '14:00', 60, 'Client call', work], [3, '19:30', 120, 'Board game night at Sam’s', cal],
    [4, '08:00', 30, 'Car service', cal], [5, null, null, 'Cabin weekend', cal], [-1, '15:00', 45, 'Haircut', cal], [-2, '11:00', 120, 'Farmers market', cal],
    [8, '13:00', 60, 'Dentist cleaning', cal], [10, '20:00', 120, 'Concert: The Lumineers', cal],
  ];
  const events = E.map(([day, time, dur, title, c], k) => {
    const allDay = !time;
    const s = allDay ? U.addDays(today, day) : new Date(at(day, ...time.split(':').map(Number)));
    const e = allDay ? U.addDays(today, day + 2) : new Date(+s + dur * 60_000);
    return { id: `${c.id}|ev${k}`, gid: 'ev' + k, calId: c.id, calName: c.name, title, start: +s, end: +e, allDay, color: c.color, location: '', description: '', link: '', lp: '' };
  });
  await db.put('cache', events, 'events');
}

/* ---------- Finances ---------- */
async function seedMoney() {
  const SP = [
    ['epicerie', ['FreshMart', 'Green Grocer', 'Bulk Barn'], 45, 140, 6],
    ['resto', ['Corner Café', 'Pho Saigon', 'Burger Joint', 'Sushi Zen'], 12, 55, 7],
    ['livraison', ['FoodDash'], 25, 45, 2],
    ['transport', ['Gas Station', 'City Transit'], 40, 75, 4],
    ['enligne', ['Online Store'], 20, 90, 2],
    ['magasinage', ['Hardware Co.', 'Book Nook'], 15, 80, 2],
    ['sante', ['Pharmacy Plus'], 10, 40, 1],
    ['sport', ['Climb Gym'], 65, 65, 1],
  ];
  const list = [];
  for (let m = 0; m < 3; m++) {
    const base = new Date(today.getFullYear(), today.getMonth() - m, 1);
    const days = m === 0 ? today.getDate() : new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    const day = (k) => U.iso(new Date(base.getFullYear(), base.getMonth(), k));
    for (const k of [1, 15]) if (k <= days) list.push({ date: day(k), kind: 'revenu', merchant: 'Payroll — Acme Inc.', amount: 2150, cat: 'salaire' });
    if (days >= 1) list.push({ date: day(1), kind: 'depense', merchant: 'Rent', amount: -1350, cat: 'logement' });
    if (days >= 5) list.push({ date: day(5), kind: 'depense', merchant: 'Phone & Internet', amount: -85, cat: 'telephone' });
    if (days >= 8) list.push({ date: day(8), kind: 'depense', merchant: 'Streamflix', amount: -16.99, cat: 'abonnements' });
    if (days >= 12) list.push({ date: day(12), kind: 'depense', merchant: 'Music+', amount: -11.99, cat: 'abonnements' });
    if (days >= 20) list.push({ date: day(20), kind: 'transfert', merchant: 'To savings', amount: -300, cat: 'transfert' });
    for (const [cat, names, lo, hi, per] of SP) {
      for (let j = 0; j < per; j++) {
        const k = 1 + Math.floor(rnd() * days);
        list.push({ date: day(k), kind: 'depense', merchant: pick(names), amount: -Math.round((lo + rnd() * (hi - lo)) * 100) / 100, cat });
      }
    }
  }
  for (const t of list) {
    await db.put('money', { id: id('m'), src: 'cheques', account: 'Chequing', time: '12:00', key: t.merchant.toLowerCase(), pending: false, raw: t.merchant, ...t });
  }
  await db.put('settings', { cats: { logement: 1350, epicerie: 650, resto: 250, livraison: 90, transport: 300, enligne: 150, magasinage: 150, abonnements: 40, telephone: 85, sport: 65, sante: 60 }, savings: 500 }, 'budget');
  const nextOf = (k) => { const x = new Date(today.getFullYear(), today.getMonth(), k); if (x < today) x.setMonth(x.getMonth() + 1); return U.iso(x); };
  await db.put('settings', [
    { id: id('u'), name: 'Rent', amount: 1350, date: nextOf(1), recur: 'monthly', until: '', note: '', source: '', at: Date.now() },
    { id: id('u'), name: 'Streamflix', amount: 16.99, date: nextOf(8), recur: 'monthly', until: '', note: '', source: '', at: Date.now() },
    { id: id('u'), name: 'Music+', amount: 11.99, date: nextOf(12), recur: 'monthly', until: '', note: '', source: '', at: Date.now() },
    { id: id('u'), name: 'Car insurance', amount: 112, date: nextOf(18), recur: 'monthly', until: '', note: '', source: '', at: Date.now() },
    { id: id('u'), name: 'Domain renewal', amount: 24, date: d(25), recur: 'yearly', until: '', note: 'Portfolio website', source: '', at: Date.now() },
  ], 'upcoming');
  await db.put('settings', Date.now() + 365 * DAY, 'financeReminderLast');
}

/* ---------- Épicerie ---------- */
async function seedGroceries() {
  // Noms en français : ce sont ceux des recettes intégrées (l'affichage est traduit par i18n-en.js)
  const inv = [
    ['lait', 'frigo', 2, 'l', 3], ['œufs', 'frigo', 8, '', 10], ['cheddar', 'frigo', 400, 'g', 20], ['poitrines de poulet', 'congel', 1, 'kg', 60],
    ['bœuf haché', 'congel', 900, 'g', 45], ['beurre', 'frigo', 1, '', 30], ['carottes', 'frigo', 1, 'kg', 12], ['brocoli', 'frigo', 1, '', 4], ['riz', 'garde', 2, 'kg', 300],
    ['spaghetti', 'garde', 900, 'g', 400], ['tomates en dés', 'garde', 3, 'boîte', 500], ['oignon', 'garde', 5, '', 25], ['pommes de terre', 'garde', 3, 'kg', 30],
  ].map(([name, zone, qty, unit, exp]) => ({ id: id('i'), name, zone, qty, unit, exp: d(exp) }));
  // Menus de cette semaine (lundi = 0) et de la suivante : recettes intégrées d'epicerie.js
  const wk = (o) => U.iso(U.addDays(U.startOfWeek(today), o * 7));
  const plan = { [wk(0)]: { 0: 'spag', 1: 'tacos', 2: 'saumon', 3: '_restes', 4: 'pizza', 5: 'chili', 6: 'roti' }, [wk(1)]: { 0: 'saute', 1: 'macaroni', 2: 'soupe' } };
  await db.put('settings', { portions: 4, inv, list: [], plan, custom: [] }, 'epicerie');
}

/* ---------- Actualités (sources en anglais) et activités (fictives) ---------- */
/* ---------- Propriété (projet fictif : acheter une maison ou la louer et garder le condo) ---------- */
async function seedProperty() {
  const a = {
    prix: 525000, taxesMaison: 4200, loyerMaison: 2600, prixVente: 420000, prixAchatCondo: 365000, anneeAchatCondo: 2021,
    solde: 290000, tauxCondo: 4.1, paiementCondo: 1650, fraisCondo: 320, taxesCondo: 2900, assurCondo: 45,
  };
  await db.put('settings', { scenarios: { reel: { name: 'Réaliste', a } }, cur: 'reel' }, 'propriete');
}

async function seedNewsAndActivities() {
  const { DEFAULT_FEEDS } = await import('./news.js');
  const keepOn = new Set(['yahoo-fin', 'cnbc-markets', 'espn-nhl']); // sources déjà en anglais
  const EN_FEEDS = [
    ['general', 'BBC News', 'https://feeds.bbci.co.uk/news/rss.xml', '#b91c1c'],
    ['general', 'CBC News', 'https://www.cbc.ca/webfeed/rss/rss-topstories', '#e11d48'],
    ['tech', 'The Verge', 'https://www.theverge.com/rss/index.xml', '#7c3aed'],
    ['tech', 'Ars Technica', 'https://feeds.arstechnica.com/arstechnica/index', '#f97316'],
    ['inter', 'BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml', '#b91c1c'],
    ['business', 'BBC Business', 'https://feeds.bbci.co.uk/news/business/rss.xml', '#b91c1c'],
    ['finance', 'CBC Business', 'https://www.cbc.ca/webfeed/rss/rss-business', '#e11d48'],
    ['arts', 'BBC Entertainment', 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml', '#b91c1c'],
    ['sports', 'BBC Sport', 'https://feeds.bbci.co.uk/sport/rss.xml', '#b91c1c'],
  ];
  await db.put('settings', [
    ...DEFAULT_FEEDS.map((f) => ({ id: f.id, cat: f.cat, name: f.name, url: f.url, color: f.color, on: keepOn.has(f.id) })),
    ...EN_FEEDS.map(([cat, name, url, color], k) => ({ id: 'demo-feed-' + k, cat, name, url, color, on: true, custom: true })),
  ], 'newsFeeds');

  const A = [
    [1, '19:00', 'Trivia night at The Copper Kettle', 'The Copper Kettle · Downtown'],
    [2, '18:30', 'Beginner pottery workshop', 'Clay Studio · Riverside'],
    [3, '10:00', 'Farmers market — winter edition', 'Market Hall · Old Town'],
    [4, '20:00', 'Live jazz: Blue Note Trio', 'The Lantern · Mile End'],
    [5, '09:00', 'Community 5K fun run', 'Lakeside Park'],
    [6, '14:00', 'Board game café meetup', 'Dice & Coffee · Plateau'],
    [9, '19:30', 'Stand-up comedy open mic', 'Laugh Factory North'],
    [12, '11:00', 'Holiday craft fair', 'Community Centre · Westside'],
  ];
  await db.put('settings', A.map(([day, time, title, place], k) => ({ id: 'demo-ev-' + k, title, place, start: d(day), time, url: 'https://example.com/event', img: '', text: title })), 'fbEvents');
}

/* ---------- Héros (points) ---------- */
async function seedXp() {
  // Quelques gains au-delà des missions et du journal (calculés par game.init) : entraînements, notes, habitudes
  const put = (key, amount, reason, t) => db.put('xp', { key, amount, reason, at: t, day: U.iso(new Date(t)) });
  for (const w of (await db.all('workouts')).filter((x) => x.kind === 'log')) await put('workout:' + w.id, 25, 'Workout: ' + w.name, w.finishedAt);
  for (const nt of await db.all('notes')) await put('note:' + nt.id, 5, 'Note: ' + nt.title, nt.createdAt);
  for (const h of await db.all('habits')) for (const day of Object.keys(h.log)) await put(`habit:${h.id}:${day}`, 3, 'Habit: ' + h.name, +U.parseISO(day) + 12 * 3600_000);
}

/** Vide la base de la démo et la remplit de nouveau. */
async function reseed() {
  for (const s of STORES) { try { await db.clear(s); } catch { /* ignore */ } }
  await seedPlanner();
  await seedBrain();
  await seedHabits();
  await seedWorkouts();
  await seedJournal();
  await seedEvents();
  await seedMoney();
  await seedGroceries();
  await seedNewsAndActivities();
  await seedProperty();
  await seedXp();
  // Contenus par défaut en français (cours RBQ…) : remplacés par ceux de la démo
  for (const k of ['todayDefaultsV1', 'logoPlanner']) await db.put('settings', true, k);
  await db.put('settings', { seededAt: Date.now(), v: SEED_VERSION, day: U.iso(today) }, 'demoSeed');
}

function banner({ toast }) {
  if (document.getElementById('demo-banner')) return;
  const b = document.createElement('div');
  b.id = 'demo-banner';
  b.innerHTML = '<b>Demo</b><span>All data is fictional and stays in your browser.</span><button type="button" id="demo-reset">Reset demo</button>';
  document.body.append(b);
  b.querySelector('#demo-reset').onclick = async () => {
    if (!confirm('Reset the demo? Your changes will be replaced by fresh sample data.')) return;
    await reseed();
    toast?.('Demo reset');
    location.hash = '#/today';
    location.reload();
  };
}

/** Démarrage de la démo : données fictives au premier lancement (et chaque nouvelle journée), puis bandeau. */
export async function start(ctx = {}) {
  if (!APP.demo) return;
  const s = await db.get('settings', 'demoSeed').catch(() => null);
  // Les dates sont relatives à aujourd'hui : une démo ouverte un autre jour repart à neuf
  if (!s || s.v !== SEED_VERSION || s.day !== U.iso(today)) await reseed();
  banner(ctx);
}

/** Historique des modifications de la démo (l'app réelle lit celui du dépôt GitHub). */
export function changelog() {
  const E = [
    [0, 'Groceries : fridge, freezer and pantry inventory, a shopping list by aisle and weekly dinner suggestions'],
    [1, 'Launcher : press L to open it from anywhere'],
    [3, 'Video space : a floating mini player you can move and resize'],
    [6, 'Finances : upcoming payments, detected subscriptions and a weekly budget view'],
    [9, 'Workout : guided sessions set by set, rest timer and personal records'],
    [13, 'Brain : quick sort for captured ideas and multi-select'],
    [18, 'Habits : reminders, streaks and catch-up for the last 7 days'],
    [24, 'Hero : RPG adventure with equipment, chests and stats from your real habits'],
    [31, 'Today : focus mode with just the essentials'],
    [40, 'First release : missions, journal, goals, second brain, gamification and sync'],
  ];
  return E.map(([k, msg], i) => ({ sha: 'demo' + i, date: new Date(at(-k, 15)).toISOString(), msg, url: '' }));
}
