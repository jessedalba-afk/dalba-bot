// Dalba County police scanner (#police-scanner) + Florida Man of the Day + !id card
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');
const CARDS = require('./cards');

const GENERAL = '1581325173855092817';
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const code = () => pick(['10-4', '10-31', '10-50', '10-55', '10-80', '10-99', '10-15', '10-38']);
const unit = () => `Unit ${pick(['Gator', 'Pelican', 'Flamingo', 'Iguana', 'Manatee', 'Possum'])}-${Math.floor(Math.random() * 90 + 10)}`;
const loadJ = (n, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, n), 'utf8')); } catch { return d; } };
const saveJ = (n, v) => { try { fs.writeFileSync(path.join(__dirname, n), JSON.stringify(v)); } catch {} };

// Florida Man of the Day: each card_fm2_NN.jpg with its real headline
const FMDAY = {
  '01': 'Florida man leaves his truck in traffic to dance on U.S. 1 in a construction hard hat',
  '02': "Florida man arrested after scaling a cell tower: 'You made it all the way to the top?'",
  '03': 'Florida man denied a lease drives through the dealership window',
  '04': 'Florida man breaks into a diner at night to eat soup and play the bongos',
  '05': 'Florida pilot draws a giant picture in the sky on a flight-tracking map',
  '06': 'Florida man does cartwheels while being arrested',
  '07': 'Shoplifter stuffs a chainsaw down his pants',
  '08': 'Florida teen charged with rigging the homecoming queen election',
  '09': 'Florida neighbors go to war over peacocks',
  '10': "Florida man caught wearing a sheriff's uniform at the grocery store",
  '11': 'Florida man impersonates security to get into a sold-out concert',
  '12': 'Florida man tells deputies he stopped running because he got tired',
  '13': 'Florida woman leads deputies on a chase in a stolen ambulance',
  '14': 'Florida Man steals a stealth bomber (allegedly, in our hearts)',
  '15': 'Florida Man takes a 1960s spy plane for a joyride over Miami Beach',
  '16': 'Florida Man opens a casino in his garage, with blackjack and hookers',
  '17': 'The Florida casino cruise to nowhere strikes again',
  '18': 'Florida Man runs a blackjack table on an airboat',
  '19': 'Florida Man pawns everything for a diamond grill and rings on every finger',
  '20': 'Florida man hides in a chest, uses a whiteboard to evade deputies',
  '21': "Florida man caught driving a 'Booty Patrol' truck",
  '22': 'Florida men arrested for throwing a sausage, Oreos and Nashville hot chicken',
  '23': "Florida man doing 100+ mph says he was 'late for work'",
  '24': "Florida man crashes into a giant blue rabbit sculpture",
  '25': 'Florida man upset his drunk tattoo has no color',
  '26': 'Florida man tries to escape to Cuba on a jet ski, breaks down south of Key West',
  '27': 'Eight linemen needed to hold a giant python for a selfie',
  '28': 'Hurricane blows flamingos all over Florida',
  '29': 'Submarine-shaped car spotted driving down U.S. 41',
  '30': 'Florida man hospitalized after an iguana runs into his bike',
  '31': 'Wanted felon livestreams his own arrest from a jet ski',
  '32': 'Florida man flees traffic stop, then calls 911 to brag about it',
  '33': 'Lightning strikes a septic tank and the toilet explodes',
  '34': 'Florida magnet fishermen pull crazy finds out of a canal',
  '35': 'Florida man run over by van after his dog pushes the accelerator',
  '36': 'Bears move into a Florida home',
  '37': 'Florida man dumps 30 mattresses along the street',
  '38': 'Florida man caught hiding in attic insulation',
};

function et() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 };
}

