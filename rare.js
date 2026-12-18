// Rare events for every grind command (!fish !dumpster !panhandle !dig !scrap !metaldetect)
// ~10.5% of the time one of these fires instead of the normal result: very bad 1%, bad 3%, good 5%, very good 1.5%
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');

const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return d; } };
const saveJ = (f, v) => { try { fs.writeFileSync(path.join(__dirname, f), JSON.stringify(v)); } catch (e) { console.error('save', f, e.message); } };
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const rnd = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// effect: cash [min,max] (+/-), pct (fraction of wallet lost), item (added to stash), loseItem, jail minutes
const E = {
  fish: {
    vbad: [
      { t: '🐋 YOU HOOKED A MANATEE', d: '{n} hooked a manatee. Two wildlife officers watched the whole thing from a kayak, eating sandwiches, waiting for this exact moment.', jail: 90, pct: 0.25 },
      { t: '🚨 YOU REELED IN EVIDENCE', d: '{n} reeled in a waterlogged bag from a 1998 cold case. Detectives have "a few questions." They have about 90 minutes of questions.', jail: 90 },
    ],
    bad: [
      { t: '🐦 PELICAN ROBBERY', d: 'A pelican landed on the dock, took {n}\'s cooler, the bait and the wallet, then stared at them while flying off.', cash: [-300, -100] },
      { t: '💦 FELL IN THE CANAL', d: '{n} leaned too far, fell in the canal and lost something out of their bag. An iguana watched and did nothing.', loseItem: true },
    ],
    good: [
      { t: '💵 FLOATING COOLER', d: '{n} hooked a cooler that fell off a speedboat. It was full of cash. Nobody is coming back for it.', cash: [800, 1500] },
      { t: '📺 LOCAL NEWS FAMOUS', d: '{n} caught a record bass and the local news paid for the interview. {n} said "it\'s all in the wrist" on live TV.', cash: [500, 1000] },
    ],
    vgood: [
      { t: '🏴‍☠️ SUNKEN CIGARETTE BOAT', d: '{n} snagged a sunken 80s cigarette boat. There was a safe in it. The safe was full.', cash: [6000, 15000] },
      { t: '🐟✨ THE GOLDEN TARPON', d: '{n} reeled in the Golden Tarpon. Old men at the bait shop have talked about this fish for 40 years. They\'re crying.', item: '🐟 the Golden Tarpon' },
    ],
  },
  dumpster: {
    vbad: [
      { t: '🚛 COMPACTED', d: 'The garbage truck picked up the dumpster with {n} still in it. Woke up at the landfill. The wallet did not survive the compactor.', pct: 0.4 },
      { t: '🚨 WRONG DUMPSTER', d: '{n} went dumpster diving behind the police station. They were shredding files. {n} was holding the files.', jail: 60 },
    ],
    bad: [
      { t: '🦝 THE RACCOON KING', d: 'The Raccoon King rose out of the trash, took {n}\'s shoe and some cash, and disappeared into the sewer.', cash: [-250, -80] },
      { t: '💉 TETANUS SHOT', d: '{n} got cut on a rusty grill and had to go to urgent care. The nurse said "dumpster again?" She knows them by name.', cash: [-300, -150] },
    ],
    good: [
      { t: '🎮 SEALED PS5', d: '{n} found a sealed PS5 still in the box. Somebody\'s girlfriend was VERY mad.', item: '🎮 a sealed PS5' },
      { t: '💰 BAG OF CASH', d: '{n} found a Publix bag stuffed with cash under a pizza box.', cash: [500, 1200] },
    ],
    vgood: [
      { t: '🎟️ WINNING SCRATCH-OFF', d: '{n} found a scratch-off somebody threw away without scratching the last box. It was the jackpot.', cash: [5000, 12000] },
      { t: '💎 DIAMOND NECKLACE', d: '{n} found a diamond necklace in a takeout box. A breakup happened here. A really expensive one.', item: '💎 a diamond necklace' },
    ],
  },
  panhandle: {
    vbad: [
      { t: '🚨 UNDERCOVER', d: '{n} held up a sign right next to an unmarked cop car and asked the driver for "hot dog money." He was the sergeant.', jail: 60 },
      { t: '🏎️ THE LAMBO PRANK', d: 'A guy in a Lambo held out a $100 bill, grabbed {n}\'s entire tip cup instead and drove off filming it for TikTok. It has 4 million views.', pct: 0.3 },
    ],
    bad: [
      { t: '🐦 SEAGULL ATTACK', d: 'A seagull stole {n}\'s sign, then came back for the sandwich, then came back for the cash.', cash: [-150, -50] },
      { t: '💦 SPRINKLER', d: 'A sprinkler turned on and soaked everything {n} owns. Something in the bag got ruined.', loseItem: true },
    ],
    good: [
      { t: '🎰 RETIRED LOTTERY WINNER', d: 'A retired lottery winner in a golf cart rolled up, said "I was you once" and handed {n} a stack of cash.', cash: [500, 1200] },
      { t: '⌚ TOSSED A WATCH', d: 'A guy in a Ferrari tossed {n} his watch and said "keep it, I have twelve."', item: '⌚ a gold watch' },
    ],
    vgood: [
      { t: '📱 VIRAL BILLIONAIRE', d: 'A billionaire filming a TikTok picked {n} and handed over a briefcase. The video is everywhere. {n} is famous now.', cash: [5000, 15000] },
      { t: '🎁 MYSTERY GIFT', d: 'An old lady handed {n} a gift bag and said "you remind me of my late husband." It was a Rolex. A real one.', item: '⌚ a Rolex' },
    ],
  },
  dig: {
    vbad: [
      { t: '🔥 GAS LINE', d: '{n} hit a gas line. The fire department came. The city sent a bill. The bill had a lot of numbers on it.', pct: 0.4 },
      { t: '🚨 BURIED COP CAR', d: '{n} dug up a cop car that went missing in 1994. It\'s a crime scene now. {n} is a person of interest now.', jail: 90 },
    ],
    bad: [
      { t: '💩 SEPTIC TANK', d: '{n} dug straight into the neighbor\'s septic tank. The cleanup and the new outfit weren\'t cheap.', cash: [-350, -150] },
      { t: '🐕 DOG THIEF', d: 'The neighbor\'s dog took something out of {n}\'s bag and buried it. Nobody will ever find it.', loseItem: true },
    ],
    good: [
      { t: '🫙 JAR OF SILVER', d: '{n} dug up a mason jar full of silver coins. Grandpa didn\'t trust banks.', cash: [600, 1500] },
      { t: '🪙 GOLD DOUBLOON', d: '{n} dug up a real Spanish gold doubloon.', item: '🪙 a Spanish gold doubloon' },
    ],
    vgood: [
      { t: '🏴‍☠️ PIRATE CHEST', d: '{n} dug up a real pirate chest. Full. The neighbor watched the whole time and is now digging up their own yard.', cash: [8000, 15000] },
      { t: '👑 THE PIRATE KING\'S CROWN', d: '{n} dug up a gold crown with emeralds. The museum is already calling.', item: '👑 the Pirate King\'s crown' },
    ],
  },
  scrap: {
    vbad: [
      { t: '⚡ YOU BLACKED OUT THE TOWN', d: '{n} stripped copper out of a live power substation. The whole town went dark. {n} is on the news. Twice.', jail: 120, pct: 0.25 },
      { t: '🚛 TRUCK SEIZED', d: 'The cops seized {n}\'s truck with all the scrap in it, and the cash in the glovebox.', pct: 0.35 },
    ],
    bad: [
      { t: '🧾 BOUNCED CHECK', d: 'The scrapyard paid {n} with a check. It bounced. The bank charged a fee for the bounce.', cash: [-300, -100] },
      { t: '🚗 TOWED', d: '{n} parked in a fire lane to load copper. Towed. Impound fee.', cash: [-400, -200] },
    ],
    good: [
      { t: '🟨 GOLD CONNECTORS', d: '{n} found a box of gold-plated connectors in an old server room.', cash: [700, 1500] },
      { t: '🔌 COPPER JACKPOT', d: '{n} found a whole spool of thick copper cable nobody wanted.', cash: [600, 1200] },
    ],
    vgood: [
      { t: '🏍️ BARN FIND', d: '{n} pulled a tarp off a pile of scrap and found a 1970 chopper. Original. Running.', item: '🏍️ a barn-find 1970 chopper' },
      { t: '🟫 PALLET OF COPPER', d: '{n} found a whole pallet of copper bars in an abandoned warehouse. The scrapyard guy had to call his boss.', cash: [6000, 12000] },
    ],
  },
  metaldetect: {
    vbad: [
      { t: '💣 OLD WAR MINE', d: '{n}\'s detector found an old WWII mine. The bomb squad closed the whole beach. The city billed {n} for the bomb squad.', pct: 0.4 },
      { t: '🚨 THE LIFEGUARD\'S STASH', d: '{n} dug up the lifeguard\'s hidden stash. The lifeguard said {n} planted it. The cops believed the lifeguard.', jail: 60 },
    ],
    bad: [
      { t: '🦀 CRAB', d: 'A crab clamped onto {n}\'s finger and would not let go. Urgent care.', cash: [-250, -100] },
      { t: '🌊 THE TIDE', d: 'A wave came in and took something out of {n}\'s bag.', loseItem: true },
    ],
    good: [
      { t: '📿 GOLD CHAIN', d: '{n} found a thick gold chain buried in the sand.', item: '📿 a thick gold chain' },
      { t: '🪙 COIN PILE', d: '{n} found a pile of old silver coins under the pier.', cash: [500, 1000] },
    ],
    vgood: [
      { t: '🏴‍☠️ 1715 TREASURE FLEET', d: '{n} found a cache of coins from the 1715 Spanish treasure fleet. History channel is on the way.', cash: [8000, 15000] },
      { t: '💎 EMERALD RING', d: '{n} found an emerald ring from a 1715 shipwreck.', item: '💎 a 1715 emerald ring' },
    ],
  },
};
const COLORS = { vbad: 0x7f1d1d, bad: 0xef4444, good: 0x22c55e, vgood: 0xfacc15 };
const LABEL = { vbad: '💀 VERY BAD LUCK', bad: '😬 BAD LUCK', good: '🍀 LUCKY', vgood: '💎 JACKPOT LUCK' };

