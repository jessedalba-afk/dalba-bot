// !floridaman birthday headline, !duel, weekly !lotto, Kingpin of the Week, !pet
const fs = require('fs');
const path = require('path');
const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder, PermissionsBitField,
} = require('discord.js');

const GENERAL = '1581325173855092817';
const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return d; } };
const saveJ = (f, v) => { try { fs.writeFileSync(path.join(__dirname, f), JSON.stringify(v)); } catch (e) { console.error('save', f, e.message); } };
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const rnd = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const isBoss = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(PermissionsBitField.Flags.Administrator));
const econ = () => loadJ('econ.json', { users: {} });
const wallet = (d, id) => ((d.users ||= {})[id] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 });
const jailed = (id) => { try { return require('./crime').jailedFor(id); } catch { return 0; } };
const decks = {};
function art(kind) {
  const files = fs.readdirSync(__dirname).filter((f) => new RegExp(`^${kind}_\\d+\\.jpg$`).test(f));
  if (!files.length) return null;
  const f = require('./artdeck').next(kind, files); return new AttachmentBuilder(path.join(__dirname, f), { name: f });
}
const card = (color, title, desc, kind) => { const e = new EmbedBuilder().setColor(color).setTitle(title).setDescription(desc); const a = kind ? art(kind) : null; if (a) e.setImage(`attachment://${a.name}`); return { embeds: [e], files: a ? [a] : [] }; };
function et() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, min: Number(p.minute), wd: p.weekday };
}

const DUEL_LINES = [
  '{w} won a high-noon pool noodle quick-draw. {l} never cleared leather.',
  '{w} jousted {l} off a mobility scooter. The retirees are still cheering.',
  '{w} slapped {l} so hard the kiddie pool emptied itself.',
  '{w} slammed {l}\'s arm through the hood of a lifted truck.',
  '{w} won the stare-down. {l} blinked first and then cried a little.',
];
const PETS = {
  rat: { name: '🐀 Sewer Rat', price: 1500, min: 30, max: 80, caught: 0.08, art: 'pet_rat', bail: 300, line: 'crawled out of the storm drain with somebody\'s tips jar.', ability: '' },
  raccoon: { name: '🦝 Raccoon', price: 4000, min: 80, max: 200, caught: 0.10, art: 'pet_raccoon', bail: 800, line: 'came home with a pile of wallets, watches and a stolen hot dog.', ability: '' },
  goat: { name: '🐐 Goat', price: 5000, min: 100, max: 220, caught: 0.10, art: 'pet_goat', bail: 1000, line: 'ate a cop\'s paperwork and a little cash.', ability: '' },
  skunk: { name: '🦨 Skunk', price: 6000, min: 120, max: 260, caught: 0.10, art: 'pet_skunk', bail: 1200, line: 'cleared out a gas station by walking in. Took the register.', ability: '' },
  peacock: { name: '🦚 Peacock', price: 7500, min: 150, max: 320, caught: 0.12, art: 'pet_peacock', bail: 1500, line: 'chased tourists down the beach until they dropped their cash.', ability: '' },
  owl: { name: '🦉 Owl', price: 8500, min: 180, max: 380, caught: 0.10, art: 'pet_owl', bail: 1700, line: 'flew the night shift and snatched cash off a tourist\'s balcony.', ability: '' },
  pelican: { name: '🐦 Pelican', price: 12000, min: 260, max: 520, caught: 0.15, art: 'pet_pelican', bail: 2400, line: 'flew back with a pouch stuffed with cash and somebody\'s purse.', ability: '' },
  python: { name: '🐍 Python', price: 15000, min: 340, max: 680, caught: 0.12, art: 'pet_python', bail: 3000, line: 'slithered through an air vent at the Dollar General.', ability: '' },
  // exotics
  capuchin: { name: '🐒 Capuchin Monkey', price: 50000, min: 600, max: 1200, caught: 0.12, art: 'pet_capuchin', bail: 10000, line: 'pickpocketed a whole tour group.', ability: 'EXOTIC · steals an item out of another player\'s stash every trip', exotic: true },
  panther: { name: '🐆 Florida Panther', price: 100000, min: 500, max: 1000, caught: 0.10, art: 'pet_panther', bail: 20000, line: 'stalked a Publix parking lot.', ability: 'EXOTIC · once a day robs a random player\'s wallet (5-10%, max $5,000)', exotic: true },
  macaw: { name: '🦜 Scarlet Macaw', price: 150000, min: 1000, max: 2000, caught: 0.08, art: 'pet_macaw', bail: 30000, line: 'did fake police sirens until a bank teller ran away.', ability: 'EXOTIC · once a day breaks you out of jail and bails out all your pets free', exotic: true },
};
const WINDOW = 4 * 3600e3;
const hm = (ms) => { const t = Math.max(1, Math.ceil(ms / 60000)); return t >= 60 ? `${Math.floor(t / 60)}h ${t % 60}m` : `${t}m`; };

