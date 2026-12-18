// Image cards in the same style as the welcome cards:
// level-up "MISSION PASSED", player card (!rank), birthday, Sunday Funday top chatter.
const fs = require('fs');
const path = require('path');

let Resvg = null;
try { ({ Resvg } = require('@resvg/resvg-js')); } catch (e) { console.error('resvg not available', e.message); }
const FONTS = { fontFiles: [path.join(__dirname, 'Anton.ttf'), path.join(__dirname, 'InterXB.otf')], loadSystemFonts: false, defaultFontFamily: 'Inter' };

const ARTS = (() => {
  try { return fs.readdirSync(__dirname).filter((f) => /^card_.+\.jpg$/i.test(f)).sort(); } catch { return []; }
})();
const artCache = new Map();
function art(i) {
  if (!ARTS.length) return '';
  const f = ARTS[((i % ARTS.length) + ARTS.length) % ARTS.length];
  if (!artCache.has(f)) artCache.set(f, fs.readFileSync(path.join(__dirname, f)).toString('base64'));
  return artCache.get(f);
}
const bgCache = new Map();
function bgFile(file, fallbackIdx = 0) {
  if (!bgCache.has(file)) { try { bgCache.set(file, fs.readFileSync(path.join(__dirname, file)).toString('base64')); } catch { bgCache.set(file, ''); } }
  return bgCache.get(file) || art(fallbackIdx);
}
async function urlB64(url) {
  try { const r = await fetch(url); if (!r.ok) return ''; return Buffer.from(await r.arrayBuffer()).toString('base64'); } catch { return ''; }
}
const mime = (b64) => (b64.startsWith('iVBOR') ? 'image/png' : b64.startsWith('UklGR') ? 'image/webp' : b64.startsWith('R0lGOD') ? 'image/gif' : 'image/jpeg');
function wrap(text, max, lines = 2) {
  const words = String(text || '').replace(/[^\x20-\x7EÀ-ɏ]/g, '').trim().split(/\s+/); const out = ['']; 
  for (const w of words) { if ((out[out.length - 1] + ' ' + w).trim().length > max) { if (out.length === lines) { out[lines - 1] = out[lines - 1].replace(/.{0,2}$/, '…'); break; } out.push(w); } else out[out.length - 1] = (out[out.length - 1] + ' ' + w).trim(); }
  return out.filter(Boolean);
}
// Player card scenes: unlocked by level (or role). Files are ChatGPT art.
const SCENES = [
  { key: 'garage', name: 'The Hideout', file: 'bg_player.jpg', level: 0 },
  { key: 'beach', name: 'Miami Beach Chase', file: 'card_gta_beach.jpg', level: 3 },
  { key: 'swamp', name: 'Swamp Getaway', file: 'card_gta_swamp.jpg', level: 5 },
  { key: 'rider', name: 'Ocean Drive Pack', file: 'bg_rider.jpg', level: 8 },
  { key: 'flamingo', name: 'Flamingo Fiasco', file: 'card_yt_floridaman.jpg', level: 10 },
  { key: 'train', name: 'Train Heist', file: 'card_fm_train.jpg', level: 12 },
  { key: 'harambe', name: 'Harambe Lives', file: 'card_harambe.jpg', level: 15 },
  { key: 'captain', name: 'Seven Mile Convoy', file: 'bg_captain.jpg', level: 20 },
  { key: 'america', name: 'Sorry America', file: 'card_fm_sorry_america.jpg', level: 25 },
  { key: 'legend', name: 'Legend Status', file: 'bg_legend.jpg', level: 30 },
  { key: 'og', name: 'OG Exclusive: Cop Pile', file: 'card_fm_cop_pile.jpg', role: 'OG' },
];
// 25 ridiculous Florida Man level-up scenes (lvl_01..lvl_25.jpg), used in rotation so every level-up looks different.
const LVL = (() => { try { return fs.readdirSync(__dirname).filter((f) => /^lvl_\d+\.jpg$/i.test(f)).sort(); } catch { return []; } })();
const LVL_STATE = path.join(__dirname, 'lvl_state.json');
function levelArt() {
  if (!LVL.length) return bg('levelup', 0);
  let last = -1; try { last = JSON.parse(fs.readFileSync(LVL_STATE, 'utf8')).last; } catch {}
  const pick = (Number.isInteger(last) ? last + 1 : 0) % LVL.length;
  try { fs.writeFileSync(LVL_STATE, JSON.stringify({ last: pick })); } catch {}
  return bgFile(LVL[pick]);
}
function bg(kind, fallbackIdx) {
  const f = `bg_${kind}.jpg`;
  if (!bgCache.has(f)) { try { bgCache.set(f, fs.readFileSync(path.join(__dirname, f)).toString('base64')); } catch { bgCache.set(f, ''); } }
  return bgCache.get(f) || art(fallbackIdx);
}
const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clean = (s, max = 18) => { let n = String(s || '').replace(/[^\x20-\x7EÀ-ɏ]/g, '').trim() || 'Member'; if (n.length > max) n = n.slice(0, max - 1) + '…'; return n; };

