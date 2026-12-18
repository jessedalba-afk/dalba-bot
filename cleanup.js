// Chat cleanup: keeps the game channels from turning into a mess.
//  - deletes a user's own "!command" message a few seconds after they send it
//  - auto-deletes the bot's command/game "cards" (replies + sent embeds) after 5 minutes
// Opt a specific bot message OUT of the 5-minute auto-delete by adding `_keepCard: true`
// to its send/reply options (new-member welcomes, the live moneyboard + recruit boards,
// the mod-log audit trail, and milestone/Florida-Man-of-the-Day posts do this).
const { Message, TextChannel, ThreadChannel, NewsChannel } = require('discord.js');
const { AsyncLocalStorage } = require('node:async_hooks');
// Only GAME output gets auto-deleted: anything sent while a game module is handling a command/button
// (index.js runs those inside `als`), plus direct replies to a "!command". Everything else the bot posts
// (new videos, live alerts, tickets, shop orders, applications, hall of fame, level-ups, panels) is never touched.
const als = new AsyncLocalStorage();
const CMD_RE = /^(!|deal me in)/i;
const inCasino = (ch) => /casino/i.test(ch?.name || '') || /casino/i.test(ch?.parent?.name || '');

const CARD_TTL = 5 * 60 * 1000; // plain text bot replies: 5 minutes
const ART_TTL = 60 * 60 * 1000; // cards with art or images: 1 hour
// a "card" = any bot message carrying a picture (attached file or an embed image/thumbnail)
const hasArt = (o) => !!(o && typeof o === 'object' && ((Array.isArray(o.files) && o.files.length) || (Array.isArray(o.embeds) && o.embeds.some((e) => { const d = e?.data || e; return d?.image?.url || d?.thumbnail?.url; }))));
const CMD_TTL = 3000; // let the user see their own command for a few seconds first

// Pending deletes are saved to disk so a bot restart doesn't leave cards sitting in chat forever.
const fs = require('fs'); const path = require('path');
const PEND = path.join(__dirname, 'cleanup_pending.json');
let pending = {}; try { pending = JSON.parse(fs.readFileSync(PEND, 'utf8')) || {}; } catch {}
let saveT = null; const savePend = () => { if (saveT) return; saveT = setTimeout(() => { saveT = null; try { fs.writeFileSync(PEND, JSON.stringify(pending)); } catch (e) { console.error('cleanup save', e.message); } }, 2000); };
let clientRef = null;
async function delById(c, id) { try { const ch = await clientRef.channels.fetch(c); await ch.messages.delete(id); } catch {} delete pending[id]; savePend(); }

function scheduleDelete(result, ttl = CARD_TTL) {
  Promise.resolve(result).then((msg) => {
    if (!msg || typeof msg.delete !== 'function') return;
    if (ttl >= 60000 && msg.id && msg.channelId) { pending[msg.id] = { c: msg.channelId, at: Date.now() + ttl }; savePend(); }
    setTimeout(() => { msg.delete().catch(() => {}); if (pending[msg.id]) { delete pending[msg.id]; savePend(); } }, ttl);
  }).catch(() => {});
}

function wrap(proto, name) {
  if (!proto || typeof proto[name] !== 'function' || proto[name].__cleanupWrapped) return;
  const orig = proto[name];
  const wrapped = function (...args) {
    let keep = false; let ttl = CARD_TTL;
    for (const a of args) {
      if (a && typeof a === 'object') {
        if (a._keepCard) { keep = true; delete a._keepCard; }
        if (a._ttlMs) { ttl = a._ttlMs; delete a._ttlMs; } // custom lifetime, e.g. new-member cards stay 1 hour
        else if (ttl === CARD_TTL && hasArt(a)) ttl = ART_TTL; // art cards stay an hour
      }
    }
    const result = orig.apply(this, args);
    if (inCasino(name === 'reply' ? this.channel : this)) keep = true; // casino: commands and cards are left alone
    const isGame = !!als.getStore() || (name === 'reply' && CMD_RE.test((this.content || '').trim()));
    if (!keep && isGame) scheduleDelete(result, ttl);
    return result;
  };
  wrapped.__cleanupWrapped = true;
  proto[name] = wrapped;
}

module.exports = (client) => {
  clientRef = client;
  client.once('ready', () => { // pick back up any card deletes that were waiting when the bot restarted
    const now = Date.now(); let n = 0;
    for (const [id, p] of Object.entries(pending)) { n++; setTimeout(() => delById(p.c, id), Math.max(5000, p.at - now)); }
    if (n) console.log(`cleanup: resumed ${n} pending card deletes`);
  });
  wrap(Message.prototype, 'reply');
  wrap(TextChannel.prototype, 'send');
  if (ThreadChannel) wrap(ThreadChannel.prototype, 'send');
  if (NewsChannel) wrap(NewsChannel.prototype, 'send');

  client.on('messageCreate', (m) => {
    if (!m.guild || m.author.bot) return;
    const txt = (m.content || '').trim();
    if (inCasino(m.channel)) return; // leave commands alone in the casino
    if (/^!/.test(txt) || /^deal me in/i.test(txt)) {
      setTimeout(() => { m.delete().catch(() => {}); }, CMD_TTL);
    }
  });
};
module.exports.als = als;