// ---------- pet powers ----------
const crimeD = () => { const d = loadJ('crime.json', {}); d.users ||= {}; return d; };
const rapOf = (d, id) => ((d.users ||= {})[id] ||= { stars: 0, lastStar: 0, jailUntil: 0, lastRob: 0, robbedAt: 0, shieldUntil: 0, lastSnitch: 0, stint: 0, escaped: 0, bribed: 0, lawyered: 0, loot: [] });
const OWL_LOOT = ['🕶️ knockoff sunglasses', '🧢 a sweaty trucker hat', '🐔 a rubber chicken', '📼 a VHS tape', '🦷 somebody\'s dentures', '🔑 car keys to a 2004 Kia', '💍 a class ring from 1994', '⌚ a gold watch', '🪙 a 1964 silver dollar', '📀 Shrek 2 on DVD'];
// per-trip powers (sync, runs before pets.json is saved)
function petPower(pet, windows, m) {
  const id = m.author.id;
  if (false && pet.type === 'goat') { const d = crimeD(); const r = rapOf(d, id); const n = Math.min(r.stars || 0, windows); if (!n) return ''; r.stars -= n; require('fs').writeFileSync(require('path').join(__dirname, 'crime.json'), JSON.stringify(d)); return `\n   🐐 ate the evidence: **-${n}** wanted star${n > 1 ? 's' : ''}`; }
  if (false && pet.type === 'owl') { const d = crimeD(); const r = rapOf(d, id); const got = []; for (let k = 0; k < windows; k++) { const it = pick(OWL_LOOT); (r.loot ||= []).push(it); got.push(it); } saveJ('crime.json', d); return `\n   🦉 dropped off **${got.join('**, **')}** (in your \`!stash\`)`; }
  if (pet.type === 'capuchin') {
    const d = crimeD(); const victims = Object.entries(d.users).filter(([vid, r]) => vid !== id && vid !== m.guild.ownerId && (r.loot || []).length && m.guild.members.cache.has(vid));
    if (!victims.length) return '\n   🐒 checked everybody\'s pockets. Nobody had anything worth stealing.';
    const got = []; for (let k = 0; k < windows && victims.length; k++) { const [vid, vr] = pick(victims); const it = vr.loot.splice(Math.floor(Math.random() * vr.loot.length), 1)[0]; if (!it) continue; (rapOf(d, id).loot ||= []).push(it); got.push(`${it} from <@${vid}>`); }
    saveJ('crime.json', d); return got.length ? `\n   🐒 pickpocketed ${got.join(', ')}` : '';
  }
  return '';
}
// once-a-day powers: the data change happens now, Discord calls run after the save
function dailyPower(pet, m, mine) {
  const id = m.author.id; const g = m.guild;
  if (pet.type === 'panther') {
    const e0 = econ(); const d = crimeD();
    const pool = Object.entries(e0.users || {}).filter(([vid, w]) => vid !== id && vid !== g.ownerId && (w.cash || 0) >= 100 && g.members.cache.has(vid) && !g.members.cache.get(vid).user.bot && !((d.users[vid] || {}).shieldUntil > Date.now()));
    if (!pool.length) return { text: '\n🐆 Your panther went hunting. Everyone\'s wallet was empty or guarded. It came back sulking.' };
    if (Math.random() < 0.25) { pet.impound = Date.now() + 24 * 3600e3; pet.power = Date.now(); return { text: `\n🐆 **${pet.name}** got tranquilized by wildlife officers mid-hunt. Impounded 24h. Bail **${money(PETS.panther.bail)}**.` }; }
    const [vid, w] = pick(pool); const amt = Math.min(5000, Math.floor(w.cash * rnd(5, 10) / 100));
    w.cash -= amt; wallet(e0, id).cash += amt; saveJ('econ.json', e0);
    return { text: `\n🐆 **${pet.name}** stalked <@${vid}> through a Publix parking lot and took **${money(amt)}** out of their wallet.` };
  }
  if (pet.type === 'macaw') {
    const freed = []; for (const x of mine) if (x.impound > Date.now()) { x.impound = 0; x.last = Date.now(); freed.push(`**${x.name}**`); }
    const inJail = (() => { try { return require('./crime').jailedFor(id); } catch { return 0; } })();
    if (!freed.length && !inJail) return null; // save the power for when you need it
    const parts = [];
    if (inJail) parts.push(`🦜 **${pet.name}** did perfect police sirens outside the jail. The guards ran out, and you walked out the front door.`);
    if (freed.length) parts.push(`🦜 did a perfect animal control supervisor voice on the phone. ${freed.join(', ')} released free.`);
    return { text: `\n${parts.join('\n')}`, after: inJail ? async () => { await require('./crime').releaseMember(g, id, `<@${id}> walked out while a parrot did police sirens outside. The guards are still looking for the "cop car".`); } : null };
  }
  return null;
}