async function avatarB64(user) {
  try {
    const r = await fetch(user.displayAvatarURL({ extension: 'png', size: 256 }));
    return Buffer.from(await r.arrayBuffer()).toString('base64');
  } catch { return ''; }
}
function render(svg) {
  if (!Resvg) return null;
  return new Resvg(svg, { font: FONTS }).render().asPng();
}
const DEFS = `
  <filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000" flood-opacity="0.95"/></filter>
  <filter id="glow" x="-20%" y="-40%" width="140%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="10" flood-color="#ff7a18" flood-opacity="0.9"/></filter>
  <linearGradient id="o" x1="0" x2="1"><stop offset="0" stop-color="#ff7a18"/><stop offset="1" stop-color="#ff2e63"/></linearGradient>
  <linearGradient id="gold" x1="0" x2="1"><stop offset="0" stop-color="#facc15"/><stop offset="1" stop-color="#f59e0b"/></linearGradient>
  <linearGradient id="pink" x1="0" x2="1"><stop offset="0" stop-color="#f472b6"/><stop offset="1" stop-color="#a855f7"/></linearGradient>
  <linearGradient id="dark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07040f" stop-opacity="0.35"/><stop offset="1" stop-color="#07040f" stop-opacity="0.9"/></linearGradient>
  <linearGradient id="side" x1="0" x2="1"><stop offset="0" stop-color="#07040f" stop-opacity="0.92"/><stop offset="0.55" stop-color="#07040f" stop-opacity="0.75"/><stop offset="1" stop-color="#07040f" stop-opacity="0.15"/></linearGradient>`;
const avatarCircle = (b64, cx, cy, r, ring = 'url(#o)') => `
  <clipPath id="av${cx}${cy}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
  <circle cx="${cx}" cy="${cy}" r="${r + 7}" fill="${ring}"/><circle cx="${cx}" cy="${cy}" r="${r + 3}" fill="#0b0614"/>
  ${b64 ? `<image href="data:${mime(b64)};base64,${b64}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" clip-path="url(#av${cx}${cy})"/>` : ''}`;
const star = (x, y, s, fill) => {
  const pts = [...Array(10)].map((_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? s * 0.45 : s; return `${(x + rr * Math.cos(a)).toFixed(1)},${(y + rr * Math.sin(a)).toFixed(1)}`; }).join(' ');
  return `<polygon points="${pts}" fill="${fill}" stroke="#000" stroke-width="2"/>`;
};