module.exports = (client) => {
  const scanner = (g) => g.channels.cache.find((c) => /police-scanner|scanner/i.test(c.name) && c.isTextBased?.());
  async function dispatch(g, text, kind) {
    const ch = scanner(g); if (!ch) return;
    const time = new Date().toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
    const files = kind ? fs.readdirSync(__dirname).filter((f) => new RegExp(`^${kind}_\\d+\\.jpg$`).test(f)) : [];
    if (!files.length) return ch.send({ content: `📻 **DALBA COUNTY DISPATCH** · ${code()} · ${time}\n> ${text}`, allowedMentions: { parse: [] } }).catch(() => {});
    const f = require('./artdeck').next(kind, files);
    const e = new EmbedBuilder().setColor(0x1e3a8a).setAuthor({ name: `📻 DALBA COUNTY DISPATCH · ${code()} · ${time}` }).setDescription(text).setImage(`attachment://${f}`);
    await ch.send({ embeds: [e], files: [new AttachmentBuilder(path.join(__dirname, f), { name: f })], allowedMentions: { parse: [] } }).catch(() => {});
  }
  module.exports.dispatch = dispatch;

  // (new members are NOT announced on the scanner, crimes only)
  client.on('guildMemberUpdate', (a, b) => {
    const before = a.communicationDisabledUntilTimestamp || 0; const after = b.communicationDisabledUntilTimestamp || 0;
    if (after > Date.now() && before <= Date.now()) dispatch(b.guild, `${unit()}: suspect **${b.displayName}** is in custody. Booking now. Somebody grab the mugshot camera.`);
  });
  // level-ups are NOT posted on the scanner (crimes only)
  client.on('dalba:bigwin', (mem, amt, game) => dispatch(mem.guild, `${unit()}: possible card counter at the casino. **${mem.displayName}** just took the house for **$${Math.round(amt).toLocaleString('en-US')}** on ${game}. Pit boss is crying.`));
  client.on('dalba:heist', (g, ids, ok, target) => dispatch(g, ok
    ? `ALL UNITS: robbery in progress at **${target}**. ${ids.length} suspects fled on jet skis. We lost them in Spring Break traffic.`
    : `${unit()}: heist at **${target}** foiled. ${ids.length} suspects in custody. One was livestreaming. Of course he was.`));
  client.on('dalba:party', (mem) => dispatch(mem.guild, `${unit()}: noise complaint at the casino. **${mem.displayName}** is throwing a VIP party with blackjack and hookers. Neighbors want in.`));

  // ambient chatter every ~2-3 hours, mentioning a recently active member
  const recent = new Map();
  client.on('messageCreate', (m) => { if (m.guild && !m.author.bot) recent.set(m.author.id, { name: m.member?.displayName || m.author.username, at: Date.now(), g: m.guild }); });
  // suspected crimes: called in, suspect never identified
  const AMBIENT = [
    Object.assign(() => `${unit()}: caller reports someone feeding Pub Subs to seagulls on Ocean Drive. Suspect fled. Seagulls now unionizing.`, { art: 'sus_seagulls' }),
    Object.assign(() => `Be on the lookout: unidentified male on a riding lawnmower headed toward the liquor store. Speed approximately 5 mph.`, { art: 'sus_mower' }),
    Object.assign(() => `${unit()}: possible suspect at Waffle House at 3am holding a chair. Gone before units arrived.`, { art: 'sus_wafflehouse' }),
    Object.assign(() => `Report of someone trying to pay for gas with Dalba Bucks. Clerk couldn't describe them. "Basically legal tender," they said.`, { art: 'sus_gas' }),
    Object.assign(() => `${unit()}: iguanas falling from trees on Main St. Unknown person catching them in a laundry basket. Last seen running.`, { art: 'sus_iguanas' }),
    Object.assign(() => `${unit()}: peacock standoff on Palm Ave. Suspect armed with a pool noodle fled on foot. Peacock is cooperating.`, { art: 'sus_peacock' }),
    Object.assign(() => `Caller reports donuts in the Publix parking lot on what looked like an HP4 made of cardboard. No plate. No suspect.`, { art: 'sus_cardboard' }),
    Object.assign(() => `${unit()}: a manatee was seen fleeing police boats with a rider on its back. Rider not identified. Again.`, { art: 'sus_manatee' }),
    Object.assign(() => `Anonymous caller reports a stolen lawn flamingo. The flamingo has also not been identified.`, { art: 'sus_flamingo' }),
    Object.assign(() => `${unit()}: shopping cart doing 40 down the I-95 on-ramp. Driver wore a bucket on his head. Unidentified.`, { art: 'sus_cart' }),
  ];
  setInterval(() => {
    const now = Date.now();
    const act = [...recent.values()].filter((x) => now - x.at < 3 * 3600e3);
    if (!act.length || Math.random() < 0.35) return;
    const x = pick(act); const am = pick(AMBIENT); dispatch(x.g, am(), am.art);
  }, 75 * 60e3);

  // Florida Man of the Day: 11am ET in general
  async function fmOfTheDay(force = false) {
    const t = et(); const st = loadJ('fmday.json', { last: '', i: -1 });
    if (!force && (st.last === t.date || t.hour < 11)) return;
    const keys = Object.keys(FMDAY).filter((k) => fs.existsSync(path.join(__dirname, `card_fm2_${k}.jpg`)));
    if (!keys.length) return;
    st.i = (st.i + 1) % keys.length; st.last = t.date; saveJ('fmday.json', st);
    const k = keys[st.i];
    for (const g of client.guilds.cache.values()) {
      const ch = await g.channels.fetch(GENERAL).catch(() => null); if (!ch) continue;
      const e = new EmbedBuilder().setColor(0xf97316).setTitle('🗞️ FLORIDA MAN OF THE DAY').setDescription(`**"${FMDAY[k]}"**\n\nReal Florida headline, starring Jesse. React 🔥 if this is the craziest one this week.`).setImage(`attachment://fm-${k}.jpg`);
      const msg = await ch.send({ embeds: [e], files: [new AttachmentBuilder(path.join(__dirname, `card_fm2_${k}.jpg`), { name: `fm-${k}.jpg` })], _keepCard: true }).catch(() => null);
      if (msg) await msg.react('🔥').catch(() => {});
    }
  }
  client.once('ready', () => { setInterval(() => fmOfTheDay().catch(() => {}), 10 * 60e3); setTimeout(() => fmOfTheDay().catch(() => {}), 45000); });

  // !id card + test commands
  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const c = (m.content || '').trim().split(/\s+/)[0].toLowerCase();
    if (c === '!id' || c === '!license') {
      const target = m.mentions.members.first() || m.member;
      const xp = loadJ('xp.json', {})[`${m.guild.id}:${target.id}`] || 0;
      const need = (l) => 5 * l * l + 50 * l + 100; let l = 0; let t = xp; while (t >= need(l)) { t -= need(l); l++; }
      const eu = (loadJ('econ.json', { users: {} }).users || {})[target.id] || { cash: 100 };
      const cash = eu.cash || 0;
      const cr = (loadJ('crime.json', { users: {} }).users || {})[target.id] || {};
      const bounty = ((loadJ('crime.json', {}).bounties || {})[target.id] || {}).total || 0;
      let status = 'FREE';
      try { if (require('./crime').jailedFor(target.id)) status = 'IN JAIL'; else { const J = require('./jobs'); if (J.busyFor(target.id)) status = 'AT WORK'; } } catch {}
      let ride = 'RUSTY MOPED';
      try { const g = ((loadJ('garage.json', { users: {} }).users || {})[target.id] || {}).active || 'moped'; const rr = require('./fun4').RIDES.find((x) => x[0] === g); if (rr) ride = rr[1].replace(/^[^A-Za-z]+/, ''); } catch {}
      const live = await require('./trade').holdings(eu); // live prices, same as the leaderboard
      const stats = { wallet: cash, bank: eu.bank || 0, stocks: live.stk, shorts: live.sh, pl: eu.tradePL || 0, gamble: (eu.won || 0) - (eu.lost || 0), stars: Math.min(5, cr.stars || 0), bounty, status, ride, loot: (cr.loot || []).length };
      const bday = (loadJ('birthdays.json', { users: {} }).users || {})[target.id];
      try {
        const png = await CARDS.idCard(target, { level: l, cash, bday, stats });
        if (png) return m.reply({ files: [new AttachmentBuilder(png, { name: 'florida-man-id.png' })], allowedMentions: { repliedUser: false } });
      } catch (e) { console.error('id card', e.message); }
    }
    const boss = m.member && (m.member.id === m.guild.ownerId || m.member.permissions.has('Administrator'));
    if (c === '!fmday' && boss) { await fmOfTheDay(true); return m.react('✅').catch(() => {}); }
    if (c === '!scannertest' && boss) { { const am = pick(AMBIENT); await dispatch(m.guild, am(), am.art); } return m.react('✅').catch(() => {}); }
  });
};