module.exports = (client) => {
  // ---------- Lotto + Kingpin weekly (Sunday 12:30 / 12:45 ET) ----------
  async function lottoDraw(force = false) {
    const t = et(); const L = loadJ('lotto.json', { tickets: {}, pot: 2000, last: '' });
    if (!force && (t.wd !== 'Sun' || t.hour < 12 || (t.hour === 12 && t.min < 30) || L.last === t.date)) return;
    L.last = t.date;
    const entries = Object.entries(L.tickets).filter(([, n]) => n > 0);
    const ch = await client.channels.fetch(GENERAL).catch(() => null);
    if (!entries.length) { L.pot += 1000; saveJ('lotto.json', L); if (ch) ch.send(card(0xfacc15, '🎟️ DALBA COUNTY LOTTO', `Nobody bought a ticket this week. The pot rolls over to **${money(L.pot)}**.\n\`!lotto buy 5\` to get in.`, 'lotto')).catch(() => {}); return; }
    const total = entries.reduce((a, [, n]) => a + n, 0); let r = Math.random() * total; let win = entries[0][0];
    for (const [id, n] of entries) { r -= n; if (r < 0) { win = id; break; } }
    const pot = L.pot; const e0 = econ(); wallet(e0, win).cash += pot; saveJ('econ.json', e0);
    L.tickets = {}; L.pot = 2000; saveJ('lotto.json', L);
    if (ch) {
      await ch.send(card(0xfacc15, '🎟️ LOTTO DRAWING IS LIVE', `**${total}** tickets in the machine. The raccoon is reaching in...`, 'lotto')).catch(() => {});
      await new Promise((z) => setTimeout(z, 4000));
      ch.send({ content: `<@${win}>`, ...card(0x22c55e, '💰 WE HAVE A WINNER', `<@${win}> just won the **${money(pot)}** jackpot with ${L.tickets[win] || entries.find((x) => x[0] === win)[1]} ticket(s). Don't blow it all at the casino. (You will.)\nNew pot starts at **$2,000**. \`!lotto buy\``, 'lotto') }).catch(() => {});
    }
  }

  async function role(g, name, color) {
    let r = g.roles.cache.find((x) => x.name === name);
    if (!r) r = await g.roles.create({ name, color, reason: 'Kingpin of the Week' }).catch(() => null);
    return r;
  }
  async function kingpin(force = false) {
    const t = et(); const K = loadJ('kingpin.json', { last: '' });
    if (!force && (t.wd !== 'Sun' || t.hour < 12 || (t.hour === 12 && t.min < 45) || K.last === t.date)) return;
    K.last = t.date; saveJ('kingpin.json', K);
    const e0 = econ(); const C = loadJ('crime.json', { users: {} });
    for (const g of client.guilds.cache.values()) {
      const isMember = async (id) => !!(await g.members.fetch(id).catch(() => null));
      const top = async (pairs) => { for (const [id, v] of pairs.sort((a, b) => b[1] - a[1])) { if (v > 0 && id !== g.ownerId && await isMember(id)) return [id, v]; } return null; };
      const rich = await top(Object.entries(e0.users || {}).map(([id, u]) => [id, u.cash || 0]));
      const wanted = await top(Object.entries(C.users || {}).map(([id, u]) => [id, u.weekRobs || 0]));
      const jb = await top(Object.entries(C.users || {}).map(([id, u]) => [id, u.weekJails || 0]));
      const awards = [['💰 Kingpin', 0xfacc15, rich], ['🚨 Most Wanted', 0xef4444, wanted], ['🚔 Jailbird', 0xf97316, jb]];
      for (const [name, color, w] of awards) {
        const r = await role(g, name, color); if (!r) continue;
        for (const m of r.members.values()) await m.roles.remove(r).catch(() => {});
        if (w) { const m = await g.members.fetch(w[0]).catch(() => null); if (m) await m.roles.add(r).catch(() => {}); }
      }
      const ch = await client.channels.fetch(GENERAL).catch(() => null);
      if (ch) {
        const lines = [
          `💰 **Kingpin:** ${rich ? `<@${rich[0]}> sitting on ${money(rich[1])}` : 'nobody, y\'all are broke'}`,
          `🚨 **Most Wanted:** ${wanted ? `<@${wanted[0]}> with ${wanted[1]} robberies this week` : 'nobody robbed anyone. Cowards.'}`,
          `🚔 **Jailbird:** ${jb ? `<@${jb[0]}>, booked ${jb[1]} time(s). The guards know your name.` : 'nobody went to jail. Suspicious.'}`,
        ];
        ch.send({ ...card(0xa855f7, '👑 KINGPIN OF THE WEEK', `${lines.join('\n')}\n\nRoles handed out. New week starts now.`, 'kingpin'), allowedMentions: { users: [rich?.[0], wanted?.[0], jb?.[0]].filter(Boolean) } }).catch(() => {});
      }
    }
    for (const u of Object.values(C.users || {})) { u.weekRobs = 0; u.weekJails = 0; }
    saveJ('crime.json', C);
  }
  client.once('ready', () => { setInterval(() => { lottoDraw().catch(() => {}); kingpin().catch(() => {}); }, 3 * 60e3); });

  // ---------- duels (button accept) ----------
  const duels = new Map(); // msgId -> {a, b, amt}
  client.on('interactionCreate', async (i) => {
    if (!i.isButton() || !i.customId.startsWith('duel:')) return;
    const [, act, id] = i.customId.split(':'); const D = duels.get(id);
    if (!D) return i.reply({ content: 'This duel is over.', ephemeral: true }).catch(() => {});
    if (i.user.id !== D.b && !(act === 'no' && i.user.id === D.a)) return i.reply({ content: 'This duel isn\'t yours.', ephemeral: true }).catch(() => {});
    duels.delete(id);
    if (act === 'no') return i.update({ content: `🐔 <@${D.b}> backed out. ${i.user.id === D.a ? '(Cancelled.)' : 'Chicken.'}`, embeds: [], components: [], allowedMentions: { parse: [] } }).catch(() => {});
    const e0 = econ(); const A = wallet(e0, D.a); const B = wallet(e0, D.b);
    if (A.cash < D.amt || B.cash < D.amt) return i.update({ content: 'Someone can\'t cover the bet anymore. Duel cancelled.', embeds: [], components: [] }).catch(() => {});
    const [w, l] = Math.random() < 0.5 ? [D.a, D.b] : [D.b, D.a];
    wallet(e0, w).cash += D.amt; wallet(e0, l).cash -= D.amt; saveJ('econ.json', e0);
    const line = pick(DUEL_LINES).replace('{w}', `<@${w}>`).replace('{l}', `<@${l}>`);
    await i.update({ content: '⚔️ Duel accepted!', embeds: [], components: [] }).catch(() => {});
    return i.channel.send({ ...card(0xef4444, '⚔️ FLORIDA MAN DUEL', `${line}\n\n<@${w}> takes **${money(D.amt * 2)}**.`, 'duel'), allowedMentions: { users: [w, l] } }).catch(() => {});
  });

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    let parts = (m.content || '').trim().split(/\s+/); let c = (parts[0] || '').toLowerCase();
    // !buy raccoon [name] / !buy pet raccoon [name] = !pets buy raccoon [name]
    if (c === '!buy' && parts[1]) {
      const ALIAS = { monkey: 'capuchin', parrot: 'macaw', snake: 'python', cat: 'panther' };
      let rest = parts.slice(1); if (/^pets?$/i.test(rest[0])) rest = rest.slice(1);
      const k = (rest[0] || '').toLowerCase(); const key = ALIAS[k] || k;
      if (PETS[key] || /^pets?$/i.test(parts[1])) { parts = ['!pets', 'buy', key, ...rest.slice(1)]; c = '!pets'; }
    }
    if (['!duel', '!pet', '!pets'].includes(c) || ((c === '!lotto' || c === '!lottery') && (parts[1] || '').toLowerCase() === 'buy')) {
      { const jl = jailed(m.author.id); if (jl && !(c !== '!duel' && !parts[1] && [].concat(loadJ('pets.json', {})[m.author.id] || []).some((x) => x && x.type === 'macaw' && !(x.impound > Date.now())))) return m.reply(`🚔 You're in county jail for ${hm(jl)}. No fun until you're out. \`!bail\` · \`!escape\` · \`!bribe\` · \`!lawyer\``).catch(() => {}); }
      if (c === '!duel') try { const J = require('./jobs'); const left = J.busyFor(m.author.id); if (left) { const t = Math.ceil(left / 60000); return m.reply(`🕗 You're on shift as **${J.jobOf(m.author.id).name}** for ${t >= 60 ? `${Math.floor(t / 60)}h ${t % 60}m` : `${t}m`}. Get back to work.`).catch(() => {}); } } catch {}
    }
    try {
      // ---------- Florida Man birthday ----------
      if (c === '!floridaman' || c === '!fm') {
        let mm; let dd; const mt = (parts[1] || '').match(/^(\d{1,2})[/-](\d{1,2})$/);
        if (mt) { mm = +mt[1]; dd = +mt[2]; } else {
          const b = (loadJ('birthdays.json', { users: {} }).users || {})[m.author.id];
          const bm = b && String(b.date || b).match(/(\d{1,2})[/-](\d{1,2})/); if (bm) { mm = +bm[1]; dd = +bm[2]; }
        }
        if (!mm || mm > 12 || !dd || dd > 31) return m.reply('Type your birthday: `!floridaman 07/04`').catch(() => {});
        const REAL = require('./fun2').REAL || [];
        const k = (mm * 37 + dd * 101) % REAL.length; const it = REAL[k];
        const e = new EmbedBuilder().setColor(0xf97316).setTitle(`🎂 YOUR FLORIDA MAN: ${String(mm).padStart(2, '0')}/${String(dd).padStart(2, '0')}`)
          .setDescription(`**${m.member.displayName}**, your Florida Man headline is:\n\n**"${it.h}"**\n\n-# Real Florida headline. Yes, this is who you are now.`);
        const files = [];
        if (it.card && fs.existsSync(path.join(__dirname, `card_fm2_${it.card}.jpg`))) { files.push(new AttachmentBuilder(path.join(__dirname, `card_fm2_${it.card}.jpg`), { name: 'fm.jpg' })); e.setImage('attachment://fm.jpg'); }
        return m.channel.send({ embeds: [e], files }).catch(() => {});
      }

      // ---------- duel ----------
      if (c === '!duel') {
        const t = m.mentions.members.first(); const amt = Math.floor(Number((parts[2] || '').replace(/[$,]/g, '')));
        if (!t || t.user.bot || t.id === m.author.id || !amt || amt < 50) return m.reply('`!duel @user 500` (min $50). Winner takes it all.').catch(() => {});
        if (jailed(m.author.id) || jailed(t.id)) return m.reply('No duels from jail.').catch(() => {});
        try { if (require('./jobs').busyFor(t.id)) return m.reply(`${t.displayName} is at work. Leave them alone.`).catch(() => {}); } catch {}
        const e0 = econ(); if (wallet(e0, m.author.id).cash < amt) return m.reply(`You only have ${money(wallet(e0, m.author.id).cash)}.`).catch(() => {});
        if (wallet(e0, t.id).cash < amt) return m.reply(`${t.displayName} can't cover ${money(amt)}.`).catch(() => {});
        const msg = await m.channel.send({ content: `⚔️ <@${t.id}>, **${m.member.displayName}** challenges you to a Florida Man duel for **${money(amt)}**. You have 60 seconds.`, components: [], allowedMentions: { users: [t.id] } });
        duels.set(msg.id, { a: m.author.id, b: t.id, amt });
        await msg.edit({ components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`duel:yes:${msg.id}`).setLabel('Accept').setEmoji('⚔️').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId(`duel:no:${msg.id}`).setLabel('Chicken out').setEmoji('🐔').setStyle(ButtonStyle.Secondary),
        )] }).catch(() => {});
        setTimeout(() => { if (duels.delete(msg.id)) msg.edit({ content: `🐔 <@${t.id}> didn't answer. Duel expired.`, components: [], allowedMentions: { parse: [] } }).catch(() => {}); }, 60000);
        return;
      }

      // ---------- lotto ----------
      if (c === '!lotto' || c === '!lottery') {
        const L = loadJ('lotto.json', { tickets: {}, pot: 2000, last: '' });
        if ((parts[1] || '').toLowerCase() === 'buy') {
          const n = Math.max(1, Math.min(50, Math.floor(Number(parts[2] || 1)) || 1));
          const have = L.tickets[m.author.id] || 0; const can = Math.min(n, 50 - have);
          if (can <= 0) return m.reply('Max 50 tickets a week. Relax.').catch(() => {});
          const e0 = econ(); const w = wallet(e0, m.author.id); const cost = can * 100;
          if (w.cash < cost) return m.reply(`${can} ticket(s) cost ${money(cost)}. You have ${money(w.cash)}.`).catch(() => {});
          w.cash -= cost; saveJ('econ.json', e0); L.tickets[m.author.id] = have + can; L.pot += cost; saveJ('lotto.json', L);
          return m.reply(`🎟️ Bought **${can}** ticket(s). You have **${have + can}**. Jackpot is now **${money(L.pot)}**. Drawing Sunday 12:30pm ET in general.`).catch(() => {});
        }
        const total = Object.values(L.tickets).reduce((a, b) => a + b, 0); const mine = L.tickets[m.author.id] || 0;
        return m.reply(`🎟️ **Dalba County Lotto** · Jackpot **${money(L.pot)}** · ${total} tickets sold · you have **${mine}**${mine ? ` (${(mine / total * 100).toFixed(1)}% chance)` : ''}\n\`!lotto buy 5\` ($100 each, max 50/week) · Drawing Sunday 12:30pm ET`).catch(() => {});
      }
      if (c === '!lottodraw' && isBoss(m.member)) { await lottoDraw(true); return m.react('✅').catch(() => {}); }
      if (c === '!kingpin' && isBoss(m.member)) { await kingpin(true); return m.react('✅').catch(() => {}); }

      // ---------- pets: everything is just !pets ----------
      // !pets = list all your pets + collect from every one that's back · !pets buy raccoon [name] · !pets bail
      if (c === '!pet' || c === '!pets') {
        const P = loadJ('pets.json', {}); const sub = (parts[1] || '').toLowerCase();
        let mine = P[m.author.id]; if (mine && !Array.isArray(mine)) mine = [mine]; mine = (mine || []).filter((x) => x && PETS[x.type]); P[m.author.id] = mine;
        const MAXP = 10; const label = (x) => `${PETS[x.type].name} **${x.name}**`;
        const shop = () => `🐾 **Criminal Pet Shop** (own up to ${MAXP}, they all steal for you · buy an 11th and your cheapest one gets kicked out)\n${Object.entries(PETS).filter(([, p]) => !p.exotic).map(([k, p]) => `${p.name} · **${money(p.price)}** · steals ${money(p.min)}–${money(p.max)} every 4h${p.ability ? ` · *${p.ability}*` : ''} · \`!pets buy ${k}\``).join('\n')}\n\n💎 **EXOTICS**\n${Object.entries(PETS).filter(([, p]) => p.exotic).map(([k, p]) => `${p.name} · **${money(p.price)}** · *${p.ability.replace('EXOTIC · ', '')}* · \`!pets buy ${k}\``).join('\n')}\n\nThen just type \`!pets\` to see them all, grab the loot and use their powers.`;
        if (sub === 'shop' || (!mine.length && sub !== 'buy')) return m.reply(shop()).catch(() => {});
        if (sub === 'buy') {
          const k = (parts[2] || '').toLowerCase(); const p = PETS[k];
          if (!p) return m.reply(shop()).catch(() => {});
          const e0 = econ(); const w = wallet(e0, m.author.id); if (w.cash < p.price) return m.reply(`${p.name} costs ${money(p.price)}. You have ${money(w.cash)}.`).catch(() => {});
          w.cash -= p.price; saveJ('econ.json', e0);
          const pet = { type: k, name: parts.slice(3).join(' ').slice(0, 24) || pick(['Tony', 'Big Mike', 'Lil Chris', 'Scarface', 'Darlene', 'Kevin', 'Meatball', 'Chico', 'Gator Steve']), last: Date.now(), impound: 0 };
          const gone = []; // over the limit: the cheapest pets get let go to make room
          while (mine.length >= MAXP) { let lo = 0; mine.forEach((x, i) => { if (PETS[x.type].price < PETS[mine[lo].type].price) lo = i; }); gone.push(mine.splice(lo, 1)[0]); }
          mine.push(pet); saveJ('pets.json', P);
          const bye = gone.length ? `\n🚪 Only ${MAXP} pets allowed, so ${gone.map(label).join(', ')} got kicked out to make room. ${pick(['Last seen hitchhiking on I-95.', 'Moved in with the neighbor. Took the TV.', 'Joined a rival crew out of spite.', 'Went back to the storm drain. No goodbye.'])}` : '';
          return m.channel.send(card(0x22c55e, '🐾 NEW PARTNER IN CRIME', `**${m.member.displayName}** bought ${p.name} **${pet.name}** (pet #${mine.length}). It's already eyeing your neighbor's wallet.${bye}\nType \`!pets\` every 4 hours to grab the loot.`, p.art)).catch(() => {});
        }
        if (sub === 'bail') { // bail out every impounded pet you can afford
          const e0 = econ(); const w = wallet(e0, m.author.id); const out = []; const stuck = [];
          for (const me of mine) { if (!(me.impound > Date.now())) continue; const b = PETS[me.type].bail; if (w.cash >= b) { w.cash -= b; me.impound = 0; me.last = Date.now(); out.push(`${label(me)} (${money(b)})`); } else stuck.push(label(me)); }
          if (!out.length && !stuck.length) return m.reply('None of your pets are impounded.').catch(() => {});
          saveJ('econ.json', e0); saveJ('pets.json', P);
          return m.reply(`${out.length ? `🐾 Bailed out ${out.join(', ')}.` : ''}${stuck.length ? `\nCan't afford bail yet for ${stuck.join(', ')}.` : ''}`).catch(() => {});
        }
        // default: list every pet + collect from all the ones that are back (all synchronous until saved = no double pay)
        const lines = []; let take = 0; let anyArt = null; let caught = 0; const afters = [];
        for (const me of mine) {
          const p = PETS[me.type];
          if (me.impound > Date.now()) { lines.push(`🚐 ${label(me)} · at animal control ${Math.ceil((me.impound - Date.now()) / 3600e3)}h`); continue; }
          const windows = Math.min(1, Math.floor((Date.now() - me.last) / WINDOW)); // one trip per !pets, no stacking
          if (windows < 1) { lines.push(`⏳ ${label(me)} · out stealing, back in ${hm(WINDOW - (Date.now() - me.last))}`); continue; }
          me.last = Date.now(); // next trip starts when you collect
          if (Math.random() < p.caught) { me.impound = Date.now() + 12 * 3600e3; caught++; lines.push(`🚐 ${label(me)} · got caught mid-heist, lost the loot. Impounded 12h`); continue; }
          let t = 0; for (let k = 0; k < windows; k++) t += rnd(p.min, p.max);
          take += t; anyArt ||= p.art; let extra = '';
          try { extra = petPower(me, windows, m); } catch (e) { console.error('petPower', e.message); }
          lines.push(`💰 ${label(me)} ${p.line} **+${money(t)}**${windows > 1 ? ` (${windows} trips)` : ''}${extra}`);
        }
        // daily powers (panther, macaw) fire even if the pet isn't back from a trip yet
        for (const me of mine) {
          if (me.impound > Date.now() || !PETS[me.type].exotic || me.type === 'capuchin') continue;
          if (Date.now() - (me.power || 0) < 24 * 3600e3) continue;
          try { const out = dailyPower(me, m, mine); if (out) { me.power = Date.now(); lines.push(out.text); if (out.after) afters.push(out.after); } } catch (e) { console.error('dailyPower', e.message); }
        }
        saveJ('pets.json', P);
        if (take) { const e0 = econ(); wallet(e0, m.author.id).cash += take; saveJ('econ.json', e0); }
        for (const f of afters) await f().catch((e) => console.error('pet after', e.message));
        const jailed = mine.filter((x) => x.impound > Date.now()).length;
        const title = take ? `🐾 YOUR CREW · +${money(take)}` : caught ? '🐾 ROUGH NIGHT FOR THE CREW' : `🐾 ${m.member.displayName.toUpperCase()}'S PETS`;
        return m.channel.send(card(take ? 0x22c55e : caught ? 0xef4444 : 0x3b82f6, title, `${lines.join('\n')}\n\n-# ${mine.length}/${MAXP} pets · \`!pets buy raccoon\` for more${jailed ? ' · `!pets bail` to spring them' : ''}`, anyArt || (caught ? 'pet_caught' : PETS[mine[0].type].art))).catch(() => {});
      }
    } catch (e) { console.error('fun3', e.message); }
  });
};