// ---- LEVEL UP: "MISSION PASSED" (1100x619, art full, banner at the bottom) ----
async function levelUpCard(user, name, level, unlock) {
  const av = await avatarB64(user);
  const u = String(unlock || '');
  const img = /legend/i.test(u) ? bgFile('bg_legend.jpg') : /captain/i.test(u) ? bgFile('bg_captain.jpg') : /rider/i.test(u) ? bgFile('bg_rider.jpg') : levelArt();
  const sub = unlock ? `UNLOCKED: ${esc(clean(unlock, 26).toUpperCase())}` : 'KEEP CHATTING TO CLIMB THE RANKS';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="619"><defs>${DEFS}</defs>
  <linearGradient id="lbot" x1="0" y1="0" x2="0" y2="1"><stop offset="0.66" stop-color="#07040f" stop-opacity="0"/><stop offset="0.8" stop-color="#07040f" stop-opacity="0.6"/><stop offset="1" stop-color="#07040f" stop-opacity="0.92"/></linearGradient>
  <image href="data:image/jpeg;base64,${img}" x="0" y="0" width="1100" height="619" preserveAspectRatio="xMidYMid slice"/>
  <rect width="1100" height="619" fill="url(#lbot)"/>
  <rect y="0" width="1100" height="5" fill="url(#o)"/><rect y="614" width="1100" height="5" fill="url(#o)"/>
  ${avatarCircle(av, 78, 548, 44)}
  <text x="144" y="560" font-family="Anton" font-size="52" fill="#facc15" filter="url(#glow)" letter-spacing="2">MISSION PASSED</text>
  <text x="146" y="596" font-family="Inter" font-weight="800" font-size="19" fill="#ffffff" letter-spacing="3" filter="url(#sh)">${esc(clean(name, 22).toUpperCase())} LEVELED UP · <tspan fill="#ffb347">${sub}</tspan></text>
  <rect x="842" y="530" width="200" height="56" rx="28" fill="url(#o)"/>
  <text x="942" y="571" text-anchor="middle" font-family="Anton" font-size="36" fill="#fff">LEVEL ${level}</text>
</svg>`;
  return render(svg);
}

// ---- PLAYER CARD (!rank) (1100x520) ----
async function playerCard(member, { level, into, next, total, pos, count, roles = [], scene = 'garage' }) {
  const user = member.user || member;
  const av = await avatarB64(user);
  const sc = SCENES.find((x) => x.key === scene) || SCENES[0];
  const img = bgFile(sc.file, hash(user.id));
  const name = clean(member.displayName || user.username, 18);
  const pct = Math.max(0.02, Math.min(1, next ? into / next : 0));
  const stars = Math.min(5, level >= 30 ? 5 : level >= 20 ? 4 : level >= 15 ? 3 : level >= 10 ? 2 : level >= 5 ? 1 : 0);
  const joined = member.joinedAt ? member.joinedAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const badges = roles.slice(0, 3);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="520"><defs>${DEFS}</defs>
  <linearGradient id="pside" x1="0" x2="1"><stop offset="0" stop-color="#07040f" stop-opacity="0.88"/><stop offset="0.5" stop-color="#07040f" stop-opacity="0.55"/><stop offset="1" stop-color="#07040f" stop-opacity="0.05"/></linearGradient>
  <linearGradient id="pbot" x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stop-color="#07040f" stop-opacity="0"/><stop offset="1" stop-color="#07040f" stop-opacity="0.85"/></linearGradient>
  <image href="data:image/jpeg;base64,${img}" x="0" y="-60" width="1100" height="619" preserveAspectRatio="xMidYMid slice"/>
  <rect width="1100" height="520" fill="url(#pside)"/><rect width="1100" height="520" fill="url(#pbot)"/>
  <rect width="1100" height="6" fill="url(#o)"/><rect y="514" width="1100" height="6" fill="url(#o)"/>
  <text x="60" y="70" font-family="Inter" font-weight="800" font-size="22" fill="#ffb347" letter-spacing="6">DALBA NATION · PLAYER CARD</text>
  ${avatarCircle(av, 160, 205, 85)}
  <text x="300" y="195" font-family="Anton" font-size="${name.length > 13 ? 62 : 78}" fill="#fff" filter="url(#sh)">${esc(name.toUpperCase())}</text>
  ${[0, 1, 2, 3, 4].map((i) => star(318 + i * 52, 240, 21, i < stars ? '#facc15' : '#3f3f46')).join('')}
  <text x="590" y="252" font-family="Inter" font-weight="800" font-size="20" fill="#d4d4d8" filter="url(#sh)">${stars ? 'RESPECT LEVEL' : 'FRESH ON THE STREETS'}</text>
  ${badges.map((b, i) => `<rect x="${300 + i * 190}" y="275" width="176" height="38" rx="19" fill="#0b0614" stroke="#ff7a18" stroke-width="2"/><text x="${388 + i * 190}" y="301" text-anchor="middle" font-family="Inter" font-weight="800" font-size="17" fill="#fff">${esc(clean(b, 16).toUpperCase())}</text>`).join('')}
  <rect x="60" y="360" width="980" height="34" rx="17" fill="#18181b" stroke="#3f3f46" stroke-width="2"/>
  <rect x="60" y="360" width="${Math.round(980 * pct)}" height="34" rx="17" fill="url(#o)"/>
  <text x="1040" y="350" text-anchor="end" font-family="Inter" font-weight="800" font-size="20" fill="#e4e4e7" filter="url(#sh)">${into} / ${next} XP</text>
  <text x="60" y="350" font-family="Anton" font-size="34" fill="#fff" filter="url(#sh)">LEVEL ${level}</text>
  ${[['RANK', pos ? `#${pos}` : '-'], ['TOTAL XP', total.toLocaleString('en-US')], ['MESSAGES THIS WEEK', String(count || 0)], ['JOINED', joined.toUpperCase()]].map(([k, v], i) => `
    <text x="${60 + i * 250}" y="450" font-family="Inter" font-weight="800" font-size="16" fill="#a1a1aa" letter-spacing="3">${k}</text>
    <text x="${60 + i * 250}" y="490" font-family="Anton" font-size="34" fill="#fff">${esc(v)}</text>`).join('')}
</svg>`;
  return render(svg);
}