function roll(key) {
  const set = E[key]; if (!set) return null;
  const r = Math.random(); const tier = r < 0.01 ? 'vbad' : r < 0.04 ? 'bad' : r < 0.09 ? 'good' : r < 0.105 ? 'vgood' : null; // very bad 1%, bad 3%, good 5%, very good 1.5%
  return tier ? { tier, ...pick(set[tier]) } : null;
}

// apply a rolled event: data changes first (sync), then the card, then jail
async function play(m, key, art) {
  const ev = roll(key); if (!ev) return false;
  const id = m.author.id; const name = m.member.displayName;
  const lines = [];
  const e0 = loadJ('econ.json', { users: {} }); const w = ((e0.users ||= {})[id] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 });
  if (ev.cash) { let n = rnd(ev.cash[0], ev.cash[1]); if (n < 0) n = -Math.min(-n, Math.max(0, w.cash)); w.cash += n; lines.push(n >= 0 ? `**+${money(n)}**` : `**-${money(-n)}**`); }
  if (ev.pct) { const n = Math.floor(Math.max(0, w.cash) * ev.pct); w.cash -= n; lines.push(`**-${money(n)}** (${Math.round(ev.pct * 100)}% of the wallet)`); }
  saveJ('econ.json', e0);
  if (ev.item || ev.loseItem) {
    const d = loadJ('crime.json', {}); d.users ||= {}; const rp = (d.users[id] ||= { stars: 0, lastStar: 0, jailUntil: 0, lastRob: 0, robbedAt: 0, shieldUntil: 0, lastSnitch: 0, stint: 0, escaped: 0, bribed: 0, lawyered: 0, loot: [] }); rp.loot ||= [];
    if (ev.item) { rp.loot.push(ev.item); lines.push(`🎒 **${ev.item}** added to your stash`); }
    if (ev.loseItem) {
      if (rp.loot.length) { const lost = rp.loot.splice(Math.floor(Math.random() * rp.loot.length), 1)[0]; lines.push(`🎒 Lost **${lost}**`); } else { const e1 = loadJ('econ.json', { users: {} }); const w1 = e1.users[id]; const n = Math.min(100, Math.max(0, w1.cash)); w1.cash -= n; saveJ('econ.json', e1); lines.push(`Nothing in the bag to lose, so it took **${money(n)}** instead`); }
    }
    saveJ('crime.json', d);
  }
  if (ev.jail) lines.push(`🚔 Booked for **${ev.jail >= 60 ? `${Math.floor(ev.jail / 60)}h${ev.jail % 60 ? ` ${ev.jail % 60}m` : ''}` : `${ev.jail}m`}**`);
  const emb = new EmbedBuilder().setColor(COLORS[ev.tier]).setAuthor({ name: LABEL[ev.tier] }).setTitle(ev.t).setDescription(`${ev.d.replace(/\{n\}/g, `**${name}**`)}\n\n${lines.join('\n')}`);
  const a = art ? art(ev.tier === 'vbad' && ev.jail ? 'chase_caught' : ev.tier === 'vgood' ? 'casino_win' : null) : null;
  if (a) emb.setImage(`attachment://${a.name}`);
  await m.channel.send({ embeds: [emb], files: a ? [a] : [] }).catch(() => {});
  if (ev.jail) { try { await require('./crime').jailMember(m.member, ev.jail, ev.t.replace(/^[^A-Z]+/, '').toLowerCase()); } catch (err) { console.error('rare jail', err.message); } }
  return true;
}

module.exports = { roll, play, E };
