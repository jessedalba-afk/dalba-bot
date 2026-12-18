// Street races (20 rides), !fish, !dumpster, !panhandle. Found items go to your stash -> !pawn
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder } = require('discord.js');

const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return d; } };
const saveJ = (f, v) => { try { fs.writeFileSync(path.join(__dirname, f), JSON.stringify(v)); } catch (e) { console.error('save', f, e.message); } };
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const rnd = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const econ = () => loadJ('econ.json', { users: {} });
const wallet = (d, id) => ((d.users ||= {})[id] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 });
const crimeD = () => { const d = loadJ('crime.json', {}); d.users ||= {}; d.bounties ||= {}; return d; };
const rapOf = (d, id) => ((d.users ||= {})[id] ||= { stars: 0, lastStar: 0, jailUntil: 0, lastRob: 0, robbedAt: 0, shieldUntil: 0, lastSnitch: 0, stint: 0, escaped: 0, bribed: 0, lawyered: 0, loot: [] });
const addLoot = (id, item) => { const d = crimeD(); const r = rapOf(d, id); (r.loot ||= []).push(item); saveJ('crime.json', d); };
const jailed = (id) => { try { return require('./crime').jailedFor(id); } catch { return 0; } };
const shift = (id) => { try { return require('./jobs').busyFor(id); } catch { return 0; } };
const hm = (ms) => { const t = Math.max(1, Math.ceil(ms / 60000)); return t >= 60 ? `${Math.floor(t / 60)}h ${t % 60}m` : `${t}m`; };
const decks = {};
function art(kind) {
  const files = fs.readdirSync(__dirname).filter((f) => new RegExp(`^${kind}_\\d+\\.jpg$`).test(f));
  if (!files.length) return null;
  const f = require('./artdeck').next(kind, files); return new AttachmentBuilder(path.join(__dirname, f), { name: f });
}
const card = (color, title, desc, kind) => { const e = new EmbedBuilder().setColor(color).setTitle(title).setDescription(desc); const a = kind ? art(kind) : null; if (a) e.setImage(`attachment://${a.name}`); return { embeds: [e], files: a ? [a] : [] }; };

// ---------- 20 rides ----------
const RIDES = [
  ['moped', '🛵 Rusty Moped', 'bike', 0, 30],
  ['minivan', '🚐 Grandma\'s Minivan', 'car', 0, 30],
  ['mobility', '🦽 Mobility Scooter', 'weird', 300, 25],
  ['golfcart', '⛳ Stolen Golf Cart', 'weird', 600, 38],
  ['mower', '🚜 Riding Lawn Mower', 'weird', 800, 36],
  ['dirtbike', '🏍️ Dirt Bike', 'bike', 1500, 50],
  ['hatchback', '🚗 Rice Rocket Hatchback', 'car', 1800, 48],
  ['icecream', '🍦 Ice Cream Truck', 'weird', 2200, 46],
  ['muscle', '🚘 Muscle Car', 'car', 3000, 58],
  ['airboat', '🌾 Swamp Airboat', 'weird', 3500, 57],
  ['cruiser', '🏍️ Chrome Cruiser', 'bike', 3800, 56],
  ['lifted', '🛻 Lifted Truck', 'car', 5000, 62],
  ['sportbike', '🏍️ Sport Bike', 'bike', 6000, 68],
  ['jetski', '🛥️ Street-Legal Jet Ski', 'weird', 7000, 64],
  ['tuner', '🏎️ Neon Tuner', 'car', 8000, 70],
  ['cop', '🚓 Retired Cop Car', 'car', 9500, 72],
  ['hp4', '🏍️ BMW HP4', 'bike', 15000, 84],
  ['supercar', '🏎️ Italian Supercar', 'car', 18000, 86],
  ['hyperbike', '🏍️ Turbo Hyperbike', 'bike', 25000, 90],
  ['rocket', '🚀 Homemade Rocket Car', 'weird', 40000, 95],
];
const R = Object.fromEntries(RIDES.map(([id, name, kind, price, speed]) => [id, { id, name, kind, price, speed }]));
const findRide = (q) => { q = (q || '').toLowerCase().replace(/[^a-z0-9]/g, ''); if (!q) return null; return RIDES.map((r) => R[r[0]]).find((r) => r.id === q || r.name.toLowerCase().replace(/[^a-z0-9]/g, '').includes(q)); };
const garage = () => loadJ('garage.json', { users: {} });
const gOf = (G, id) => ((G.users ||= {})[id] ||= { owned: ['moped', 'minivan'], active: 'moped' });