// ---- BIRTHDAY (1100x420) ----
async function birthdayCard(users) {
  const avs = await Promise.all(users.slice(0, 4).map(avatarB64));
  const img = bg('birthday', new Date().getDate());
  const names = users.slice(0, 4).map((u) => clean(u.displayName || u.globalName || u.username, 16).toUpperCase());
  const n = avs.length;
  const startX = 550 - ((n - 1) * 230) / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="440"><defs>${DEFS}</defs>
  <image href="data:image/jpeg;base64,${img}" x="0" y="-90" width="1100" height="619" preserveAspectRatio="xMidYMid slice"/>
  <radialGradient id="bdv" cx="0.5" cy="0.55" r="0.45"><stop offset="0" stop-color="#07040f" stop-opacity="0.75"/><stop offset="1" stop-color="#07040f" stop-opacity="0.15"/></radialGradient>
  <rect width="1100" height="440" fill="url(#bdv)"/>
  <rect width="1100" height="6" fill="url(#pink)"/><rect y="434" width="1100" height="6" fill="url(#pink)"/>
  <text x="550" y="95" text-anchor="middle" font-family="Anton" font-size="78" fill="#fff" filter="url(#sh)">HAPPY BIRTHDAY</text>
  ${avs.map((a, i) => avatarCircle(a, startX + i * 230, 225, 80, 'url(#pink)')).join('')}
  ${names.map((nm, i) => `<text x="${startX + i * 230}" y="350" text-anchor="middle" font-family="Anton" font-size="${n > 2 ? 30 : 40}" fill="#fff" filter="url(#sh)">${esc(nm)}</text>`).join('')}
  <text x="550" y="400" text-anchor="middle" font-family="Inter" font-weight="800" font-size="22" fill="#f9a8d4" letter-spacing="5" filter="url(#sh)">FROM THE WHOLE DALBA NATION</text>
</svg>`;
  return render(svg);
}

// ---- SUNDAY FUNDAY podium (1100x619) ----
async function podiumCard(top) { // top: [{user, name, count}] up to 3
  const avs = await Promise.all(top.map((t) => avatarB64(t.user)));
  const img = bg('sunday', hash('sunday' + new Date().toDateString()));
  const slot = [{ x: 550, y: 345, r: 82, ring: 'url(#gold)', label: '1ST', c: '#facc15' }, { x: 350, y: 400, r: 62, ring: '#d4d4d8', label: '2ND', c: '#e4e4e7' }, { x: 750, y: 400, r: 62, ring: '#d97706', label: '3RD', c: '#f59e0b' }];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="619"><defs>${DEFS}
    <radialGradient id="pv" cx="0.5" cy="0.62" r="0.42"><stop offset="0" stop-color="#07040f" stop-opacity="0.78"/><stop offset="1" stop-color="#07040f" stop-opacity="0.1"/></radialGradient></defs>
  <image href="data:image/jpeg;base64,${img}" x="0" y="0" width="1100" height="619"/>
  <rect width="1100" height="619" fill="url(#pv)"/>
  <rect width="1100" height="6" fill="url(#gold)"/><rect y="613" width="1100" height="6" fill="url(#gold)"/>
  <text x="550" y="222" text-anchor="middle" font-family="Anton" font-size="58" fill="#facc15" filter="url(#glow)">SUNDAY FUNDAY</text>
  <text x="550" y="252" text-anchor="middle" font-family="Inter" font-weight="800" font-size="18" fill="#fff" letter-spacing="6" filter="url(#sh)">TOP CHATTERS OF THE WEEK</text>
  ${top.map((t, i) => { const s = slot[i]; return `${avatarCircle(avs[i], s.x, s.y, s.r, s.ring)}
    <text x="${s.x}" y="${s.y + s.r + 44}" text-anchor="middle" font-family="Anton" font-size="${i ? 28 : 38}" fill="#fff" filter="url(#sh)">${esc(clean(t.name, 14).toUpperCase())}</text>
    <text x="${s.x}" y="${s.y + s.r + 72}" text-anchor="middle" font-family="Inter" font-weight="800" font-size="18" fill="${s.c}" filter="url(#sh)">${s.label} · ${t.count} MSGS</text>`; }).join('')}
</svg>`;
  return render(svg);
}

