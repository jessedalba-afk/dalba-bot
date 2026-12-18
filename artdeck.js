// Shared no-repeat picture rotation. Every picture in a set is shown once before any repeats,
// the same picture never shows twice in a row (even across a reshuffle), and it survives restarts.
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, 'artdeck.json');
let S = null;
const load = () => { if (S) return S; try { S = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { S = {}; } return S; };
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(S)); } catch {} };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function next(key, files) {
  if (!files || !files.length) return null;
  const st = load(); const d = (st[key] ||= { deck: [], last: null });
  d.deck = (d.deck || []).filter((f) => files.includes(f));
  if (!d.deck.length) {
    d.deck = shuffle([...files]);
    if (d.deck.length > 1 && d.deck[d.deck.length - 1] === d.last) { const t = d.deck[0]; d.deck[0] = d.deck[d.deck.length - 1]; d.deck[d.deck.length - 1] = t; }
  }
  const f = d.deck.pop(); d.last = f; save(); return f;
}
module.exports = { next };