const RACE_WIN = [
  '{w} smoked {l} so bad {l} is still at the starting line.',
  '{w} won by a full block. {l} stopped for a red light. Who does that.',
  '{w} crossed the finish line doing a wheelie. {l} crossed it crying.',
  '{w} took the shortcut through a Publix parking lot and won by a mile.',
  '{w} won and {l}\'s bumper is still somewhere on I-95.',
];
const CRASHES = [
  'flipped into a kiddie pool', 'launched off a boat ramp', 'drove straight into a donut shop', 'got stuck on a palm tree', 'hit a giant pile of pool noodles',
];

// ---------- found stuff ----------
const FISH = ['🐟 a catfish with a mustache', '🐠 a lionfish', '🐟 a 40 lb grouper', '🐡 a pufferfish that looks mad at you', '🐟 a mullet', '🐠 a red snapper', '🐟 a largemouth bass', '🐡 a pufferfish', '🦈 a baby shark', '🐟 a giant tarpon'];
const JUNK = ['🩴 one flip-flop', '🎈 a deflated birthday balloon', '🥫 a can of beans (expired 2009)', '🧳 a suitcase full of wet socks', '👢 a soggy boot', '🛒 a shopping cart', '🦷 somebody\'s dentures', '📼 a VHS tape', '🚧 a traffic cone', '🩲 a pair of tighty-whities'];
const MEME = ['📀 Shrek 2 on DVD', '🌀 a fidget spinner', '🐕 a Shiba Inu plush', '🔊 a Bluetooth speaker still playing music', '🪧 a "Live Laugh Love" sign', '🐔 a rubber chicken', '🧱 an indestructible brick phone'];
const WEIRD = ['🛥️ a jet ski', '📟 an ankle monitor (still beeping)', '🎰 a slot machine'];
const DUMP = ['🧾 a CVS receipt 6 feet long', '🥡 an empty takeout box', '📎 a single paperclip', '🛞 a bald tire', '🎸 a guitar with 1 string', '🖥️ a 2003 Dell desktop', '🏆 a 3rd place bowling trophy', '🧸 a Furby that won\'t stop talking', '📺 a flat-screen TV', '🍕 half a pizza', '🪑 a gaming chair', '🧸 a creepy doll', '🎮 a broken game console', '👟 one sneaker', '🪞 a cracked mirror', '🛏️ a mattress (stained)', '🖼️ a weird painting', '🦩 a pink lawn flamingo'];
const SIGNS = [
  '"WILL RACE FOR GAS MONEY"', '"WIFE LEFT. TOOK THE JET SKI."', '"NEED $3 FOR A HOT DOG, NOT GONNA LIE"', '"EX-FLORIDA MAN. REFORMED. MOSTLY."',
  '"HONK IF YOU\'VE BEEN ROBBED IN THIS SERVER"', '"SAVING UP FOR BAIL"', '"MY RACCOON NEEDS SURGERY"', '"WHY LIE? IT\'S FOR SCRATCH-OFFS"',
];
const slug = (t) => t.replace(/[^a-zA-Z0-9 ]/g, '').trim().toLowerCase().replace(/^(a|an|the|one|somebodys|half) /, '').replace(/\s+/g, '_').slice(0, 30);
const fishArt = (key) => (fs.readdirSync(__dirname).some((f) => new RegExp(`^fish_${key}_\\d+\\.jpg$`).test(f)) ? `fish_${key}` : 'fish');
const COOL = { fish: 30, dumpster: 45, panhandle: 30 };