// ---- NEW VIDEO / LIVE (1100x619) ----
async function videoCard(id, title, live = false) {
  let th = await urlB64(`https://i.ytimg.com/vi/${id}/maxresdefault${live ? '_live' : ''}.jpg`);
  if (!th) th = await urlB64(`https://i.ytimg.com/vi/${id}/hqdefault${live ? '_live' : ''}.jpg`);
  if (!th) th = await urlB64(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`);
  const img = bgFile(live ? 'bg_live.jpg' : 'bg_video.jpg', 3);
  const lines = wrap(title, 46, 2);
  const accent = live ? '#ef4444' : '#facc15';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1100" height="619"><defs>${DEFS}
    <radialGradient id="vv" cx="0.5" cy="0.5" r="0.55"><stop offset="0" stop-color="#07040f" stop-opacity="0.7"/><stop offset="1" stop-color="#07040f" stop-opacity="0.2"/></radialGradient>
    <filter id="rg" x="-20%" y="-40%" width="140%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="10" flood-color="${accent}" flood-opacity="0.9"/></filter>
    <clipPath id="tc"><rect x="250" y="118" width="600" height="338" rx="14"/></clipPath></defs>
  <image href="data:image/jpeg;base64,${img}" x="0" y="0" width="1100" height="619"/>
  <rect width="1100" height="619" fill="url(#vv)"/>
  <rect width="1100" height="6" fill="${live ? '#ef4444' : 'url(#o)'}"/><rect y="613" width="1100" height="6" fill="${live ? '#ef4444' : 'url(#o)'}"/>
  ${live ? `<circle cx="${550 - 205}" cy="62" r="16" fill="#ef4444" filter="url(#rg)"/>` : ''}
  <text x="${live ? 565 : 550}" y="88" text-anchor="middle" font-family="Anton" font-size="66" fill="${accent}" filter="url(#rg)">${live ? 'JESSE IS LIVE' : 'NEW VIDEO DROPPED'}</text>
  <rect x="242" y="110" width="616" height="354" rx="18" fill="${live ? '#ef4444' : 'url(#o)'}"/>
  <rect x="250" y="118" width="600" height="338" rx="14" fill="#000"/>
  ${th ? `<image href="data:${mime(th)};base64,${th}" x="250" y="118" width="600" height="338" preserveAspectRatio="xMidYMid slice" clip-path="url(#tc)"/>` : ''}
  ${live ? `<rect x="268" y="134" width="92" height="36" rx="6" fill="#ef4444"/><text x="314" y="161" text-anchor="middle" font-family="Anton" font-size="26" fill="#fff">LIVE</text>` : ''}
  ${lines.map((l, i) => `<text x="550" y="${520 + i * 46}" text-anchor="middle" font-family="Anton" font-size="40" fill="#fff" filter="url(#sh)">${esc(l.toUpperCase())}</text>`).join('')}
</svg>`;
  return render(svg);
}

// ---- MILESTONE (1100x619) ----
async function milestoneCard(big, label, sub = '') {
  const img = bgFile('bg_milestone.jpg', 5);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="619"><defs>${DEFS}
    <radialGradient id="mv" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#07040f" stop-opacity="0.72"/><stop offset="1" stop-color="#07040f" stop-opacity="0.1"/></radialGradient></defs>
  <image href="data:image/jpeg;base64,${img}" x="0" y="0" width="1100" height="619"/>
  <rect width="1100" height="619" fill="url(#mv)"/>
  <rect width="1100" height="6" fill="url(#gold)"/><rect y="613" width="1100" height="6" fill="url(#gold)"/>
  <text x="550" y="150" text-anchor="middle" font-family="Inter" font-weight="800" font-size="30" fill="#fff" letter-spacing="10" filter="url(#sh)">DALBA NATION JUST HIT</text>
  <text x="550" y="370" text-anchor="middle" font-family="Anton" font-size="230" fill="#facc15" filter="url(#glow)">${esc(big)}</text>
  <text x="550" y="445" text-anchor="middle" font-family="Anton" font-size="58" fill="#fff" filter="url(#sh)">${esc(String(label).toUpperCase())}</text>
  ${sub ? `<text x="550" y="500" text-anchor="middle" font-family="Inter" font-weight="800" font-size="22" fill="#ffb347" letter-spacing="4" filter="url(#sh)">${esc(String(sub).toUpperCase())}</text>` : ''}
</svg>`;
  return render(svg);
}

// ---- BUSTED (1100x560) ----
const CHARGES = ['Excessive yapping', 'Disturbing the peace in general', 'Grand theft vibes', 'Riding a jet ski on I-95', 'Feeding the gators after dark', 'Assault with a deadly opinion', 'Unlicensed wheelie in a school zone', 'Resisting a rest', 'Possession of a bad take', 'Impersonating a Florida Man', 'Reckless typing', 'Loitering in the comments'];
async function bustedCard(user, name, duration, chargeText) {
  const av = await avatarB64(user);
  const img = bgFile('bg_busted.jpg', 0);
  const charge = chargeText || CHARGES[hash(user.id + Date.now()) % CHARGES.length];
  const caseNo = String(100000 + (hash(user.id + Date.now()) % 899999));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="560"><defs>${DEFS}
    <clipPath id="mug"><rect x="90" y="95" width="330" height="330" rx="6"/></clipPath>
    <linearGradient id="bside" x1="0" x2="1"><stop offset="0" stop-color="#07040f" stop-opacity="0.35"/><stop offset="0.45" stop-color="#07040f" stop-opacity="0.55"/><stop offset="1" stop-color="#07040f" stop-opacity="0.8"/></linearGradient></defs>
  <image href="data:image/jpeg;base64,${img}" x="0" y="-30" width="1100" height="619" preserveAspectRatio="xMidYMid slice"/>
  <rect width="1100" height="560" fill="url(#bside)"/>
  <rect width="1100" height="6" fill="#ef4444"/><rect y="554" width="1100" height="6" fill="#ef4444"/>
  <rect x="80" y="85" width="350" height="350" rx="8" fill="#f4f4f5"/>
  ${av ? `<image href="data:${mime(av)};base64,${av}" x="90" y="95" width="330" height="330" clip-path="url(#mug)" preserveAspectRatio="xMidYMid slice"/>` : ''}
  <rect x="80" y="440" width="350" height="70" fill="#111"/>
  <text x="255" y="470" text-anchor="middle" font-family="Inter" font-weight="800" font-size="20" fill="#fff" letter-spacing="3">DALBA COUNTY PD</text>
  <text x="255" y="498" text-anchor="middle" font-family="Inter" font-weight="800" font-size="18" fill="#a1a1aa" letter-spacing="3">CASE #${caseNo}</text>
  <g transform="rotate(-9 760 170)"><rect x="505" y="95" width="520" height="150" rx="12" fill="none" stroke="#ef4444" stroke-width="10"/>
  <text x="765" y="215" text-anchor="middle" font-family="Anton" font-size="128" fill="#ef4444">BUSTED</text></g>
  <text x="510" y="335" font-family="Anton" font-size="54" fill="#fff" filter="url(#sh)">${esc(clean(name, 18).toUpperCase())}</text>
  <text x="512" y="385" font-family="Inter" font-weight="800" font-size="20" fill="#a1a1aa" letter-spacing="3">CHARGE</text>
  <text x="512" y="418" font-family="Inter" font-weight="800" font-size="26" fill="#ffb347" filter="url(#sh)">${esc(charge.toUpperCase())}</text>
  <text x="512" y="465" font-family="Inter" font-weight="800" font-size="20" fill="#a1a1aa" letter-spacing="3">SENTENCE</text>
  <text x="512" y="500" font-family="Anton" font-size="34" fill="#fff" filter="url(#sh)">${esc(String(duration).toUpperCase())} ${chargeText ? 'IN COUNTY' : 'IN TIMEOUT'}</text>
</svg>`;
  return render(svg);
}

// ---- MOST WANTED leaderboard (1100x760) ----
async function wantedCard(rows) { // rows: [{user,name,level,xp}] up to 10
  const avs = await Promise.all(rows.map((r) => avatarB64(r.user)));
  const img = bgFile('bg_wanted.jpg', 1);
  const big = rows.slice(0, 3); const rest = rows.slice(3, 10);
  const px = [550, 225, 875];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="760"><defs>${DEFS}
    <radialGradient id="wv" cx="0.5" cy="0.5" r="0.6"><stop offset="0" stop-color="#07040f" stop-opacity="0.72"/><stop offset="1" stop-color="#07040f" stop-opacity="0.3"/></radialGradient></defs>
  <image href="data:image/jpeg;base64,${img}" x="-110" y="0" width="1320" height="760" preserveAspectRatio="xMidYMid slice"/>
  <rect width="1100" height="760" fill="url(#wv)"/>
  <rect width="1100" height="6" fill="#ef4444"/><rect y="754" width="1100" height="6" fill="#ef4444"/>
  <text x="550" y="78" text-anchor="middle" font-family="Anton" font-size="68" fill="#ef4444" filter="url(#sh)">MOST WANTED</text>
  <text x="550" y="108" text-anchor="middle" font-family="Inter" font-weight="800" font-size="18" fill="#fff" letter-spacing="6">DALBA NATION · TOP 10 BY XP</text>
  ${big.map((r, i) => { const x = px[i]; const y = i ? 150 : 135; const w = i ? 200 : 230; const k = rows.indexOf(r); return `
    <g transform="rotate(${[0, -4, 4][i]} ${x} ${y + 130})">
    <rect x="${x - w / 2}" y="${y}" width="${w}" height="${w + 70}" fill="#f4f4f5" filter="url(#sh)"/>
    <clipPath id="w${i}"><rect x="${x - w / 2 + 12}" y="${y + 12}" width="${w - 24}" height="${w - 24}"/></clipPath>
    ${avs[k] ? `<image href="data:${mime(avs[k])};base64,${avs[k]}" x="${x - w / 2 + 12}" y="${y + 12}" width="${w - 24}" height="${w - 24}" clip-path="url(#w${i})" preserveAspectRatio="xMidYMid slice"/>` : ''}
    <text x="${x}" y="${y + w + 26}" text-anchor="middle" font-family="Anton" font-size="${i ? 24 : 28}" fill="#111">#${i + 1} ${esc(clean(r.name, 12).toUpperCase())}</text>
    <text x="${x}" y="${y + w + 52}" text-anchor="middle" font-family="Inter" font-weight="800" font-size="15" fill="#b91c1c">LVL ${r.level} · ${r.xp.toLocaleString('en-US')} XP</text>
    <circle cx="${x}" cy="${y + 4}" r="9" fill="#ef4444" stroke="#7f1d1d" stroke-width="2"/></g>`; }).join('')}
  ${rest.map((r, j) => { const k = j + 3; const col = j < 4 ? 0 : 1; const row = col ? j - 4 : j; const x = col ? 580 : 90; const y = 500 + row * 62; return `
    <rect x="${x}" y="${y}" width="430" height="52" rx="10" fill="#0b0614" opacity="0.85" stroke="#3f3f46"/>
    <text x="${x + 18}" y="${y + 35}" font-family="Anton" font-size="26" fill="#ef4444">#${k + 1}</text>
    ${avatarCircle(avs[k], x + 90, y + 26, 18, '#ef4444')}
    <text x="${x + 120}" y="${y + 34}" font-family="Anton" font-size="24" fill="#fff">${esc(clean(r.name, 14).toUpperCase())}</text>
    <text x="${x + 415}" y="${y + 33}" text-anchor="end" font-family="Inter" font-weight="800" font-size="16" fill="#d4d4d8">LVL ${r.level}</text>`; }).join('')}
</svg>`;
  return render(svg);
}

// ---- NOW IN THE KEYS showcase (1100x619) ----
async function showcaseCard(user, name, item, kindLabel, photoUrl) {
  const av = await avatarB64(user);
  const photo = photoUrl ? await urlB64(photoUrl) : '';
  const img = bgFile('bg_showcase.jpg', 4);
  const lines = wrap(item, 40, 1);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="619"><defs>${DEFS}
    <radialGradient id="sv" cx="0.5" cy="0.5" r="0.55"><stop offset="0" stop-color="#07040f" stop-opacity="0.6"/><stop offset="1" stop-color="#07040f" stop-opacity="0.15"/></radialGradient>
    <clipPath id="ph"><rect x="270" y="125" width="560" height="315" rx="14"/></clipPath></defs>
  <image href="data:image/jpeg;base64,${img}" x="0" y="0" width="1100" height="619"/>
  <rect width="1100" height="619" fill="url(#sv)"/>
  <rect width="1100" height="6" fill="url(#o)"/><rect y="613" width="1100" height="6" fill="url(#o)"/>
  <text x="550" y="90" text-anchor="middle" font-family="Anton" font-size="64" fill="#facc15" filter="url(#glow)">NOW IN THE KEYS</text>
  ${photo ? `<rect x="262" y="117" width="576" height="331" rx="18" fill="url(#o)"/><image href="data:${mime(photo)};base64,${photo}" x="270" y="125" width="560" height="315" clip-path="url(#ph)" preserveAspectRatio="xMidYMid slice"/>`
    : `${avatarCircle(av, 550, 280, 120)}`}
  <text x="550" y="505" text-anchor="middle" font-family="Anton" font-size="44" fill="#fff" filter="url(#sh)">${esc((lines[0] || kindLabel).toUpperCase())}</text>
  ${photo ? avatarCircle(av, 430, 560, 26) : ''}
  <text x="${photo ? 470 : 550}" y="570" text-anchor="${photo ? 'start' : 'middle'}" font-family="Inter" font-weight="800" font-size="22" fill="#ffb347" letter-spacing="3" filter="url(#sh)">ADDED BY ${esc(clean(name, 18).toUpperCase())}</text>
</svg>`;
  return render(svg);
}

// ---- FLORIDA MAN ID (driver's license style, 1100x700) ----
const CRIMES = ['Excessive yapping', 'Unlicensed wheelies', 'Feeding Pub Subs to seagulls', 'Peacock harassment', 'Grand theft golf cart', 'Riding a manatee', 'Loitering at Waffle House', 'Fireworks in a superstore', 'Being too Florida', 'Possession of a bad take'];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
async function idCard(member, { level = 0, cash = 0, bday = null, stats = {} } = {}) {
  const user = member.user || member;
  const av = await avatarB64(user);
  const name = clean(member.displayName || user.username, 22).toUpperCase(); const nameSize = Math.min(34, Math.floor(300 / (0.5 * Math.max(1, name.length))));
  const h = hash(user.id);
  const dl = `D${String(h % 1000).padStart(3, '0')}-${String((h >> 10) % 10000).padStart(4, '0')}-${String((h >> 4) % 100).padStart(2, '0')}`;
  const dob = member.joinedAt ? member.joinedAt.toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase() : '?? ???';
  const cls = level >= 30 ? 'LEGEND' : level >= 15 ? 'ROAD CAPTAIN' : level >= 5 ? 'RIDER' : 'CIVILIAN';
  const crime = CRIMES[h % CRIMES.length];
  const bgimg = bgFile('card_fm2_28.jpg', 2);
  const lic = fs.existsSync(path.join(__dirname, 'bg_license.jpg')) ? bgFile('bg_license.jpg') : '';
  const $ = (n) => `${n < 0 ? '-' : ''}$${Math.round(Math.abs(n || 0)).toLocaleString('en-US')}`;
  const S = { wallet: cash, bank: 0, stocks: 0, shorts: 0, pl: 0, stars: 0, bounty: 0, status: 'FREE', ride: 'RUSTY MOPED', loot: 0, gamble: 0, ...stats };
  const net = S.wallet + S.bank + S.stocks + S.shorts;
  const starsTxt = '★'.repeat(S.stars) + '☆'.repeat(Math.max(0, 5 - S.stars));
  const rows = [
    ['WALLET', $(S.wallet), '#166534'], ['BANK', $(S.bank), '#166534'], ['STOCKS', $(S.stocks), '#166534'], ['SHORTS', $(S.shorts), '#166534'],
    ['TRADING P/L', `${S.pl >= 0 ? '+' : ''}${$(S.pl)}`, S.pl >= 0 ? '#166534' : '#b91c1c'],
    ['CASINO P/L', `${S.gamble >= 0 ? '+' : ''}${$(S.gamble)}`, S.gamble >= 0 ? '#166534' : '#b91c1c'],
    ['WANTED', starsTxt, '#b45309'], ['BOUNTY', $(S.bounty), S.bounty ? '#b91c1c' : '#111827'],
    ['STATUS', clean(S.status, 26).toUpperCase(), /JAIL/.test(S.status) ? '#b91c1c' : '#111827'],
    ['RIDE', clean(S.ride, 22).toUpperCase(), '#111827'], ['LOOT', `${S.loot} ITEM${S.loot === 1 ? '' : 'S'}`, '#111827'],
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="700"><defs>${DEFS}
    <linearGradient id="lic" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fef3c7"/><stop offset="0.5" stop-color="#e0f2fe"/><stop offset="1" stop-color="#fce7f3"/></linearGradient>
    <clipPath id="lc"><rect x="60" y="50" width="980" height="600" rx="34"/></clipPath>
    <clipPath id="ph"><rect x="100" y="190" width="300" height="360" rx="14"/></clipPath></defs>
  <rect width="1100" height="700" fill="#0b0614"/>
  <image href="data:image/jpeg;base64,${bgimg}" x="0" y="0" width="1100" height="700" preserveAspectRatio="xMidYMid slice" opacity="0.35"/>
  <rect x="60" y="50" width="980" height="600" rx="34" fill="url(#lic)" filter="url(#sh)"/>
  ${lic ? `<image href="data:image/jpeg;base64,${lic}" x="60" y="50" width="980" height="600" preserveAspectRatio="xMidYMid slice" clip-path="url(#lc)" opacity="0.55"/><rect x="60" y="50" width="980" height="600" rx="34" fill="#ffffff" opacity="0.35"/>` : ''}
  <g clip-path="url(#lc)" opacity="0.13">${[...Array(9)].map((_, i) => `<text x="${80 + (i % 3) * 330}" y="${260 + Math.floor(i / 3) * 160}" font-family="Anton" font-size="110" fill="#f97316" transform="rotate(-18 ${80 + (i % 3) * 330} ${260 + Math.floor(i / 3) * 160})">FL</text>`).join('')}</g>
  <rect x="60" y="50" width="980" height="110" rx="34" fill="url(#o)"/><rect x="60" y="120" width="980" height="40" fill="url(#o)"/>
  <text x="100" y="115" font-family="Anton" font-size="56" fill="#fff" letter-spacing="2">FLORIDA MAN</text>
  <text x="1000" y="100" text-anchor="end" font-family="Inter" font-weight="800" font-size="20" fill="#fff" letter-spacing="4">DALBA COUNTY</text>
  <text x="1000" y="132" text-anchor="end" font-family="Inter" font-weight="800" font-size="20" fill="#fff" letter-spacing="4">DRIVER LICENSE</text>
  <rect x="96" y="186" width="308" height="368" rx="16" fill="#1f2937"/>
  ${av ? `<image href="data:${mime(av)};base64,${av}" x="100" y="190" width="300" height="360" preserveAspectRatio="xMidYMid slice" clip-path="url(#ph)"/>` : ''}
  ${[['DL', dl, 210], ['NAME', name, 280], ['DOB', dob, 350], ['CLASS', `${cls} · LVL ${level}`, 420], ['KNOWN FOR', crime.toUpperCase(), 490]].map(([k, v, y]) => `
    <text x="430" y="${y - 30}" font-family="Inter" font-weight="800" font-size="16" fill="#9a3412" letter-spacing="3">${k}</text>
    <text x="430" y="${k === 'NAME' ? y + 4 : y}" font-family="Anton" font-size="${k === 'NAME' ? nameSize : 24}" fill="#111827">${esc(v)}</text>`).join('')}
  <text x="430" y="545" font-family="Inter" font-weight="800" font-size="16" fill="#9a3412" letter-spacing="3">NET WORTH</text>
  <text x="430" y="590" font-family="Anton" font-size="44" fill="#166534">${$(net)}</text>
  <rect x="742" y="180" width="270" height="420" rx="16" fill="#ffffff" opacity="0.55"/>
  ${rows.map(([k, v, col], i) => { const y = 210 + i * 37; return `
    <text x="760" y="${y}" font-family="Inter" font-weight="800" font-size="13" fill="#9a3412" letter-spacing="2">${k}</text>
    <text x="996" y="${y}" text-anchor="end" font-family="${k === 'WANTED' ? 'DejaVu Sans' : 'Anton'}" font-size="${k === 'WANTED' ? 20 : v.length > 14 ? Math.max(13, Math.floor(22 * 14 / v.length)) : 22}" fill="${col}">${esc(v)}</text>
    ${i < rows.length - 1 ? `<rect x="760" y="${y + 13}" width="236" height="1" fill="#9a3412" opacity="0.2"/>` : ''}`; }).join('')}
  <text x="100" y="625" font-family="Inter" font-weight="800" font-size="16" fill="#6b7280" letter-spacing="2">VALID FOR: HP4 · AIRBOATS · RIDING LAWNMOWERS · MANATEES</text>
  <g transform="rotate(-12 355 515)"><circle cx="355" cy="515" r="52" fill="#ffffff" fill-opacity="0.25" stroke="#dc2626" stroke-width="5" opacity="0.85"/>
  <text x="355" y="511" text-anchor="middle" font-family="Anton" font-size="20" fill="#dc2626" opacity="0.9">CERTIFIED</text>
  <text x="355" y="533" text-anchor="middle" font-family="Anton" font-size="16" fill="#dc2626" opacity="0.9">FLORIDA MAN</text></g>
</svg>`;
  return render(svg);
}

module.exports = { levelUpCard, playerCard, birthdayCard, podiumCard, videoCard, milestoneCard, bustedCard, wantedCard, showcaseCard, idCard, SCENES };
