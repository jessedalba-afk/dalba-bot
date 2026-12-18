// Crime: !rob, jail, wanted stars, bounties, snitching, escape, bribe, lawyer, pawn shop, bodyguard
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder, PermissionsBitField, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return d; } };
const saveJ = (f, v) => { try { fs.writeFileSync(path.join(__dirname, f), JSON.stringify(v)); } catch (e) { console.error('save', f, e.message); } };
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const rnd = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const mins = (ms) => { const m = Math.max(1, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
const MIN = 60000;
const LOOKS = ['in a ski mask and Crocs', 'in a hoodie that says nothing', 'on a stolen mobility scooter', 'wearing a fake mustache', 'in a tank top and one sandal', 'possibly a raccoon in a trench coat', 'in socks with sandals', 'last seen eating a hot dog'];
const who = () => `an unidentified suspect ${LOOKS[Math.floor(Math.random() * LOOKS.length)]}`;
const psy = (g, id, pts, why, ch) => { try { require('./psycho').add(g, id, pts, why, ch); } catch (e) { console.error('psycho', e.message); } };

// econ.json is shared with economy.js (it re-reads the file every command)
const econ = () => loadJ('econ.json', { users: {} });
const wallet = (d, id) => ((d.users ||= {})[id] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 });
const crime = () => { const d = loadJ('crime.json', {}); d.users ||= {}; d.bounties ||= {}; return d; };
const rap = (d, id) => ((d.users ||= {})[id] ||= { stars: 0, lastStar: 0, jailUntil: 0, lastRob: 0, robbedAt: 0, shieldUntil: 0, lastSnitch: 0, stint: 0, escaped: 0, bribed: 0, lawyered: 0, loot: [] });

// rotating art: rob_win_*, rob_victim_*, rob_caught_*, jail_*, jailbreak_*
const decks = {};
function art(kind) {
  if (kind && kind.includes('|')) { for (const k of kind.split('|')) { const a = art(k); if (a) return a; } return null; } // first set that has art wins
  const files = fs.readdirSync(__dirname).filter((f) => new RegExp(`^${kind}_\\d+\\.jpg$`).test(f));
  if (!files.length) return null;
  const f = require('./artdeck').next(kind, files);
  return new AttachmentBuilder(path.join(__dirname, f), { name: f });
}
const card = (color, title, desc, kind) => withArt(new EmbedBuilder().setColor(color).setTitle(title).setDescription(desc), kind);
const withArt = (e, kind) => { const a = art(kind); if (a) e.setImage(`attachment://${a.name}`); return { embeds: [e], files: a ? [a] : [] }; };

const LOOT = [
  ['🦩 a pink lawn flamingo', 120], ['🛥️ a jet ski', 900], ['😁 a gold grill', 600], ['🌭 a gas station hot dog roller', 80],
  ['🧙 a garden gnome', 60], ['🔒 a locked safe', 400], ['🗿 a manatee statue', 300], ['⌚ a Rolex', 15],
  ['📱 an iPhone', 10], ['🦚 a live peacock', 250], ['🍦 ice cream truck keys', 700], ['🎟️ a stack of scratch-offs', -1], ['🛴 a mobility scooter', 450],
  ['📺 a 75" TV', 500], ['🥋 a WWE replica belt', 350], ['🎣 a fishing boat motor', 650],
];
const ROB_LINES = [
  '{r} cornered {v} outside the Publix and walked off with **{a}**.',
  '{r} pickpocketed {v} while they were taking a selfie. **{a}** gone.',
  '{r} hit {v} with the "can I borrow your phone real quick" and dipped with **{a}**.',
  '{r} robbed {v} in broad daylight on a stolen mobility scooter. **{a}**.',
  '{r} ran off on {v} like they were the plug. **{a}**.',
  '{r} fished **{a}** out of {v}\'s back pocket with an actual fishing rod.',
];
const CAUGHT_LINES = [
  '{r} tried to rob {v} but got stuck in the doggy door.',
  '{r} livestreamed the robbery. The cops were watching.',
  '{r} tripped over a lawn flamingo mid-getaway.',
  '{r} tried to rob {v} and {v} turned out to be an off-duty cop.',
  "{r}'s getaway jet ski ran out of gas in the middle of the bay.",
  '{r} hid in a dumpster. The dumpster was in front of the police station.',
];
const SHANK = [
  'You shanked a guy with a pool noodle. He\'s fine. You gained respect.',
  'You tried to shank someone with a spork. It bent. Everyone laughed.',
  'You shanked the vending machine. It gave you a honey bun. Respect +1.',
  'You made a shank out of a toothbrush and then just... brushed your teeth with it. Growth.',
  'You challenged the biggest guy in the yard. He hugged you. You cried. Nobody talks about it.',
  'You shanked your cellmate\'s pillow. Feathers everywhere. You\'re now known as "Chicken".',
];

module.exports = (client) => {
  const isBoss = (mem) => mem && (mem.id === mem.guild.ownerId || mem.permissions.has(PermissionsBitField.Flags.Administrator));
  const findCh = (g, re) => g.channels.cache.find((c) => c.type === ChannelType.GuildText && re.test(c.name));
  const scanner = (g, text, kind) => {
    const ch = findCh(g, /police-scanner|scanner/i); if (!ch) return;
    const time = new Date().toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
    const e = new EmbedBuilder().setColor(0x1e3a8a).setAuthor({ name: `📻 DALBA COUNTY DISPATCH · ${time}` }).setDescription(text);
    ch.send({ ...withArt(e, kind || 'chase'), allowedMentions: { parse: [] } }).catch(() => {});
  };

  // stars cool off quietly: -1 every hour without a new star (no announcement)
  const cool = (r) => { if (r.stars > 0 && r.lastStar) { const lose = Math.floor((Date.now() - r.lastStar) / (60 * MIN)); if (lose > 0) { r.stars = Math.max(0, r.stars - lose); r.lastStar = Date.now(); } } };
  const starStr = (n) => (n ? '⭐'.repeat(n) : 'clean');
  const jailLeft = (r) => Math.max(0, r.jailUntil - Date.now());

  async function jailRole(g) {
    let role = g.roles.cache.find((x) => x.name === '🚔 County Jail');
    if (!role) role = await g.roles.create({ name: '🚔 County Jail', color: 0xf97316, reason: 'crime system' }).catch(() => null);
    return role;
  }
  async function jail(member, minutes, why, opts = {}) {
    const d = crime(); const r = rap(d, member.id);
    r.jailUntil = Date.now() + minutes * MIN; r.stars = 0; r.stolen = 0; r.stint++; r.escaped = 0; r.bribed = 0; r.lawyered = 0;
    r.fixedBail = opts.fixedBail || 0; r.noLawyer = !!opts.noLawyer; r.noEscape = !!opts.noEscape;
    saveJ('crime.json', d);
    const role = await jailRole(member.guild); if (role) await member.roles.add(role).catch(() => {});
    r.weekJails = (r.weekJails || 0) + 1; saveJ('crime.json', d);
    let mug = null;
    try { const png = await require('./cards').bustedCard(member.user, member.displayName, mins(minutes * MIN), why.toUpperCase().slice(0, 38)); mug = new AttachmentBuilder(png, { name: 'mugshot.png' }); } catch (e) { console.error('mugshot', e.message); }
    const jc = findCh(member.guild, /county-jail/i);
    if (jc) {
      const e = new EmbedBuilder().setColor(0xf97316).setTitle('🚔 NEW INMATE')
        .setDescription(`<@${member.id}> just got booked for **${mins(minutes * MIN)}**.\nCharge: ${why}\n\nOptions: \`!bail\` · \`!escape\` · \`!bribe 300\` · ${opts.noLawyer ? '~~!lawyer~~ (don\'t bother)' : '`!lawyer`'} · \`!shank\``);
      const pk = withArt(e, 'jail'); if (mug) pk.files.unshift(mug);
      await jc.send({ content: `<@${member.id}>`, ...pk }).catch(() => {});
    }
    if (!opts.noTrial && !/testing the system/i.test(why)) startTrial(member, minutes, why).catch(() => {});
  }
  async function release(g, id, note) {
    const d = crime(); const r = rap(d, id); r.jailUntil = 0; r.fixedBail = 0; r.noLawyer = false; r.noEscape = false; saveJ('crime.json', d);
    const mem = await g.members.fetch(id).catch(() => null);
    const role = g.roles.cache.find((x) => x.name === '🚔 County Jail');
    if (mem && role) await mem.roles.remove(role).catch(() => {});
    if (note) { const jc = findCh(g, /county-jail/i); if (jc) jc.send({ ...card(0x22c55e, '🔓 RELEASED', note, 'released'), allowedMentions: { users: [] } }).catch(() => {}); }
  }
  module.exports.jailMember = jail;
  module.exports.releaseMember = release;
  const bailCost = (r) => r.fixedBail || (500 + 25 * Math.ceil(jailLeft(r) / MIN));
  // sentence: 1 hour minimum, worse by offense, wanted stars and dollar amount, max 8h
  const OFFENSE = { robbery: 60, snitched: 75, falseReport: 60, badSnitch: 60, counterfeit: 60, swatting: 150 };
  const sentence = (kind, stars = 0, amount = 0) => Math.min(480, Math.max(60, OFFENSE[kind] + stars * 20 + Math.floor(amount / 100) * 3));

  // ---------- POLICE CHASE (after a robbery, robber picks an escape route) ----------
  const chases = new Map(); // msgId -> {robber, victim, take, bad, timer}
  const ROUTES = [['alley', '🏚️', 'Back alley'], ['highway', '🛣️', 'I-95'], ['canal', '🌊', 'Canal'], ['mall', '🛍️', 'Through the mall']];
  async function startChase(m, victim, take) {
    const routes = [...ROUTES].sort(() => Math.random() - 0.5).slice(0, 3);
    const bad = pick(routes)[0];
    const e = new EmbedBuilder().setColor(0x2563eb).setTitle('🚔 POLICE CHASE')
      .setDescription(`Sirens! Cops are on <@${m.author.id}>'s tail.\nPick an escape route in **15 seconds**. One of them has a roadblock.`);
    const a0 = art('chase'); if (a0) e.setImage(`attachment://${a0.name}`);
    const msg = await m.channel.send({ content: `<@${m.author.id}>`, embeds: [e], files: a0 ? [a0] : [], components: [] }).catch(() => null);
    if (!msg) return;
    const row = new ActionRowBuilder().addComponents(routes.map(([id, emo, label]) => new ButtonBuilder().setCustomId(`chase:${id}:${msg.id}`).setLabel(label).setEmoji(emo).setStyle(ButtonStyle.Primary)));
    await msg.edit({ components: [row] }).catch(() => {});
    const timer = setTimeout(() => { const C = chases.get(msg.id); if (C) endChase(msg, C, false, 'froze up and just sat there with the hazards on'); }, 15000);
    chases.set(msg.id, { robber: m.author.id, victim: victim.id, take, bad, timer, guild: m.guild });
  }
  async function endChase(msg, C, escaped, how) {
    chases.delete(msg.id); clearTimeout(C.timer);
    await msg.edit({ components: [] }).catch(() => {});
    const mem = await C.guild.members.fetch(C.robber).catch(() => null); const nm = mem?.displayName || 'The robber';
    if (escaped) {
      psy(C.guild, C.robber, 3, 'escaping a police chase', msg.channel);
      scanner(C.guild, `Pursuit called off. Units lost ${who()}. Suspect ${how} and got away. Identity unknown.`, 'chase_escape');
      return msg.channel.send(card(0x22c55e, '💨 GOT AWAY', `**${nm}** ${how} and lost the cops. The **${money(C.take)}** is safe.`, 'chase_escape')).catch(() => {});
    }
    const e0 = econ(); const w = wallet(e0, C.robber); const back = Math.min(C.take, w.cash); w.cash -= back; wallet(e0, C.victim).cash += back; saveJ('econ.json', e0);
    const d2 = crime(); const r2 = rap(d2, C.robber); const stars = Math.min(5, (r2.stars || 0) + 1); r2.stolen = Math.max(0, (r2.stolen || 0) - back); saveJ('crime.json', d2);
    await msg.channel.send({ ...card(0xef4444, '🚨 CAUGHT IN THE CHASE', `**${nm}** ${how} and ran straight into a roadblock.\n**${money(back)}** goes back to <@${C.victim}>.`, 'chase_caught'), allowedMentions: { users: [C.victim] } }).catch(() => {});
    scanner(C.guild, `Pursuit ended. Suspect **${nm}** in custody. Stolen cash returned to the victim.`, 'chase_caught');
    if (mem) jail(mem, sentence('robbery', stars, C.take), 'robbery + leading a police chase');
  }
  const ESC = { alley: 'cut through the back alley, hopped three fences', highway: 'floored it down I-95 doing 140', canal: 'jumped in the canal and swam for it', mall: 'sprinted through the mall food court' };

  // ---------- JURY TRIALS (chat votes after every booking) ----------
  const trials = new Map(); // msgId -> {id, guilty:Set, innocent:Set}
  async function startTrial(member, minutes, why) {
    const jc = findCh(member.guild, /county-jail/i); if (!jc) return;
    const e = new EmbedBuilder().setColor(0x7c3aed).setTitle('⚖️ JURY TRIAL')
      .setDescription(`**The People vs. ${member.displayName}**\nCharge: ${why}\nSentence: ${mins(minutes * MIN)}\n\nThe jury has **2 minutes**. Innocent = sentence cut in half. Guilty = +30 minutes.`);
    const a0 = art('jury'); if (a0) e.setImage(`attachment://${a0.name}`);
    const msg = await jc.send({ embeds: [e], files: a0 ? [a0] : [] }).catch(() => null); if (!msg) return;
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`jury:guilty:${msg.id}`).setLabel('Guilty').setEmoji('🔨').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`jury:innocent:${msg.id}`).setLabel('Innocent').setEmoji('😇').setStyle(ButtonStyle.Success));
    await msg.edit({ components: [row] }).catch(() => {});
    trials.set(msg.id, { id: member.id, name: member.displayName, guilty: new Set(), innocent: new Set() });
    setTimeout(async () => {
      const T = trials.get(msg.id); if (!T) return; trials.delete(msg.id);
      await msg.edit({ components: [] }).catch(() => {});
      const g = T.guilty.size; const i = T.innocent.size; const d3 = crime(); const r3 = rap(d3, T.id); const left = jailLeft(r3);
      if (!left) return msg.channel.send(`⚖️ Trial of **${T.name}** dismissed. They're already out.`).catch(() => {});
      if (!g && !i) return msg.channel.send(`⚖️ Nobody showed up for jury duty. **${T.name}**'s sentence stands.`).catch(() => {});
      if (i > g) { r3.jailUntil = Date.now() + Math.ceil(left / 2); saveJ('crime.json', d3); return msg.channel.send({ ...card(0x22c55e, '😇 NOT GUILTY', `The jury voted **${i}–${g}**. **${T.name}**'s sentence is cut in half: **${mins(left / 2)}** left.\nThe judge is furious.`, 'jury_innocent') }).catch(() => {}); }
      if (g > i) { r3.jailUntil += 30 * MIN; saveJ('crime.json', d3); return msg.channel.send({ ...card(0xef4444, '🔨 GUILTY', `The jury voted **${g}–${i}**. **${T.name}** gets **+30 minutes**. Total left: **${mins(left + 30 * MIN)}**.`, 'jury_guilty') }).catch(() => {}); }
      return msg.channel.send(`⚖️ Hung jury, **${g}–${i}**. **${T.name}**'s sentence stands.`).catch(() => {});
    }, 120000);
  }

  client.on('interactionCreate', async (it) => {
    if (!it.isButton()) return;
    const [kind, act, id] = it.customId.split(':');
    if (kind === 'chase') {
      const C = chases.get(id); if (!C) return it.reply({ content: 'This chase is over.', ephemeral: true }).catch(() => {});
      if (it.user.id !== C.robber) return it.reply({ content: 'Not your getaway. Stay out of it.', ephemeral: true }).catch(() => {});
      await it.deferUpdate().catch(() => {});
      return endChase(it.message, C, act !== C.bad, ESC[act] || 'ran');
    }
    if (kind === 'jury') {
      const T = trials.get(id); if (!T) return it.reply({ content: 'Court is adjourned.', ephemeral: true }).catch(() => {});
      if (it.user.id === T.id) return it.reply({ content: "You can't be on your own jury. Nice try.", ephemeral: true }).catch(() => {});
      T.guilty.delete(it.user.id); T.innocent.delete(it.user.id); (act === 'guilty' ? T.guilty : T.innocent).add(it.user.id);
      return it.reply({ content: `Vote counted: **${act === 'guilty' ? 'Guilty 🔨' : 'Innocent 😇'}**. (Guilty ${T.guilty.size} · Innocent ${T.innocent.size})`, ephemeral: true }).catch(() => {});
    }
  });

  // auto-release sweep
  client.once('ready', async () => {
    for (const g of client.guilds.cache.values()) {
      if (!findCh(g, /county-jail/i)) {
        const parent = g.channels.cache.find((c) => c.type === ChannelType.GuildCategory && /community/i.test(c.name));
        await g.channels.create({ name: '🚔・county-jail', type: ChannelType.GuildText, parent: parent?.id, topic: 'Locked up? !bail · !escape · !bribe · !lawyer · !shank' }).catch(() => {});
      }
    }
    setInterval(async () => {
      const d = crime();
      for (const [id, r] of Object.entries(d.users)) {
        if (r.jailUntil && Date.now() >= r.jailUntil) {
          for (const g of client.guilds.cache.values()) await release(g, id, `🔓 <@${id}> served their time and got released. Try not to come back.`);
        }
      }
    }, MIN);
  });

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const parts = (m.content || '').trim().split(/\s+/);
    const c = (parts[0] || '').toLowerCase();
    const cmds = ['!rob', '!bail', '!escape', '!bribe', '!lawyer', '!shank', '!stars', '!heat', '!bounty', '!bounties', '!snitch', '!pawn', '!stash', '!bodyguard', '!jailtest', '!free', '!pardon', '!shakedown', '!jail'];
    if (!cmds.includes(c)) return;
    if (['!rob', '!shank'].includes(c)) { // only hands-on crime is blocked on shift
      try { const J = require('./jobs'); const left = J.busyFor(m.author.id); if (left) { const t = Math.ceil(left / 60000); return m.reply(`🕗 You're on shift as **${J.jobOf(m.author.id).name}** for ${t >= 60 ? `${Math.floor(t / 60)}h ${t % 60}m` : `${t}m`}. Crime can wait.`).catch(() => {}); } } catch {}
    }
    // people @ the bot (also named Jesse Dalba) when they mean Jesse: point it at the real Jesse
    if (m.mentions.members.first()?.id === client.user.id) { const owner = await m.guild.members.fetch(m.guild.ownerId).catch(() => null); if (owner) { const orig = m.mentions.members; m.mentions = Object.create(m.mentions); Object.defineProperty(m.mentions, 'members', { value: { first: () => owner, has: (id) => id === owner.id || orig.has(id) } }); } }
    const d = crime(); const me = rap(d, m.author.id); cool(me);
    const name = m.member.displayName;

    try {
      // ---------- ROB ----------
      if (c === '!rob' && /^(bj|blackjack|casino|slots?|roulette|rl)$/i.test(parts[1] || '')) return; // handled in economy.js
      if (c === '!rob' && /^(bank|vault)$/i.test(parts[1] || '')) return; // handled in game2.js
      // !rob @everyone: 20% it works (10% of every wallet with $200+), fail = 3.5 days max security
      if (c === '!rob' && (/^@?(everyone|here)$/i.test(parts[1] || '') || m.mentions.everyone)) {
        if (jailLeft(me)) return m.reply(`You're in county jail for ${mins(jailLeft(me))}. \`!bail\` or \`!escape\`.`);
        const cdE = (me.lastRobAll || 0) + 24 * 60 * MIN - Date.now();
        if (cdE > 0) return m.reply(`You already tried to rob the whole server. Lay low for ${mins(cdE)}.`);
        const cd = me.lastRob + 30 * MIN - Date.now();
        if (cd > 0) return m.reply(`Lay low for ${mins(cd)}. The cops are still circling the block.`);
        me.lastRob = Date.now(); me.lastRobAll = Date.now();
        if (Math.random() < 0.2) {
          const e0 = econ(); let total = 0; let hit = 0;
          for (const [id, w] of Object.entries(e0.users || {})) {
            if (id === m.author.id || id === m.guild.ownerId || (w.cash || 0) < 200) continue;
            if (rap(d, id).shieldUntil > Date.now()) continue; // bodyguards still work
            const take = Math.floor(w.cash * 0.1); if (take < 1) continue; w.cash -= take; total += take; hit++;
          }
          wallet(e0, m.author.id).cash += total; me.stolen = (me.stolen || 0) + total; me.stars = 5; me.lastStar = Date.now();
          saveJ('econ.json', e0); saveJ('crime.json', d);
          const e = new EmbedBuilder().setColor(0x22c55e).setTitle('💰🌎 ROBBED THE ENTIRE SERVER')
            .setDescription(`**${name}** pulled it off. Hit **${hit}** ${hit === 1 ? "person" : "people"} for 10% of their wallets and walked away with **${money(total)}**.\nJesse and anyone with a bodyguard were skipped.\n\nWanted level: ${starStr(5)}`);
          await m.channel.send(withArt(e, 'robeveryone_win|rob_win'));
          scanner(m.guild, `ALL UNITS: mass robbery in progress. ${hit} victims. Suspect **${name}** got away with ${money(total)}. Nobody knows how.`, 'rob_win');
          return;
        }
        saveJ('crime.json', d);
        const e = new EmbedBuilder().setColor(0xef4444).setTitle('🚨 TRIED TO ROB EVERYONE')
          .setDescription(`**${name}** stood in the middle of the server and yelled "EVERYBODY GIVE ME YOUR MONEY."\nNobody did. Somebody called the cops. Everybody watched.\n\nBooked for **3 and a half days**. Maximum security: no bail, no lawyer, no escape.`);
        await m.channel.send(withArt(e, 'robeveryone_fail|rob_caught'));
        psy(m.guild, m.author.id, 2, 'trying to rob the whole server', m.channel);
        scanner(m.guild, `Suspect **${name}** tried to rob the entire server at once. Booked on 84 hours. Officers described it as "ambitious."`, 'rob_caught');
        return jail(m.member, 84 * 60, 'trying to rob everyone', { fixedBail: 1e9, noLawyer: true, noTrial: true, noEscape: true });
      }
      if (c === '!rob') {
        const t = m.mentions.members.first();
        if (!t || t.user.bot || t.id === m.author.id) return m.reply('Rob who? `!rob @someone`');
        if (jailLeft(me)) return m.reply(`You're in county jail for ${mins(jailLeft(me))}. \`!bail\` or \`!escape\`.`);
        const cd = me.lastRob + 30 * MIN - Date.now();
        if (cd > 0) return m.reply(`Lay low for ${mins(cd)}. The cops are still circling the block.`);
        if (t.id === m.guild.ownerId) { // Jesse: always a trap. They get nothing, Jesse robs them back, 1 hour in jail.
          me.lastRob = Date.now(); me.stars = Math.min(5, me.stars + 1); me.lastStar = Date.now();
          saveJ('crime.json', d);
          const e0 = econ(); const rw = wallet(e0, m.author.id); const fine = Math.max(0, rw.cash); // Jesse robs them back: whole wallet (bank is safe)
          rw.cash -= fine; wallet(e0, t.id).cash += fine; saveJ('econ.json', e0);
          const e = new EmbedBuilder().setColor(0xef4444).setTitle('🚨 THAT WAS A TRAP')
            .setDescription(`**${name}** tried to rob **Jesse** and walked straight into security. Got **nothing**.\n${fine ? `Then **Jesse robbed them right back** and took **${money(fine)}** — every dollar in their wallet.` : 'Jesse went to rob them back and their wallet was empty. Embarrassing.'}\n\nBooked for **1 hour** — or **${money(750)}** bail if you want out now.\n-# \`!lawyer\` will only make it worse.`)
          await m.channel.send(withArt(e, 'rob_caught'));
          psy(m.guild, m.author.id, 1, 'trying to rob Jesse', m.channel);
          scanner(m.guild, `Suspect ${who()} tried to rob Jesse Dalba personally. Jesse robbed them back and had them booked.`, 'rob_caught');
          return jail(m.member, 60, 'trying to rob Jesse', { fixedBail: 750, noLawyer: true, noTrial: true });
        }
        const vr = rap(d, t.id);
        if (vr.shieldUntil > Date.now()) { me.lastRob = Date.now(); saveJ('crime.json', d); return m.channel.send(withArt(new EmbedBuilder().setColor(0xfacc15).setTitle('🛡️ BLOCKED').setDescription(`**${name}** tried to rob ${t.displayName}... but their bodyguard Tiny stepped in and kicked **${name}** square in the nuts. 🥜💥\nRobbery cancelled. Walk it off.`), 'rob_blocked')); }
        if (vr.robbedAt + 60 * MIN > Date.now()) return m.reply(`${t.displayName} just got robbed. Let them heal.`);
        // inmates can be robbed: their wallet is just sitting in the property locker
        const e0 = econ(); const vw = wallet(e0, t.id); const mw = wallet(e0, m.author.id);
        if (vw.cash < 200) return m.reply(`${t.displayName} is broke (${money(vw.cash)}). Not worth the felony.`);
        // no minimum to rob: broke robbers can try too (if they get caught they pay what they have and do the time)
        me.lastRob = Date.now();

        let roll = Math.random();
        let success = Math.max(0.45, 0.72 - 0.04 * me.stars);
        let atWork = false; try { atWork = !!require('./jobs').busyFor(t.id); } catch {}
        if (atWork) { success = 0.5; roll = 0.12 + Math.random(); } // victim's at work: straight 50/50, no block or reverse
        if (roll < 0.05) { // reverse robbery
          const take = Math.floor(mw.cash * rnd(10, 20) / 100); mw.cash -= take; vw.cash += take; saveJ('econ.json', e0); saveJ('crime.json', d);
          const e = new EmbedBuilder().setColor(0xa855f7).setTitle('🔄 REVERSE ROBBERY')
            .setDescription(`**${name}** tried to rob <@${t.id}>... and <@${t.id}> robbed **them** instead. **-${money(take)}**\nEmbarrassing.`);
          scanner(m.guild, `Caller states **${name}** attempted a robbery and was robbed back. Units are laughing.`, 'rob_victim');
          return m.channel.send({ ...withArt(e, 'rob_victim'), allowedMentions: { users: [t.id] } });
        }
        if (roll < 0.12) { // victim blocks it
          const bill = rnd(100, 300); const pay = Math.min(bill, mw.cash); mw.cash -= pay; vw.cash += pay; saveJ('econ.json', e0); saveJ('crime.json', d);
          const e = new EmbedBuilder().setColor(0xfacc15).setTitle('🥜 BLOCKED')
            .setDescription(`**${name}** tried to rob <@${t.id}>... and got kicked **square in the nuts**. 💥\n**${name}** is on the ground and has to pay **${money(pay)}** for the ice pack. No jail, just shame.`);
          scanner(m.guild, `Caller reports a man lying in a parking lot holding his crotch. Suspect **${name}** says he "slipped."`, 'rob_blocked');
          return m.channel.send({ ...withArt(e, 'rob_blocked'), allowedMentions: { users: [t.id] } });
        }
        if (roll < 0.12 + success) {
          let pct = Math.min(35, rnd(10, 25) + me.stars * 3); let take = Math.floor(vw.cash * pct / 100);
          vw.cash -= take; mw.cash += take; me.stolen = (me.stolen || 0) + take; me.weekRobs = (me.weekRobs || 0) + 1;
          let lootTxt = '';
          if (Math.random() < 0.3) { const it = pick(LOOT); me.loot.push(it[0]); lootTxt = `\n🎒 Also grabbed ${it[0]}. \`!pawn\` it later.`; }
          let bountyTxt = '';
          const b = d.bounties[t.id]; if (b?.total) { mw.cash += b.total; bountyTxt = `\n💀 Collected the **${money(b.total)} bounty** on ${t.displayName}'s head!`; delete d.bounties[t.id]; }
          me.stars = Math.min(5, me.stars + 1); me.lastStar = Date.now(); vr.robbedAt = Date.now();
          saveJ('econ.json', e0); saveJ('crime.json', d);
          const line = atWork ? `**${name}** broke into <@${t.id}>'s place while they were stuck at work and walked off with **${money(take)}**.` : pick(ROB_LINES).replace('{r}', `**${name}**`).replace('{v}', `<@${t.id}>`).replace('{a}', money(take));
          const e = new EmbedBuilder().setColor(0x22c55e).setTitle('💰 ROBBERY')
            .setDescription(`${line}${lootTxt}${bountyTxt}\n\nWanted level: ${starStr(me.stars)}`);
          await m.channel.send({ ...withArt(e, 'rob_win'), allowedMentions: { users: [t.id] } });
          psy(m.guild, m.author.id, 3, 'robbing someone', m.channel);
          if (Math.random() < 0.5) startChase(m, t, take);
          scanner(m.guild, `Robbery reported. Victim **${t.displayName}** was hit by ${who()}. Suspect got away. Victim is "devastated and also kind of impressed."`, 'rob_win');
          t.send(withArt(new EmbedBuilder().setColor(0xef4444).setTitle('😭 YOU GOT ROBBED').setDescription(`**${name}** just robbed you for **${money(take)}** in #${m.channel.name}.\nGet revenge: \`!rob\`, \`!bounty @${name} 500\`, or \`!snitch\`. Or buy a \`!bodyguard\`.`), 'rob_victim')).catch(() => {});
          if (me.stars === 5) {
            const gen = m.guild.channels.cache.get('1581325173855092817');
            if (gen) gen.send({ content: `🚨🚨 **5-STAR WANTED: ${name}** 🚨🚨\nThis maniac is on a crime spree. Anyone who \`!snitch\`es on them gets a fat reward.`, allowedMentions: { parse: [] } }).catch(() => {});
          }
          return;
        }
        // caught
        const fine = Math.min(Math.max(0, mw.cash), Math.max(100, Math.floor(mw.cash * 0.15))); mw.cash -= fine; vw.cash += Math.floor(fine / 2);
        saveJ('econ.json', e0); saveJ('crime.json', d);
        const time = sentence('robbery', me.stars, Math.floor(vw.cash * 0.2));
        const line = pick(CAUGHT_LINES).replaceAll('{r}', `**${name}**`).replaceAll('{v}', t.displayName);
        const e = new EmbedBuilder().setColor(0xef4444).setTitle('🚨 BUSTED')
          .setDescription(`${line}\n\nFined **${money(fine)}** (half goes to ${t.displayName}) and booked into county for **${mins(time * MIN)}**.`);
        await m.channel.send(withArt(e, 'rob_caught'));
        psy(m.guild, m.author.id, 1, 'a failed robbery', m.channel);
        scanner(m.guild, `Suspect **${name}** in custody after a failed robbery. Victim **${t.displayName}** unharmed, mildly annoyed.`, 'rob_caught');
        return jail(m.member, time, `attempted robbery of ${t.displayName}`);
      }

      // ---------- JAIL ACTIONS ----------
      if (c === '!bail') {
        const t = m.mentions.members.first() || m.member; const tr = rap(d, t.id);
        if (!jailLeft(tr)) return m.reply(`${t.id === m.author.id ? "You're" : `${t.displayName} is`} not in jail.`);
        const cost = bailCost(tr); const e0 = econ(); const w = wallet(e0, m.author.id);
        if (w.cash < cost) return m.reply(`Bail is **${money(cost)}**. You have ${money(w.cash)}.`);
        w.cash -= cost; saveJ('econ.json', e0);
        await release(m.guild, t.id);
        return m.channel.send({ ...card(0x22c55e, '💸 BAILED OUT', `**${name}** posted **${money(cost)}** bail for <@${t.id}>. Free to go. Try not to come back.`, 'bail'), allowedMentions: { users: [t.id] } });
      }
      if (['!pawn', '!bodyguard', '!bounty'].includes(c) && jailLeft(me)) return m.reply(`🚔 You're in county jail for ${mins(jailLeft(me))}. No fun until you're out. \`!bail\` · \`!escape\` · \`!bribe\` · \`!lawyer\``);
      if (['!escape', '!bribe', '!lawyer'].includes(c) && !jailLeft(me)) return m.reply("You're not in jail. Yet.");
      if (c === '!escape') {
        if (me.noEscape) return m.reply('🔒 Maximum security. They welded the vents shut just for you. Sit tight.');
        if (me.escaped) return m.reply('You already tried. The guards bolted the vent shut.');
        me.escaped = 1;
        if (Math.random() < 0.4) {
          me.jailUntil = 0; me.stars = Math.min(5, 2); me.lastStar = Date.now(); saveJ('crime.json', d);
          await release(m.guild, m.author.id);
          const e = new EmbedBuilder().setColor(0x22c55e).setTitle('🏃 JAILBREAK').setDescription(`**${name}** BROKE OUT of county jail!\nWanted level: ${starStr(2)}`);
          psy(m.guild, m.author.id, 4, 'breaking out of jail', m.channel);
          scanner(m.guild, `ALL UNITS: inmate **${name}** has escaped county. Last seen heading toward the canal. Approach with snacks.`, 'jailbreak');
          return m.channel.send(withArt(e, 'jailbreak'));
        }
        me.jailUntil += jailLeft(me); saveJ('crime.json', d);
        return m.channel.send(card(0xef4444, '🚨 ESCAPE FAILED', `**${name}** got stuck halfway through the vent. The guards made popcorn and watched.\nTime doubled: **${mins(jailLeft(me))}** left.`, 'escape_fail'));
      }
      if (c === '!bribe') {
        if (me.bribed) return m.reply('The guard already took your money once. He blocked you.');
        const amt = Math.floor(Number((parts[1] || '').replace(/[$,]/g, '')));
        if (!amt || amt < 50) return m.reply('Bribe how much? `!bribe 300`');
        const e0 = econ(); const w = wallet(e0, m.author.id); if (w.cash < amt) return m.reply(`You have ${money(w.cash)}.`);
        w.cash -= amt; saveJ('econ.json', e0); me.bribed = 1;
        const r = Math.random(); const chance = Math.min(0.8, (amt / bailCost(me)) * 0.75);
        if (r < 0.15) { me.jailUntil += 20 * MIN; saveJ('crime.json', d); return m.channel.send(card(0xef4444, '👮 BRIBE BACKFIRED', `**${name}** slipped the guard **${money(amt)}**. He pocketed it... then added 20 minutes for "attempted bribery." Classic.\n**${mins(jailLeft(me))}** left.`, 'bribe')); }
        if (r < 0.15 + chance) { saveJ('crime.json', d); await release(m.guild, m.author.id); return m.channel.send(card(0x22c55e, '💵 BRIBE ACCEPTED', `A guard took **${money(amt)}** from **${name}** and "forgot" to lock the cell. Weird.`, 'bail')); }
        saveJ('crime.json', d); return m.channel.send(card(0xef4444, '👮 BRIBE TAKEN', `The guard took **${name}**'s **${money(amt)}** and said "I don't know what you're talking about." Still locked up.`, 'bribe'));
      }
      if (c === '!lawyer') {
        if (me.lawyered) return m.reply('Your lawyer stopped answering. He\'s at the dog track.');
        const e0 = econ(); const w = wallet(e0, m.author.id); const fee = rnd(50, 250);
        me.lawyered = 1;
        if (me.noLawyer) {
          const payFee = w.cash >= fee; if (payFee) { w.cash -= fee; saveJ('econ.json', e0); }
          me.jailUntil = Math.max(me.jailUntil, Date.now()) + 30 * MIN; saveJ('crime.json', d); // +30 minutes, one time only
          return m.channel.send(card(0xef4444, '⚖️ YOUR LAWYER SOLD YOU OUT', `**${name}** tried to lawyer up for robbing **Jesse**.${payFee ? ` Paid ${money(fee)} for a lawyer who` : ' Couldn’t even afford one — the public defender'} took one look at the case, called the judge personally, and got **30 more minutes** added to the sentence.\n${mins(jailLeft(me))} left. Bail's still **${money(bailCost(me))}**.`, 'lawyer_drunk'));
        }
        if (w.cash < fee) { // can't afford it: public defender
          const r = Math.random();
          if (r < 0.05) { saveJ('crime.json', d); await release(m.guild, m.author.id); return m.channel.send(card(0x22c55e, '⚖️ PUBLIC DEFENDER... WON?', `**${name}** couldn't afford a lawyer, so they got a public defender who learned the law from a YouTube video at 2x speed. Somehow it worked. Free to go.`, 'public_defender')); }
          if (r < 0.45) { me.jailUntil += 15 * MIN; saveJ('crime.json', d); return m.channel.send(card(0xef4444, '🥴 PUBLIC DEFENDER', `**${name}** couldn't afford a lawyer. The public defender showed up eating a burrito, called **${name}** by the wrong name and accidentally confessed for them. **+15 minutes.**\n${mins(jailLeft(me))} left.`, 'public_defender')); }
          if (r < 0.8) { saveJ('crime.json', d); return m.channel.send(card(0x64748b, '😴 PUBLIC DEFENDER', `**${name}** couldn't afford a lawyer. The public defender fell asleep during the hearing. Nothing changed.\n${mins(jailLeft(me))} left.`, 'public_defender')); }
          me.jailUntil = Date.now() + Math.floor(jailLeft(me) * 0.75); saveJ('crime.json', d);
          return m.channel.send(card(0x3b82f6, '⚖️ PUBLIC DEFENDER', `**${name}**'s free public defender read the wrong case file out loud and the judge got confused. Sentence cut a little. **${mins(jailLeft(me))}** left.`, 'public_defender'));
        }
        w.cash -= fee; saveJ('econ.json', e0);
        const r = Math.random();
        if (r < 0.15) { saveJ('crime.json', d); await release(m.guild, m.author.id); return m.channel.send(card(0x22c55e, '⚖️ CASE DISMISSED', `**${name}**'s ${money(fee)} lawyer found a loophole and danced on the table. Free to go.`, 'lawyer_win')); }
        if (r < 0.35) { me.jailUntil += 15 * MIN; saveJ('crime.json', d); return m.channel.send(card(0xef4444, '🍺 DRUNK LAWYER', `**${name}** paid ${money(fee)} for a lawyer who showed up hammered in flip-flops and called the judge "bro." **+15 minutes.**\n${mins(jailLeft(me))} left.`, 'lawyer_drunk')); }
        me.jailUntil = Date.now() + Math.floor(jailLeft(me) / 2); saveJ('crime.json', d);
        return m.channel.send(card(0x3b82f6, '⚖️ SENTENCE CUT', `**${name}**'s ${money(fee)} lawyer got the time cut in half. **${mins(jailLeft(me))}** left.`, 'lawyer_win'));
      }
      if (c === '!shank' && m.mentions.members.first()) { // shank someone anywhere
        const t = m.mentions.members.first();
        if (t.id === m.author.id) return m.reply('You can\'t shank yourself. Get help.');
        if (t.id !== m.guild.ownerId) psy(m.guild, m.author.id, 2, 'shanking someone', m.channel);
        if (t.id === m.guild.ownerId && !isBoss(m.member)) return m.channel.send(card(0xfacc15, '🥜 NOPE', `**${name}** tried to shank Jesse with a pool noodle. Jesse kicked them in the nuts before they got close.`, 'rob_blocked'));
        const lines = [
          `**${name}** shanked <@${t.id}> with a pool noodle. <@${t.id}> didn't even notice and kept eating their sandwich.`,
          `**${name}** went at <@${t.id}> with a spork. It bent in half. Everybody laughed. <@${t.id}> patted their head.`,
          `**${name}** shanked <@${t.id}> with a toothbrush, then got nervous and just brushed their teeth for them.`,
          `**${name}** squared up with <@${t.id}>, who just bear-hugged them until they cried.`,
          `**${name}** shanked <@${t.id}> with a pixie stick. <@${t.id}> is now just sticky.`,
          `**${name}** pulled a shank on <@${t.id}>. It was a churro. They split it.`,
        ];
        { const dh = crime(); rap(dh, t.id).hurtUntil = Date.now() + 30 * MIN; saveJ('crime.json', dh); } // victim is out of commission for 30 min
        const cry = `\n😭 <@${t.id}> is curled up crying like a little bitch. **Can't do anything for 30 minutes.**`;
        if (!jailLeft(me) && Math.random() < 0.15) {
          await m.channel.send({ ...card(0xef4444, '🚨 ASSAULT WITH A POOL NOODLE', `**${name}** shanked <@${t.id}> in broad daylight and a cop saw the whole thing. **Booked.**${cry}`, 'rob_caught'), allowedMentions: { users: [t.id] } });
          return jail(m.member, 60, `assault with a pool noodle on ${t.displayName}`);
        }
        return m.channel.send({ ...card(0xf97316, '🔪 SHANKED', pick(lines) + cry, 'shank'), allowedMentions: { users: [t.id] } });
      }
      if (c === '!shank') {
        if (!jailLeft(me)) return m.reply('Shank who? `!shank @someone`');
        psy(m.guild, m.author.id, 1, 'shanking in the yard', m.channel);
        let extra = '';
        if (Math.random() < 0.2) { const e0 = econ(); wallet(e0, m.author.id).cash += 50; saveJ('econ.json', e0); extra = ' Someone paid you **$50** in commissary to stop.'; }
        return m.channel.send(card(0xf97316, '🔪 SHANKED', `**${name}**: ${pick(SHANK)}${extra}`, 'shank'));
      }

      // ---------- STATUS / BOUNTY / SNITCH ----------
      if (c === '!stars' || c === '!heat') {
        const t = m.mentions.members.first() || m.member; const r = rap(d, t.id); cool(r); saveJ('crime.json', d);
        const b = d.bounties[t.id]?.total || 0;
        return m.reply(`**${t.displayName}** · Wanted: ${starStr(r.stars)}${jailLeft(r) ? ` · 🚔 in jail (${mins(jailLeft(r))})` : ''}${b ? ` · 💀 bounty ${money(b)}` : ''}${r.shieldUntil > Date.now() ? ' · 🛡️ bodyguard' : ''}${r.loot.length ? ` · 🎒 ${r.loot.length} stolen item(s)` : ''}`);
      }
      if (c === '!bounty') {
        const t = m.mentions.members.first(); const amt = Math.floor(Number((parts[2] || '').replace(/[$,]/g, '')));
        if (!t || t.user.bot || !amt || amt < 100) return m.reply('`!bounty @user 500` (min $100). Whoever robs them or snitches on them collects it.');
        const e0 = econ(); const w = wallet(e0, m.author.id); if (w.cash < amt) return m.reply(`You have ${money(w.cash)}.`);
        w.cash -= amt; saveJ('econ.json', e0);
        const b = (d.bounties[t.id] ||= { total: 0 }); b.total += amt; saveJ('crime.json', d);
        scanner(m.guild, `Word on the street: there's a **${money(b.total)}** price on **${t.displayName}**'s head.`, 'bounty');
        return m.channel.send({ ...card(0x111827, '💀 BOUNTY PLACED', `**${name}** put **${money(amt)}** on <@${t.id}>'s head.\nTotal bounty: **${money(b.total)}**. Rob them or \`!snitch\` on them to collect.`, 'bounty'), allowedMentions: { users: [t.id] } });
      }
      if (c === '!bounties') {
        const list = Object.entries(d.bounties).filter(([, b]) => b.total > 0).sort((a, b) => b[1].total - a[1].total).slice(0, 10);
        return m.reply({ content: list.length ? `💀 **BOUNTY BOARD**\n${list.map(([id, b], i) => `${i + 1}. <@${id}> · ${money(b.total)}`).join('\n')}` : 'No bounties. Everyone\'s being suspiciously nice.', allowedMentions: { parse: [] } });
      }
      if (c === '!snitch') {
        const t = m.mentions.members.first();
        if (!t || t.user.bot || t.id === m.author.id) return m.reply('Snitch on who? `!snitch @user`');
        if (jailLeft(me)) return m.reply('You can\'t snitch from jail. Well you can, but nobody\'s listening.');
        if (t.id === m.guild.ownerId) { // nobody snitches on Jesse
          const e0s = econ(); const ws = wallet(e0s, m.author.id); const pay = Math.min(rnd(250, 600), ws.cash); ws.cash -= pay; wallet(e0s, t.id).cash += pay; saveJ('econ.json', e0s);
          const e = new EmbedBuilder().setColor(0xef4444).setTitle('🖐️ SNITCH SLAPPED')
            .setDescription(`**${name}** tried to snitch on Jesse. Jesse walked into the police station mid-sentence and **slapped the taste out of their mouth**. 💥\n**${name}** pays Jesse **${money(pay)}** in damages. The cop didn't even look up.`);
          scanner(m.guild, `Loud slap reported at the front desk. Informant **${name}** has withdrawn his statement.`, 'snitch_slap');
          return m.channel.send(withArt(e, 'snitch_slap'));
        }
        const cd = me.lastSnitch + 60 * MIN - Date.now(); if (cd > 0) return m.reply(`The cops stopped taking your calls. Try again in ${mins(cd)}.`);
        const tr = rap(d, t.id); cool(tr);
        if (jailLeft(tr)) return m.reply(`${t.displayName} is already locked up.`);
        me.lastSnitch = Date.now();
        const boss = m.author.id === m.guild.ownerId; // Jesse never gets busted for snitching
        const backfire = () => !boss && Math.random() < 0.05; // snitching backfires very rarely (5%)
        if (!tr.stars) { // target did nothing wrong
          saveJ('crime.json', d);
          if (backfire()) { // SWAT shows up at an innocent person's house, caller goes down for it
            await m.channel.send({ ...withArt(new EmbedBuilder().setColor(0x1f2937).setTitle('🚨 SWAT RAID ON AN INNOCENT PERSON')
              .setDescription(`**${name}** called in a fake emergency on <@${t.id}>. SWAT kicked the door in and found ${t.displayName} doing absolutely nothing wrong.
The cops traced the call in 4 minutes. **${name}** is going down for it.`), 'swat'), allowedMentions: { users: [t.id] } });
            scanner(m.guild, `SWAT deployed to a residence over a bogus call. Resident innocent. Caller **${name}** taken into custody.`, 'swat');
            psy(m.guild, m.author.id, 8, 'swatting an innocent person', m.channel);
            return jail(m.member, sentence('swatting'), 'swatting an innocent person');
          }
          { // cops just take a report and do nothing
            return m.channel.send(withArt(new EmbedBuilder().setColor(0x64748b).setTitle('📋 REPORT FILED')
              .setDescription(`**${name}** called the cops on ${t.displayName}. The officer wrote it down, yawned, and went back to his donut.
Nothing happens. ${t.displayName} hasn't done anything.`), 'report'));
          }
          await m.channel.send(`🐀 **${name}** called the cops on ${t.displayName}, who hasn't done anything. Filing a false report. **Booked.**`);
          psy(m.guild, m.author.id, 2, 'filing a false police report', m.channel);
          return jail(m.member, sentence('falseReport'), 'filing a false police report');
        }
        if (boss || Math.random() < 0.6 + 0.08 * tr.stars) {
          const time = sentence('snitched', tr.stars, tr.stolen || 0); const reward = 150 * tr.stars + (d.bounties[t.id]?.total || 0);
          delete d.bounties[t.id]; saveJ('crime.json', d);
          const e0 = econ(); wallet(e0, m.author.id).cash += reward; saveJ('econ.json', e0);
          await m.channel.send({ ...withArt(new EmbedBuilder().setColor(0x3b82f6).setTitle('🐀 SNITCHED').setDescription(`**${name}** dropped a dime on <@${t.id}> (${starStr(tr.stars)}). Cops kicked the door in.\n**${name}** collects **${money(reward)}**. <@${t.id}> gets **${mins(time * MIN)}** in county.\n\nSnitches get... paid, apparently.`), 'snitch'), allowedMentions: { users: [t.id] } });
          scanner(m.guild, `Anonymous tip leads to the arrest of **${t.displayName}**. The tipster was definitely not ${name}.`, 'snitch');
          return jail(t, time, `snitched on by ${name}`);
        }
        saveJ('crime.json', d);
        if (!backfire()) return m.channel.send(`🐀 **${name}** tried to snitch on ${t.displayName}, but the tip didn't stick. Cops shrugged. Nothing happens.`);
        await m.channel.send(`🐀 **${name}** tried to snitch on ${t.displayName}, but the tip didn't stick. Now the cops are looking at **${name}**. **Booked.**`);
        return jail(m.member, sentence('badSnitch'), 'snitching badly');
      }

      // ---------- PAWN / BODYGUARD ----------
      if (c === '!stash') return m.reply(me.loot.length ? `🎒 **Your stash:**\n${me.loot.map((x, i) => `${i + 1}. ${x}`).join('\n')}\n\`!pawn\` to sell all, \`!pawn 2\` for one.` : 'Your stash is empty. Go `!rob` somebody.');
      if (c === '!pawn') {
        if (!me.loot.length) return m.reply('Nothing to pawn. Go `!rob`, `!fish`, `!dumpster` or `!panhandle`.');
        const idx = parts[1] ? Number(parts[1]) - 1 : -1;
        const items = idx >= 0 ? me.loot.splice(idx, 1) : me.loot.splice(0);
        if (!items.length) return m.reply('No item with that number. `!stash`');
        const fakeRolex = items.some((it) => it.includes('Rolex') && (it.includes('\u200b') || Math.random() < 0.5)); // Jesse's are always fake // 50/50: nobody knows until the pawn shop checks it
        if (fakeRolex) { // fake Rolex = arrested, everything confiscated
          saveJ('crime.json', d);
          const time = sentence('counterfeit', me.stars, 0);
          await m.channel.send(card(0xef4444, '🚨 BUSTED AT THE PAWN SHOP', `**${name}** tried to sell a fake Rolex that says "Rolax" on the back. The pawn guy hit the silent alarm.\nArrested for **selling counterfeit goods**. Everything in the bag got confiscated: ${items.join(', ')}.\nBooked for **${mins(time * MIN)}**.`, 'pawn_bust'));
          scanner(m.guild, `Suspect **${name}** arrested at Dalba County Pawn & Bait for trying to sell a counterfeit "Rolax." Pawn guy says "every time, man."`, 'pawn_bust');
          return jail(m.member, time, 'selling a counterfeit Rolex');
        }
        // ---- funny pawn shop punishments ----
        const stolen = items.filter((it) => LOOT.some((l) => l[0] === it));
        const pr = Math.random();
        if (stolen.length && pr < 0.06) { // undercover sting
          saveJ('crime.json', d);
          await m.channel.send(card(0xef4444, '🚨 UNDERCOVER STING', `**${name}** slid ${stolen.join(', ')} across the counter. The "pawn guy" took off his fake mustache. It was Detective Ramirez the whole time. He's been working this counter for 3 years waiting for someone this dumb.\nEverything confiscated: ${items.join(', ')}.`, 'pawn_bust'));
          scanner(m.guild, `Undercover unit at Dalba County Pawn & Bait makes an arrest. Suspect **${name}** tried to sell stolen goods to a cop wearing a mustache from Party City.`, 'pawn_bust');
          return jail(m.member, 20, 'selling stolen goods to an undercover cop');
        }
        let confiscated = null;
        if (items.length && pr >= 0.06 && pr < 0.11) { // pawn guy recognizes his own stuff
          const i2 = Math.floor(Math.random() * items.length); confiscated = items.splice(i2, 1)[0];
        }
        let total = 0; const lines = []; let trashed = false;
        const NULL_ROAST = [
          'the pawn guy looked at it, looked at {n}, and slid it back across the counter without a word',
          'the pawn guy offered $0 and a pamphlet for a therapist',
          'the pawn guy took a photo of it for his "dumbest stuff people tried to sell me" wall. {n} is on the wall now too',
          'the pawn guy called his wife over so she could laugh at it too',
          'the pawn guy asked {n} if everything is okay at home',
          'the pawn guy threw it in the trash in front of {n}, then threw away the trash can',
        ];
        for (const it of items) {
          if (require('./items').price(it) === 0) { lines.push(`${it} → **$0** (${pick(NULL_ROAST).replace(/\{n\}/g, name)})`); trashed = true; continue; }
          if (it.includes('Rolex')) { const p = rnd(1500, 4000); total += p; lines.push(`${it} → **${money(p)}** (IT WAS REAL. The pawn guy's hands are shaking)`); continue; }
          if (it.includes('iPhone')) { if (it.includes('\u200b') || Math.random() < 0.5) { lines.push(`${it} → **$0** (it was a calculator with a sticker on it. Pawn guy threw it in the trash)`); trashed = true; } else { const p = rnd(300, 800); total += p; lines.push(`${it} → **${money(p)}** (real one. Lucky.)`); } continue; }
          const base = (LOOT.find((l) => l[0] === it) || [it, require('./items').price(it) ?? 100])[1];
          let price = base < 0 ? (Math.random() < 0.1 ? rnd(500, 2000) : rnd(0, 40)) : Math.floor(base * rnd(60, 110) / 100);
          total += price; lines.push(`${it} → ${money(price)}${price === 0 ? ' (pawn guy laughed at you)' : ''}`);
        }
        let extra = '';
        if (confiscated) extra += `\n\n😡 Then the pawn guy grabbed **${confiscated}** and screamed "THIS IS MINE. THIS WAS STOLEN OUT OF MY TRUCK." He kept it. **${name}** got nothing for it and a lifetime ban from eye contact.`;
        else if (total > 0 && pr >= 0.11 && pr < 0.15) { const fee = Math.min(total, rnd(25, 100)); total -= fee; extra += `\n\n🤢 The pawn guy charged a **${money(fee)}** smell fee. "I'm gonna have to air out the whole store, man."`; }
        else if (total > 0 && pr >= 0.15 && pr < 0.18) { const half = Math.floor(total / 2); total -= half; extra += `\n\n🎟️ The pawn guy paid half of it in Chuck E. Cheese tokens. **${name}** lost **${money(half)}** and gained the ability to play Skee-Ball.`; }
        saveJ('crime.json', d); const e0 = econ(); wallet(e0, m.author.id).cash += total; saveJ('econ.json', e0);
        return m.channel.send(card(confiscated ? 0xef4444 : 0xeab308, '🏪 DALBA COUNTY PAWN & BAIT', `**${name}** sold:\n${lines.join('\n') || '(nothing)'}${extra}\n**+${money(total)}**${extra ? '' : ', no questions asked.'}`, trashed || confiscated ? 'pawn_trash' : 'pawn'));
      }
      if (c === '!bodyguard') {
        const e0 = econ(); const w = wallet(e0, m.author.id); if (w.cash < 1500) return m.reply(`A bodyguard costs **$1,500** for 24h. You have ${money(w.cash)}.`);
        w.cash -= 1500; saveJ('econ.json', e0); me.shieldUntil = Math.max(Date.now(), me.shieldUntil) + 24 * 60 * MIN; saveJ('crime.json', d);
        return m.channel.send(card(0x3b82f6, '🛡️ BODYGUARD HIRED', `**${name}** hired **Tiny** (7', 340 lbs, loves his mom, drinks juice boxes). Nobody can rob them for 24 hours.`, 'bodyguard'));
      }

      // ---------- BOSS ----------
      if (c === '!jailtest' && isBoss(m.member)) { await jail(m.member, 1, 'testing the system (allegedly)'); return m.react('🚔').catch(() => {}); }
      if (c === '!jail' && isBoss(m.member)) { // mods/Jesse: throw someone straight in, no roll
        const t = m.mentions.members.first();
        if (!t || t.user.bot || t.id === m.author.id) return m.reply('`!jail @user [minutes] [reason]` — e.g. `!jail @user 60 being annoying`');
        const mins_ = Math.max(1, Math.min(43200, Number(parts[2]) || 60)); // default 1h, cap 30 days
        const why = parts.slice(3).join(' ') || `tossed in by ${name}`;
        await jail(t, mins_, why);
        return m.channel.send({ ...card(0xf97316, '🚔 BOOKED', `**${name}** had <@${t.id}> thrown straight in county for **${mins(mins_ * MIN)}**.\nReason: ${why}`, 'jail'), allowedMentions: { users: [t.id] } });
      }
      if (c === '!pardon' && m.author.id === m.guild.ownerId) { // Jesse only: clean slate for himself or @someone
        const t = m.mentions.members.first() || m.member; const dp = crime(); const rp = rap(dp, t.id);
        const wasJailed = jailLeft(rp) > 0; rp.stars = 0; rp.hurtUntil = 0; saveJ('crime.json', dp);
        let wasWorking = false; { const J = loadJ('jobs.json', null); if (J && J.active && J.active[t.id]) { delete J.active[t.id]; saveJ('jobs.json', J); wasWorking = true; } } // pardon also walks them off the job (no pay)
        if (wasJailed) await release(m.guild, t.id, `🕊️ The governor pardoned <@${t.id}>.`);
        return m.channel.send({ ...card(0x22c55e, '🕊️ PARDONED', `Jesse signed the pardon. <@${t.id}> is ${wasJailed ? 'out of jail, ' : ''}${wasWorking ? 'off the clock, ' : ''}wanted level wiped and back in action. Clean slate.`, 'released'), allowedMentions: { users: [t.id] } });
      }
      if (c === '!free' && isBoss(m.member)) { const t = m.mentions.members.first() || m.member; await release(m.guild, t.id, `🕊️ The governor pardoned <@${t.id}>.`); return m.react('🕊️').catch(() => {}); }
      if (c === '!shakedown' && m.author.id === m.guild.ownerId) { // Jesse only, works any time: cleans them out AND throws them in jail
      const t = m.mentions.members.first();
      if (!t || t.user.bot || t.id === m.author.id) return m.reply('`!shakedown @user` takes all their money and jails them for an hour. `!shakedown @user 120` for 2 hours.').catch(() => {});
      const e0 = econ(); const vw = wallet(e0, t.id); const mw = wallet(e0, m.author.id);
      const take = Math.max(0, vw.cash) + Math.max(0, vw.bank || 0);
      vw.cash = 0; vw.bank = 0; mw.cash += take;
      saveJ('econ.json', e0);
      const already = jailLeft(rap(crime(), t.id)) > 0;
      const mins_ = Math.max(1, Math.min(43200, Number(parts.find((x, i) => i > 0 && /^\d+$/.test(x))) || 60));
      await m.channel.send({ ...card(0xef4444, '👔 SHAKEDOWN', already
        ? `Jesse walked right into county and cleaned out <@${t.id}>'s cell. Took **${money(take)}** — wallet and bank, every last cent. Guards just watched.`
        : `Jesse rolled up on <@${t.id}>, took **${money(take)}** — wallet and bank, every last cent — and had them hauled off to county for **${mins(mins_ * MIN)}**.`, 'bounty'), allowedMentions: { users: [t.id] } }).catch(() => {});
      if (!already) await jail(t, mins_, 'got shaken down by Jesse', { noTrial: true });
      return;
    }
    } catch (e) { console.error('crime', e.message); }
  });
};

module.exports.jailedFor = (id) => { const r = (loadJ('crime.json', { users: {} }).users || {})[id]; return r ? Math.max(0, (r.jailUntil || 0) - Date.now()) : 0; };
module.exports.hurtFor = (id) => { const r = (loadJ('crime.json', { users: {} }).users || {})[id]; return r ? Math.max(0, (r.hurtUntil || 0) - Date.now()) : 0; };