module.exports = (client) => {
  const races = new Map(); // msgId -> race
  const pending = new Map(); // msgId -> {winner, loser, timer}

  async function runRace(ch, a, b, amt) {
    const G = garage(); const ra = R[gOf(G, a.id).active] || R.moped; const rb = R[gOf(G, b.id).active] || R.moped;
    const crashA = Math.random() < 0.07; const crashB = Math.random() < 0.07;
    if (crashA && crashB) {
      if (amt) { const e0 = econ(); wallet(e0, a.id).cash += amt; wallet(e0, b.id).cash += amt; saveJ('econ.json', e0); }
      return ch.send(card(0x6b7280, '💥 DOUBLE CRASH', `**${a.displayName}** ${pick(CRASHES)} and **${b.displayName}** ${pick(CRASHES)}. Nobody wins.${amt ? ' Bets refunded.' : ''}`, 'race_crash')).catch(() => {});
    }
    let winner; let loser; let wr; let how;
    if (crashA || crashB) {
      [winner, loser, wr] = crashA ? [b, a, rb] : [a, b, ra];
      how = `**${loser.displayName}** ${pick(CRASHES)}. **${winner.displayName}** cruised to the win on the ${wr.name}.`;
    } else {
      const sa = ra.speed + rnd(0, 45); const sb = rb.speed + rnd(0, 45);
      [winner, loser, wr] = sa >= sb ? [a, b, ra] : [b, a, rb];
      how = `${pick(RACE_WIN).replaceAll('{w}', `**${winner.displayName}**`).replaceAll('{l}', `**${loser.displayName}**`)}\n${ra.name} vs ${rb.name}`;
    }
    const kind = crashA || crashB ? 'race_crash' : wr.kind === 'bike' ? 'race_bike' : 'race_car';
    if (amt) {
      const e0 = econ(); wallet(e0, winner.id).cash += amt * 2; saveJ('econ.json', e0);
      return ch.send({ ...card(0xf97316, '🏁 STREET RACE', `${how}\n\n<@${winner.id}> takes **${money(amt * 2)}**.`, kind), allowedMentions: { users: [winner.id] } }).catch(() => {});
    }
    // no money on the line: winner decides the loser's fate
    const msg = await ch.send({ ...card(0xf97316, '🏁 STREET RACE · NO BET', `${how}\n\n<@${winner.id}> won. What happens to **${loser.displayName}**? You have 60 seconds.`, kind), allowedMentions: { users: [winner.id] } }).catch(() => null);
    if (!msg) return;
    await msg.edit({ components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`racefate:take:${msg.id}`).setLabel('Take everything they have').setEmoji('💸').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`racefate:cops:${msg.id}`).setLabel('Call the cops').setEmoji('🚔').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`racefate:let:${msg.id}`).setLabel('Let them go').setEmoji('🤝').setStyle(ButtonStyle.Secondary),
    )] }).catch(() => {});
    const timer = setTimeout(() => { if (pending.delete(msg.id)) msg.edit({ components: [] }).catch(() => {}); }, 60000);
    pending.set(msg.id, { winner, loser, timer });
  }

  client.on('interactionCreate', async (i) => {
    if (!i.isButton()) return;
    const [kind, act, id] = i.customId.split(':');
    if (kind === 'race') {
      const Rc = races.get(id); if (!Rc) return i.reply({ content: 'This race is over.', ephemeral: true }).catch(() => {});
      if (i.user.id !== Rc.b.id && !(act === 'no' && i.user.id === Rc.a.id)) return i.reply({ content: 'This race isn\'t yours.', ephemeral: true }).catch(() => {});
      races.delete(id); clearTimeout(Rc.timer);
      if (act === 'no') return i.update({ content: `🐔 **${Rc.b.displayName}** chickened out of the race.`, components: [] }).catch(() => {});
      if (Rc.amt) {
        const e0 = econ(); const wa = wallet(e0, Rc.a.id); const wb = wallet(e0, Rc.b.id);
        if (wa.cash < Rc.amt || wb.cash < Rc.amt) return i.update({ content: 'Someone doesn\'t have the cash anymore. Race cancelled.', components: [] }).catch(() => {});
        wa.cash -= Rc.amt; wb.cash -= Rc.amt; saveJ('econ.json', e0);
      }
      await i.update({ content: `🚦 **${Rc.b.displayName}** accepted${Rc.amt ? ` the **${money(Rc.amt)}** wager (${money(Rc.amt * 2)} pot)` : ' a race for pride'}. 3... 2... 1... **GO!** ${Rc.a.displayName} vs ${Rc.b.displayName}`, components: [] }).catch(() => {});
      return runRace(i.channel, Rc.a, Rc.b, Rc.amt);
    }
    if (kind === 'racefate') {
      const P = pending.get(id); if (!P) return i.reply({ content: 'Too late, they already left.', ephemeral: true }).catch(() => {});
      if (i.user.id !== P.winner.id) return i.reply({ content: 'Only the winner decides.', ephemeral: true }).catch(() => {});
      pending.delete(id); clearTimeout(P.timer); await i.update({ components: [] }).catch(() => {});
      const W = P.winner; const L = P.loser;
      if (act === 'let') return i.channel.send(`🤝 **${W.displayName}** let **${L.displayName}** walk. Respect.`).catch(() => {});
      if (act === 'take') {
        try { require('./psycho').add(i.guild, W.id, 2, 'robbing a race loser blind', i.channel); } catch {}
        const e0 = econ(); const lw = wallet(e0, L.id); const cash = Math.max(0, lw.cash); lw.cash -= cash; wallet(e0, W.id).cash += cash; saveJ('econ.json', e0);
        const d = crimeD(); const lr = rapOf(d, L.id); const wr2 = rapOf(d, W.id); const stuff = (lr.loot || []).splice(0); (wr2.loot ||= []).push(...stuff); saveJ('crime.json', d);
        return i.channel.send({ ...card(0x22c55e, '💸 LOSER PAYS UP', `**${W.displayName}** emptied **${L.displayName}**'s pockets: **${money(cash)}**${stuff.length ? ` plus ${stuff.length} item${stuff.length > 1 ? 's' : ''} from their stash (${stuff.slice(0, 5).join(', ')}${stuff.length > 5 ? '...' : ''})` : ''}.\n${cash === 0 && !stuff.length ? 'They had nothing. Just lint and a bus pass.' : 'Should\'ve stayed home.'}`, 'race_take'), allowedMentions: { users: [L.id] } }).catch(() => {});
      }
      if (act === 'cops') {
        if (Math.random() < 0.5) {
          try { require('./psycho').add(i.guild, W.id, 2, 'street racing', i.channel); require('./psycho').add(i.guild, L.id, 2, 'street racing', i.channel); } catch {}
          await i.channel.send(card(0xef4444, '🚔 BOTH OF YOU ARE GOING DOWN', `**${W.displayName}** called the cops on **${L.displayName}**... and the cops asked who the other street racer was. **Both** of you are booked for street racing. Genius.`, 'race_cops')).catch(() => {});
          try { const jail = require('./crime').jailMember; if (jail) { await jail(W, 60, 'illegal street racing (called the cops on himself)'); await jail(L, 60, 'illegal street racing'); } } catch (e) { console.error('race jail', e.message); }
          return;
        }
        return i.channel.send(card(0x64748b, '📞 NOBODY CAME', `**${W.displayName}** called the cops. They put him on hold, then hung up. **${L.displayName}** got away clean.`, 'race_nocops')).catch(() => {});
      }
    }
  });

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const parts = (m.content || '').trim().split(/\s+/); const c = (parts[0] || '').toLowerCase();
    if (!['!race', '!garage', '!rides', '!buyride', '!ride', '!fish', '!dumpster', '!panhandle'].includes(c)) return;
    const name = m.member.displayName;
    const busy = c !== '!garage' && c !== '!rides';
    if (busy) {
      const j = jailed(m.author.id); if (j) return m.reply(`You're in county jail for ${hm(j)}. \`!bail\` or \`!escape\`.`).catch(() => {});
      const s = c !== '!buyride' && shift(m.author.id); if (s) return m.reply(`🕗 You're on shift for ${hm(s)}. That can wait.`).catch(() => {});
    }
    try {
      // ---------- GARAGE ----------
      if (c === '!garage' || c === '!rides') {
        const G = garage(); const g = gOf(G, m.author.id); saveJ('garage.json', G);
        const line = (r) => `${g.owned.includes(r.id) ? (g.active === r.id ? '🟢' : '✅') : '▫️'} ${r.name} · speed **${r.speed}** · ${r.price ? money(r.price) : 'free'}`;
        const list = RIDES.map((r) => R[r[0]]);
        const e = new EmbedBuilder().setColor(0xf97316).setTitle(`🏁 ${name}'s Garage`)
          .setDescription(`Riding: **${R[g.active].name}**\n🟢 riding · ✅ owned · ▫️ for sale\n\n${list.map(line).join('\n')}\n\n\`!buyride supercar\` · \`!ride hp4\` · \`!race @user 500\` (or no amount to race for pride)`);
        return m.reply({ embeds: [e] }).catch(() => {});
      }
      if (c === '!buyride') {
        const r = findRide(parts.slice(1).join('')); if (!r) return m.reply('Which ride? Check `!garage`.').catch(() => {});
        const G = garage(); const g = gOf(G, m.author.id);
        if (g.owned.includes(r.id)) return m.reply(`You already own the ${r.name}. \`!ride ${r.id}\``).catch(() => {});
        const e0 = econ(); const w = wallet(e0, m.author.id); if (w.cash < r.price) return m.reply(`The ${r.name} costs **${money(r.price)}**. You have ${money(w.cash)}.`).catch(() => {});
        w.cash -= r.price; saveJ('econ.json', e0); g.owned.push(r.id); g.active = r.id; saveJ('garage.json', G);
        return m.reply(`🔑 **${name}** bought the **${r.name}** (speed ${r.speed}) and is riding it now.`).catch(() => {});
      }
      if (c === '!ride') {
        const r = findRide(parts.slice(1).join('')); const G = garage(); const g = gOf(G, m.author.id);
        if (!r || !g.owned.includes(r.id)) return m.reply('You don\'t own that. Check `!garage`.').catch(() => {});
        g.active = r.id; saveJ('garage.json', G); return m.reply(`🔑 Now riding the **${r.name}**.`).catch(() => {});
      }
      // ---------- RACE ----------
      if (c === '!race') {
        const t = m.mentions.members.first(); const amt = Math.floor(Number(parts.find((p) => /^\d+$/.test(p))) || 0);
        if (!t || t.user.bot || t.id === m.author.id) return m.reply('`!race @user 500` to race for cash, or `!race @user` to race for pride (winner decides your fate).').catch(() => {});
        if (amt && amt < 50) return m.reply('Minimum bet is $50, or leave the amount off to race for pride.').catch(() => {});
        if (jailed(t.id)) return m.reply(`${t.displayName} is in jail.`).catch(() => {});
        if (shift(t.id)) return m.reply(`${t.displayName} is stuck at work.`).catch(() => {});
        if (amt) { const e0 = econ(); if (wallet(e0, m.author.id).cash < amt) return m.reply(`You only have ${money(wallet(e0, m.author.id).cash)}.`).catch(() => {}); if (wallet(e0, t.id).cash < amt) return m.reply(`${t.displayName} can't cover ${money(amt)}.`).catch(() => {}); }
        const G = garage(); const ra = R[gOf(G, m.author.id).active]; const rb = R[gOf(G, t.id).active]; saveJ('garage.json', G);
        const msg = await m.channel.send({ content: `🏁 <@${t.id}>, **${name}** (${ra.name}) wants to race you (${rb.name}) ${amt ? `for **${money(amt)}**` : '**for pride**. No bet: the winner decides what happens to the loser'}. 60 seconds.`, allowedMentions: { users: [t.id] } });
        const timer = setTimeout(() => { if (races.delete(msg.id)) msg.edit({ content: `🐔 ${t.displayName} never showed up. Race off.`, components: [] }).catch(() => {}); }, 60000);
        races.set(msg.id, { a: m.member, b: t, amt, timer });
        return msg.edit({ components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`race:yes:${msg.id}`).setLabel(amt ? `Accept ${money(amt)} race` : 'Accept race for pride (no bet)').setEmoji('🏁').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId(`race:no:${msg.id}`).setLabel('Chicken out').setEmoji('🐔').setStyle(ButtonStyle.Secondary),
        )] }).catch(() => {});
      }
      // ---------- FISH / DUMPSTER / PANHANDLE ----------
      const key = c.slice(1); const T = loadJ('grind.json', { users: {} }); const u = ((T.users ||= {})[m.author.id] ||= {});
      const left = (u[key] || 0) + COOL[key] * 60000 - Date.now();
      if (left > 0) return m.reply(`Take a break. You can ${key} again in ${hm(left)}.`).catch(() => {});
      u[key] = Date.now(); saveJ('grind.json', T);
      if (await require('./rare').play(m, key, art)) return; // rare very bad / bad / good / very good event
      const give = (n) => { const e0 = econ(); wallet(e0, m.author.id).cash += n; saveJ('econ.json', e0); };
      const take = (n) => { const e0 = econ(); const w = wallet(e0, m.author.id); const x = Math.min(n, Math.max(0, w.cash)); w.cash -= x; saveJ('econ.json', e0); return x; };
      const r = Math.random();
      if (c === '!fish') {
        if (r < 0.40) { const f = pick(FISH); addLoot(m.author.id, f); return m.channel.send(card(0x0ea5e9, '🎣 GONE FISHING', `**${name}** reeled in **${f}**! 🎒 Added to your stash. \`!pawn\` it at the bait shop.`, fishArt(slug(f)))).catch(() => {}); }
        if (r < 0.60) { const j = pick(JUNK); addLoot(m.author.id, j); return m.channel.send(card(0x64748b, '🎣 GONE FISHING', `**${name}** felt a huge tug... and pulled up **${j}**. 🎒 It's in your stash. Maybe the pawn guy wants it.`, fishArt(slug(j)))).catch(() => {}); }
        if (r < 0.70) { const x = pick(MEME); addLoot(m.author.id, x); return m.channel.send(card(0xa855f7, x.includes('Shrek') ? '📀 LEGENDARY CATCH' : '🎣 WAIT, WHAT?', x.includes('Shrek') ? `**${name}** reeled in **Shrek 2 on DVD**. Still sealed. This is the greatest day in Dalba County history. 🎒 Added to your stash.` : `**${name}** reeled in **${x}** out of the canal. Florida, man. 🎒 Added to your stash.`, fishArt(slug(x)))).catch(() => {}); }
        if (r < 0.80) { const n = rnd(100, 600); give(n); return m.channel.send(card(0x22c55e, '🎣 GONE FISHING', `**${name}** hooked a waterproof wallet stuffed with **${money(n)}**. Finders keepers.`, fishArt('wallet'))).catch(() => {}); }
        if (r < 0.88) { const w = pick(WEIRD); addLoot(m.author.id, w); return m.channel.send(card(0xa855f7, '🎣 WHAT IS THAT', `**${name}** somehow reeled in **${w}**. Florida canals, man. 🎒 Added to your stash.`, fishArt(slug(w)))).catch(() => {}); }
        if (r < 0.91) { const n = rnd(1000, 3000); give(n); return m.channel.send(card(0xfacc15, '🏴‍☠️ SUNKEN TREASURE', `**${name}** pulled up an old treasure chest. **+${money(n)}**. Somebody call Nat Geo.`, fishArt('treasure'))).catch(() => {}); }
        return m.channel.send(card(0x64748b, '🎣 GONE FISHING', `**${name}** sat there for 3 hours. A pelican stole the bait, the cooler and the will to live. Nothing.`, fishArt('nothing'))).catch(() => {});
      }
      if (c === '!dumpster') {
        if (r < 0.12) { const n = take(rnd(20, 80)); return m.channel.send(card(0xef4444, '🦝 RACCOON ATTACK', `**${name}** climbed in and a raccoon defended its home like a Navy SEAL. Vet bill: **-${money(n)}**.`, 'dumpster')).catch(() => {}); }
        if (r < 0.16) { const n = rnd(500, 2500); give(n); return m.channel.send(card(0xfacc15, '💼 JACKPOT', `**${name}** found a briefcase full of cash in the dumpster. **+${money(n)}**. Don't ask questions.`, 'dumpster')).catch(() => {}); }
        if (r < 0.36) { const n = rnd(5, 40); give(n); return m.channel.send(card(0x22c55e, '🥫 CAN COLLECTOR', `**${name}** fished out a bag of cans and cashed them in for **${money(n)}**. Honest work.`, 'dumpster')).catch(() => {}); }
        const items = [pick(DUMP)]; if (Math.random() < 0.3) items.push(pick(DUMP)); items.forEach((it) => addLoot(m.author.id, it));
        return m.channel.send(card(0x84cc16, '🗑️ DUMPSTER DIVING', `**${name}** went elbow-deep behind the strip mall and found **${items.join('** and **')}**. 🎒 Added to your stash. \`!pawn\` it.`, 'dumpster')).catch(() => {});
      }
      if (c === '!panhandle') {
        const sign = pick(SIGNS);
        if (r < 0.12) return m.channel.send(card(0xef4444, '🥤 SPLASHED', `**${name}** held up ${sign} and a lifted truck threw a full Big Gulp at them. **$0**, sticky.`, 'panhandle')).catch(() => {});
        if (r < 0.18) return m.channel.send(card(0x64748b, '🚓 MOVE ALONG', `**${name}** held up ${sign} and a cop told them to move along. **$0**.`, 'panhandle')).catch(() => {});
        if (r < 0.28) { const n = rnd(200, 500); give(n); return m.channel.send(card(0xfacc15, '💵 BIG TIPPER', `**${name}** held up ${sign} and a guy in a convertible handed over **${money(n)}** out of pure pity.`, 'panhandle')).catch(() => {}); }
        if (r < 0.40) { const it = pick(['🌭 a half-eaten hot dog', '🕶️ knockoff sunglasses', '🧢 a sweaty trucker hat', '🧀 a single Kraft single', '🪙 a Chuck E. Cheese token', '🎫 an expired bus pass']); addLoot(m.author.id, it); return m.channel.send(card(0x84cc16, '🎁 NOT CASH BUT OK', `**${name}** held up ${sign} and someone tossed them **${it}** instead of money. 🎒 Added to your stash.`, 'panhandle')).catch(() => {}); }
        const n = rnd(5, 150); give(n);
        return m.channel.send(card(0x22c55e, '🪧 PANHANDLING', `**${name}** worked the stoplight with a sign that said ${sign}.\nMade **${money(n)}** in loose change.`, 'panhandle')).catch(() => {});
      }
    } catch (e) { console.error('fun4', e); }
  });
};
module.exports.RIDES = RIDES;
