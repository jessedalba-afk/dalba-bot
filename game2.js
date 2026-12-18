// !dig · !scrap · !metaldetect · weekly !mysterybox · !rob bank (crew vault heist) · !roulette (fair odds)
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
const MIN = 60000; const HOUR = 3600e3;
function art(kind) {
  if (kind && kind.includes('|')) { for (const k of kind.split('|')) { const a = art(k); if (a) return a; } return null; }
  if (!kind) return null;
  if (/\.jpg$/.test(kind)) return fs.existsSync(path.join(__dirname, kind)) ? new AttachmentBuilder(path.join(__dirname, kind), { name: kind }) : null;
  const files = fs.readdirSync(__dirname).filter((f) => new RegExp(`^${kind}_\\d+\\.jpg$`).test(f));
  if (!files.length) return null;
  const f = require('./artdeck').next(kind, files); return new AttachmentBuilder(path.join(__dirname, f), { name: f });
}
const card = (color, title, desc, kind) => { const e = new EmbedBuilder().setColor(color).setTitle(title).setDescription(desc); const a = art(kind); if (a) e.setImage(`attachment://${a.name}`); return { embeds: [e], files: a ? [a] : [] }; };
const G2 = () => loadJ('game2.json', { users: {}, vault: {} });
const g2u = (S, id) => ((S.users ||= {})[id] ||= {});
const inCasino = (ch) => /casino/i.test(ch?.name || '') || /casino/i.test(ch?.parent?.name || '');

// ---------- loot tables (prices live in items.js so !pawn knows them) ----------
const DIG = ['🪨 a regular rock', '🪱 a worm named Steve', '🍗 a KFC chicken bone', '🧸 a buried Beanie Baby (soaking wet)', '🦴 a suspicious bone', '🥫 a 1987 time capsule (mostly Tab soda)', '🗝️ a rusty skeleton key', '🏺 a clay pot full of bottle caps', '🪖 an old army helmet', '🧳 a buried suitcase of Beanie Babies'];
const DIG_RARE = ['💍 a wedding ring with a note that says NEVER AGAIN', '📦 a sealed Nintendo 64', '🪙 a Spanish gold doubloon'];
const DIG_LEGEND = ['🦕 a dinosaur bone'];
const SCRAP = ['🧱 a single brick', '🚽 a toilet', '🔋 a car battery', '🔌 a spool of copper wire', '🚿 a bag of brass plumbing', '🪜 an aluminum ladder', '📡 an old satellite dish', '⚙️ a catalytic converter'];
const METAL = ['🧷 a safety pin', '🥫 a crushed Pepsi can', '💍 a Ring Pop ring (already eaten)', '📡 a metal detector somebody else lost', '🔑 car keys to a 2004 Kia', '🥫 400 bottle caps', '💍 a class ring from 1994', '⚓ a tiny anchor', '🪙 a 1964 silver dollar', '📱 a sandy iPhone', '⌚ a gold watch'];
const METAL_RARE = ['🔔 a sunken ship\'s bell'];
const BOX_JUNK = ['🥤 4,000 empty Monster cans', '👰 eleven wedding dresses', '🧍 a mannequin wearing your exact outfit', '📚 every phone book from 1998', '🧦 one sock (crusty)', '🎄 a box of broken Christmas lights'];
const BOX_MID = ['🛥️ a jet ski', '🖼️ a weird painting', '🎰 a slot machine', '📺 a flat-screen TV'];

const COOL = { dig: 40, scrap: 60, metaldetect: 40 };

module.exports = (client) => {
  const lastSeen = new Map(); // who's "home" (chatted recently) for the bank heist
  const heists = new Set(); // one bank heist at a time per channel

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    lastSeen.set(m.author.id, Date.now());
    const parts = (m.content || '').trim().split(/\s+/);
    let c = (parts[0] || '').toLowerCase();
    if (c === '!metal' || c === '!metaldetector' || c === '!detect') c = '!metaldetect';
    if (c === '!mystery' || c === '!box') c = '!mysterybox';
    const robBank = c === '!rob' && /^(bank|vault)$/i.test(parts[1] || '');
    if (!['!dig', '!scrap', '!metaldetect', '!mysterybox', '!roulette', '!rl', '!hit', '!hitman'].includes(c) && !robBank) return;
    const name = m.member.displayName; const me = m.author.id;
    try {
      const j = jailed(me); if (j) return m.reply(`🚔 You're in county jail for ${hm(j)}. \`!bail\` or \`!escape\`.`).catch(() => {});
      const s = shift(me); if (s) return m.reply(`🕗 You're on shift for ${hm(s)}. That can wait.`).catch(() => {});
      const give = (n) => { const e0 = econ(); wallet(e0, me).cash += n; saveJ('econ.json', e0); };
      const take = (n) => { const e0 = econ(); const w = wallet(e0, me); const x = Math.min(n, Math.max(0, w.cash)); w.cash -= x; saveJ('econ.json', e0); return x; };
      const lockUp = async (minutes, why) => { try { await require('./crime').jailMember(m.member, minutes, why); } catch (e) { console.error('game2 jail', e.message); } };

      // ---------- grind commands ----------
      if (['!dig', '!scrap', '!metaldetect'].includes(c)) {
        const key = c.slice(1); const T = loadJ('grind.json', { users: {} }); const u = ((T.users ||= {})[me] ||= {});
        const left = (u[key] || 0) + COOL[key] * MIN - Date.now();
        if (left > 0) return m.reply(`Your back hurts. You can ${key === 'metaldetect' ? 'metal detect' : key} again in ${hm(left)}.`).catch(() => {});
        u[key] = Date.now(); saveJ('grind.json', T);
        if (await require('./rare').play(m, key, art)) return; // rare very bad / bad / good / very good event
        const r = Math.random();

        if (c === '!dig') {
          if (r < 0.10) return m.channel.send(card(0x64748b, '🕳️ DIGGING', `**${name}** dug a hole 6 feet deep and found... more dirt. A neighbor watched the whole time eating a Hot Pocket. **Nothing.**`, 'dig|dumpster')).catch(() => {});
          if (r < 0.16) { const n = take(rnd(50, 300)); return m.channel.send(card(0xef4444, '💦 YOU HIT THE SPRINKLER LINE', `**${name}** put a shovel straight through the HOA's sprinkler main. Karen has already called it in. Fine: **-${money(n)}**.`, 'dig|dumpster')).catch(() => {}); }
          if (r < 0.21) {
            await m.channel.send(card(0xef4444, '🚨 THE COPS WANT A WORD', `**${name}** dug up a mannequin dressed exactly like the mayor, wrapped in a tarp. It's fake. The cops still want to know why **${name}** was digging in the mayor's backyard at 3am.`, 'dig_bust|chase_caught')).catch(() => {});
            return lockUp(30, 'digging in the mayor\'s backyard at 3am');
          }
          if (r < 0.33) { const n = rnd(50, 400); give(n); return m.channel.send(card(0x22c55e, '💰 BURIED CASH', `**${name}** dug up a coffee can somebody's grandpa buried in 1979. **+${money(n)}**. Grandpa did not trust banks.`, 'dig|dumpster')).catch(() => {}); }
          if (r < 0.41) {
            const S = G2(); const u2 = g2u(S, me); u2.map = (u2.map || 0) + 1;
            if (u2.map >= 4) {
              u2.map = 0; saveJ('game2.json', S); const n = rnd(3000, 8000); give(n);
              return m.channel.send(card(0xfacc15, '🏴‍☠️ X MARKS THE SPOT', `**${name}** found the 4th treasure map piece, taped it together with Scotch tape and dug where the X was. A real pirate chest. **+${money(n)}**.`, 'dig_treasure|fish_treasure')).catch(() => {});
            }
            saveJ('game2.json', S);
            return m.channel.send(card(0xa855f7, '🗺️ TREASURE MAP PIECE', `**${name}** dug up a torn piece of an old treasure map. **${u2.map}/4** pieces. Find all 4 and the treasure is yours.`, 'dig|dumpster')).catch(() => {});
          }
          const it = r < 0.43 ? pick(DIG_LEGEND) : r < 0.55 ? pick(DIG_RARE) : pick(DIG);
          addLoot(me, it);
          const title = DIG_LEGEND.includes(it) ? '🦕 LEGENDARY FIND' : DIG_RARE.includes(it) ? '✨ RARE FIND' : '🕳️ DIGGING';
          return m.channel.send(card(DIG_LEGEND.includes(it) ? 0xfacc15 : DIG_RARE.includes(it) ? 0xa855f7 : 0x84cc16, title, `**${name}** dug up **${it}**. 🎒 Added to your stash. \`!pawn\` it.`, 'dig|dumpster')).catch(() => {});
        }

        if (c === '!scrap') {
          if (r < 0.14) {
            await m.channel.send(card(0xef4444, '🚨 WRONG BUILDING', `**${name}** spent 3 hours stripping copper out of an "abandoned" building. It was the police training facility. They were doing a training exercise. **${name}** was the exercise.`, 'scrap_bust|chase_caught')).catch(() => {});
            return lockUp(45, 'stripping copper out of the police training facility');
          }
          if (r < 0.24) { const n = take(rnd(50, 150)); return m.channel.send(card(0xef4444, '⚡ ZAPPED', `**${name}** grabbed a wire that was very much still live. Eyebrows gone. Hair standing straight up. Urgent care: **-${money(n)}**.`, 'scrap|dumpster')).catch(() => {}); }
          if (r < 0.34) return m.channel.send(card(0x64748b, '🏚️ PICKED CLEAN', `**${name}** showed up to scrap the old Blockbuster. Three other guys were already there with a truck. They waved. **Nothing.**`, 'scrap|dumpster')).catch(() => {});
          if (r < 0.44) { const n = rnd(300, 900); give(n); return m.channel.send(card(0x22c55e, '🚛 BIG SCRAP HAUL', `**${name}** filled a whole pickup with copper and took it to the scrapyard. Paid in cash, no ID needed. **+${money(n)}**.`, 'scrap|dumpster')).catch(() => {}); }
          const items = [pick(SCRAP)]; if (Math.random() < 0.3) items.push(pick(SCRAP)); items.forEach((it) => addLoot(me, it));
          return m.channel.send(card(0x84cc16, '🔧 SCRAPPING', `**${name}** pulled **${items.join('** and **')}** out of an abandoned strip mall. 🎒 Added to your stash. \`!pawn\` it.`, 'scrap|dumpster')).catch(() => {});
        }

        if (c === '!metaldetect') {
          if (r < 0.10) return m.channel.send(card(0x64748b, '📡 BEEP BEEP BEEP', `**${name}** dug for 20 minutes because the detector was screaming. It was a Pepsi can. Then another Pepsi can. Then **${name}**'s own car keys. **Nothing.**`, 'metal|dumpster')).catch(() => {});
          if (r < 0.14) { const n = take(50); return m.channel.send(card(0xef4444, '🏖️ LIFEGUARD SAID NO', `**${name}** dug a hole so big next to a family's beach towel that the lifeguard wrote them a ticket. **-${money(n)}**.`, 'metal|dumpster')).catch(() => {}); }
          if (r < 0.30) { const n = rnd(20, 200); give(n); return m.channel.send(card(0x22c55e, '🪙 LOOSE CHANGE', `**${name}** swept the beach and found a pile of coins under the pier. **+${money(n)}**.`, 'metal|dumpster')).catch(() => {}); }
          const it = r < 0.34 ? pick(METAL_RARE) : pick(METAL); addLoot(me, it);
          return m.channel.send(card(METAL_RARE.includes(it) ? 0xa855f7 : 0x84cc16, METAL_RARE.includes(it) ? '✨ RARE FIND' : '📡 METAL DETECTING', `**${name}** waved a metal detector around the beach like a weirdo and found **${it}**. 🎒 Added to your stash. \`!pawn\` it.`, 'metal|dumpster')).catch(() => {});
        }
      }

      // ---------- mystery box: once a week, mostly a disaster ----------
      if (c === '!mysterybox') {
        const COST = 500; const WEEK = 7 * 24 * HOUR;
        const S = G2(); const u = g2u(S, me);
        const left = (u.box || 0) + WEEK - Date.now();
        if (left > 0) return m.reply(`📦 One storage unit a week. The auction guy remembers your face. Come back in **${hm(left)}**.`).catch(() => {});
        const e0 = econ(); const w = wallet(e0, me);
        if (w.cash < COST) return m.reply(`📦 A storage unit costs **${money(COST)}** at auction. You have ${money(w.cash)}. Even the auction guy feels bad for you.`).catch(() => {});
        w.cash -= COST; saveJ('econ.json', e0); u.box = Date.now(); saveJ('game2.json', S);
        const r = Math.random();
        if (r < 0.35) {
          const it = pick(BOX_JUNK); addLoot(me, it);
          const roast = pick([
            `**${name}** paid **${money(COST)}** and cut the lock in front of everybody. Inside: **${it}**. The whole auction crowd laughed. One guy filmed it.`,
            `**${name}** bid like a maniac against nobody and won. Inside: **${it}**. The auction guy said "congrats" without making eye contact.`,
            `**${name}** opened the unit dramatically, like on TV. Inside: **${it}**. Somebody in the back said "that's the guy who bid against himself."`,
          ]);
          return m.channel.send(card(0x64748b, '📦 MYSTERY BOX: TOTAL SCAM', `${roast}\n🎒 It's in your stash. Good luck pawning it.`, 'mysterybox|pawn_trash')).catch(() => {});
        }
        if (r < 0.52) { const n = take(rnd(100, 300)); return m.channel.send(card(0xef4444, '🦝 SOMEBODY LIVES HERE', `**${name}** rolled up the door and a family of 9 raccoons was living inside with a TV and a recliner. They sued for emotional damages. **${name}** lost the case and **${money(COST + n)}** total.`, 'mysterybox|dumpster')).catch(() => {}); }
        if (r < 0.62) {
          await m.channel.send(card(0xef4444, '🚨 THAT WAS EVIDENCE', `**${name}** won a storage unit that turned out to be the sheriff's overflow evidence locker. The sheriff was not amused that **${name}** tried to sell a "cool knife collection" on Facebook Marketplace 4 minutes later.`, 'mysterybox_bust|chase_caught')).catch(() => {});
          return lockUp(30, 'buying the sheriff\'s evidence locker at auction');
        }
        if (r < 0.70) return m.channel.send(card(0x64748b, '📦 EMPTY', `**${name}** paid **${money(COST)}** for a completely empty storage unit. Not even dust. The previous owner left a sticky note: "LOL". **Nothing.**`, 'mysterybox|pawn_trash')).catch(() => {});
        if (r < 0.88) { const it = pick(BOX_MID); addLoot(me, it); return m.channel.send(card(0x22c55e, '📦 NOT BAD ACTUALLY', `**${name}** cut the lock and found **${it}** under a pile of old tax returns. 🎒 Added to your stash. Nobody saw that coming, least of all **${name}**.`, 'mysterybox_win|pawn')).catch(() => {}); }
        if (r < 0.98) { const n = rnd(1500, 4000); give(n); return m.channel.send(card(0xfacc15, '📦 CASH IN THE MATTRESS', `**${name}** cut open a nasty old mattress in the unit and it was stuffed with cash. **+${money(n)}**. Wash your hands though.`, 'mysterybox_win|casino_win')).catch(() => {}); }
        const n = rnd(10000, 20000); give(n);
        return m.channel.send(card(0xfacc15, '📦💎 JACKPOT UNIT', `**${name}** won a unit that belonged to a retired drug-sniffing dog trainer turned crypto bro. There was a safe. **+${money(n)}**. The whole auction crowd is furious.`, 'mysterybox_win|casino_win')).catch(() => {});
      }

      // ---------- roulette: fair odds ----------
      if (c === '!roulette' || c === '!rl') {
        if (!inCasino(m.channel)) { const ch = m.guild.channels.cache.find((x) => /casino/i.test(x.name) && x.isTextBased?.()); return m.reply(`🎰 Roulette is in ${ch ? `<#${ch.id}>` : 'the casino channel'}.`).catch(() => {}); }
        if (require('./crime').jailedFor(me)) return m.reply('🚔 No gambling from a jail cell.').catch(() => {});
        const e0 = econ(); const w = wallet(e0, me);
        if (w.casinoBan > Date.now()) { const t = Math.ceil((w.casinoBan - Date.now()) / 60000); return m.reply(`🚫 You're banned from the casino for robbing it. **${t >= 60 ? `${Math.floor(t / 60)}h ${t % 60}m` : `${t}m`}** left.`).catch(() => {}); }
        const amtRaw = (parts[1] || '').toLowerCase().replace(/[$,]/g, ''); const bet = amtRaw === 'all' ? Math.floor(w.cash) : Math.floor(Number(amtRaw));
        const pickRaw = (parts[2] || '').toLowerCase();
        const COLORS = ['red', 'black', 'green', 'even', 'odd', 'low', 'high'];
        const num = /^\d+$/.test(pickRaw) ? Number(pickRaw) : null;
        if (!bet || bet < 10 || (!COLORS.includes(pickRaw) && !(num !== null && num >= 0 && num <= 36))) return m.reply('🎡 `!roulette 100 red` · bet on `red` `black` `even` `odd` `low` (1-18) `high` (19-36) or a number `0`-`36` (`green` = 0). Min $10.\nColors pay 1:1 (a 0 gives your money back), a number pays 36:1. Totally fair wheel.').catch(() => {});
        if (bet > w.cash) return m.reply(`You only have ${money(w.cash)}.`).catch(() => {});
        w.cash -= bet; saveJ('econ.json', e0); // take the bet first so it can't be spent twice
        const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
        const spin = rnd(0, 36); const col = spin === 0 ? 'green' : REDS.has(spin) ? 'red' : 'black'; const dot = { green: '🟢', red: '🔴', black: '⚫' }[col];
        let back = 0; let push = false;
        if (num !== null || pickRaw === 'green') { const n = pickRaw === 'green' ? 0 : num; if (spin === n) back = bet * 37; } // 1 in 37, pays 36:1 + stake = fair
        else if (spin === 0) { back = bet; push = true; } // house zero refunds even-money bets = fair 50/50
        else {
          const hit = (pickRaw === 'red' && col === 'red') || (pickRaw === 'black' && col === 'black') || (pickRaw === 'even' && spin % 2 === 0) || (pickRaw === 'odd' && spin % 2 === 1) || (pickRaw === 'low' && spin <= 18) || (pickRaw === 'high' && spin >= 19);
          if (hit) back = bet * 2;
        }
        { const e1 = econ(); const w1 = wallet(e1, me); w1.cash += back; w1.rlLost = (w1.rlLost || 0) + (bet - back); saveJ('econ.json', e1); } // rlLost: for !rob roulette
        const msg = await m.channel.send({ embeds: [new EmbedBuilder().setColor(0x3b82f6).setTitle('🎡 ROULETTE').setDescription(`**${name}** put **${money(bet)}** on **${pickRaw.toUpperCase()}**.\nThe wheel is spinning... 🔴⚫🔴⚫🟢`)] }).catch(() => null);
        await new Promise((res) => setTimeout(res, 2500));
        const bal = wallet(econ(), me).cash;
        const won = back > bet; const text = push ? `Landed on ${dot} **0**. Even-money bets get their money back. **${money(bet)}** returned.` : won ? `Landed on ${dot} **${spin}**. **${name}** wins **+${money(back - bet)}**!` : `Landed on ${dot} **${spin}**. **${name}** loses **${money(bet)}**.`;
        const e = new EmbedBuilder().setColor(push ? 0x64748b : won ? 0x22c55e : 0xef4444).setTitle(`🎡 ROULETTE · ${dot} ${spin}`).setDescription(`${text}\nWallet: **${money(bal)}**`);
        const a = won && back - bet >= 2000 ? art('roulette|casino_win') : null; if (a) e.setImage(`attachment://${a.name}`);
        if (won && back - bet >= 2000) { try { client.emit('dalba:bigwin', m.member, back - bet, 'roulette'); } catch {} }
        if (msg) return msg.edit({ embeds: [e], files: a ? [a] : [] }).catch(() => {});
        return;
      }

      // ---------- !hit @user: hire a hitman to rob someone's BANK ----------
      if (c === '!hit' || c === '!hitman') {
        const FEE = 500; const t = m.mentions.members.first();
        if (!t || t.user.bot || t.id === me) return m.reply(`🔫 \`!hit @user\` hires a hitman to clean out part of their **bank**. Fee **${money(FEE)}** up front, paid either way.\n50/50: he takes 10-25% of their bank and splits it 70/30 with you (target needs $5,000+ in the bank). Or he snitches and you go to jail.`).catch(() => {});
        const S = G2(); const u = g2u(S, me); S.protect ||= {};
        const cd = (u.hit || 0) + 6 * HOUR - Date.now();
        if (cd > 0) return m.reply(`🔫 Your hitman is still lying low. Next job in **${hm(cd)}**.`).catch(() => {});
        const e0 = econ(); const w = wallet(e0, me);
        if (w.cash < FEE) return m.reply(`🔫 Hitmen don't work on credit. You need **${money(FEE)}** in your wallet.`).catch(() => {});
        // Jesse: the hitman works for Jesse
        if (t.id === m.guild.ownerId) {
          const all = Math.max(0, Math.floor(w.cash)); w.cash -= all; wallet(e0, t.id).cash += all; saveJ('econ.json', e0);
          u.hit = Date.now(); saveJ('game2.json', S);
          await m.channel.send(card(0x7f1d1d, '🔫 WRONG HITMAN', `**${name}** hired a hitman to go after **Jesse**.\nThe hitman *is* Jesse's cousin. He took the money, drove straight to Jesse's house, and they laughed about it over wings.\n**${name}** lost **${money(all)}** (the whole wallet) and the cousin is driving them to county.`, 'hit_jesse|chase_caught')).catch(() => {});
          return lockUp(120, 'hiring a hitman on Jesse');
        }
        if ((S.protect[t.id] || 0) > Date.now()) return m.reply(`🔫 ${t.displayName} just survived a hit. Every hitman in Florida is staying away for **${hm(S.protect[t.id] - Date.now())}**.`).catch(() => {});
        const tw = wallet(e0, t.id);
        if ((tw.bank || 0) < 5000) return m.reply(`🔫 ${t.displayName} has less than $5,000 in the bank. The hitman laughed and hung up.`).catch(() => {});
        // pay the fee, set cooldowns, then roll (no awaits between load and save)
        w.cash -= FEE; u.hit = Date.now(); S.protect[t.id] = Date.now() + 24 * HOUR;
        let guarded = false; try { const cd2 = loadJ('crime.json', {}); guarded = ((cd2.users || {})[t.id]?.shieldUntil || 0) > Date.now(); } catch {}
        const hitman = pick(['Big Tony from the bait shop', 'a guy named Knuckles who drives a minivan', 'Grandma Rosa (retired, still dangerous)', 'a mime who never says a word', 'Florida Steve, the hitman with 40 one-star reviews', 'a guy who only accepts payment in lottery tickets']);
        if (guarded) {
          wallet(e0, t.id).cash += FEE; saveJ('econ.json', e0); saveJ('game2.json', S);
          return m.channel.send({ content: `<@${t.id}>`, ...card(0xf59e0b, '🛡️ HIT BLOCKED', `**${name}** hired **${hitman}** to hit <@${t.id}>.\nTheir bodyguard tackled him in the parking lot. The hitman gave up **${name}**'s name AND their **${money(FEE)}** fee, which went straight to <@${t.id}>.`, 'hit_blocked|rob_blocked'), allowedMentions: { users: [t.id] } }).catch(() => {});
        }
        if (Math.random() < 0.5) {
          const take = Math.floor((tw.bank || 0) * rnd(10, 25) / 100); const mine = Math.floor(take * 0.7);
          tw.bank -= take; w.cash += mine; saveJ('econ.json', e0); saveJ('game2.json', S);
          const how = pick(['posed as a bank teller for 6 hours', 'tunneled into their safe deposit box from a Waffle House bathroom', 'convinced the bank he was their long-lost twin', 'wore a fake mustache and simply asked nicely']);
          return m.channel.send({ content: `<@${t.id}>`, ...card(0x22c55e, '🔫 HIT SUCCESSFUL', `**${name}** hired **${hitman}**, who ${how}.\nHe cleaned out **${money(take)}** from <@${t.id}>'s bank. **${name}** gets **${money(mine)}**, the hitman keeps the rest and vanishes.\n-# <@${t.id}> can't be hit again for 24 hours.`, 'hit_win|heist_win.jpg'), allowedMentions: { users: [t.id] } }).catch(() => {});
        }
        // the hitman snitches: fee goes to the target, hirer goes to jail
        wallet(e0, t.id).cash += FEE; saveJ('econ.json', e0); saveJ('game2.json', S);
        const snitch = pick(['got pulled over for a busted taillight and immediately confessed everything', 'posted the job on Facebook Marketplace', 'turned out to be an undercover cop. Again.', 'got cold feet, called <@' + t.id + '> and read them the whole text thread']);
        await m.channel.send({ content: `<@${t.id}>`, ...card(0xef4444, '🚨 THE HITMAN SNITCHED', `**${name}** hired **${hitman}** to hit <@${t.id}>. He ${snitch}.\nThe **${money(FEE)}** fee went to <@${t.id}> as an apology, and **${name}** is going to county for 90 minutes.`, 'hit_snitch|chase_caught'), allowedMentions: { users: [t.id] } }).catch(() => {});
        return lockUp(90, 'hiring a hitman');
      }

      // ---------- !rob bank: crew hits the richest vault ----------
      if (robBank) {
        const S = G2(); const u = g2u(S, me);
        const cd = (u.bankHeist || 0) + 6 * HOUR - Date.now();
        if (cd > 0) return m.reply(`🚨 Every cop in the county still has your photo taped to their dashboard. Lay low for **${hm(cd)}**.`).catch(() => {});
        if (heists.has(m.channel.id)) return m.reply('There is already a bank job being planned in here. Join that one.').catch(() => {});
        heists.add(m.channel.id);
        const crew = new Set([me]);
        const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('bankheist:join').setLabel('Join the crew').setEmoji('🏦').setStyle(ButtonStyle.Danger));
        const e = () => new EmbedBuilder().setColor(0xef4444).setTitle('🏦 BANK JOB: THE RICHEST VAULT IN DALBA COUNTY')
          .setDescription(`<@${me}> is putting together a crew to crack the **richest player's bank vault**.\nCrew (${crew.size}/6): ${[...crew].map((x) => `<@${x}>`).join(' ')}\n\nNeed at least 2. Leaving in 60 seconds.\n-# The vault = bank + stocks. Anyone who's online and chatting is home guarding it, so the crew hits the next richest.`);
        const msg = await m.reply({ embeds: [e()], components: [row], allowedMentions: { parse: [] } });
        const col = msg.createMessageComponentCollector({ time: 60000 });
        col.on('collect', async (i) => {
          if (crew.has(i.user.id)) return i.reply({ content: "You're already in.", ephemeral: true }).catch(() => {});
          if (crew.size >= 6) return i.reply({ content: 'Crew is full.', ephemeral: true }).catch(() => {});
          if (jailed(i.user.id)) return i.reply({ content: "You're in jail.", ephemeral: true }).catch(() => {});
          if (shift(i.user.id)) return i.reply({ content: "You're at work.", ephemeral: true }).catch(() => {});
          const left2 = (g2u(G2(), i.user.id).bankHeist || 0) + 6 * HOUR - Date.now();
          if (left2 > 0) return i.reply({ content: `Lay low first: ${hm(left2)}.`, ephemeral: true }).catch(() => {});
          crew.add(i.user.id); return i.update({ embeds: [e()] }).catch(() => {});
        });
        col.on('end', async () => {
          heists.delete(m.channel.id);
          const ids = [...crew];
          if (ids.length < 2) { // nobody joined: the planner still gets locked up for 1-4 hours
            const minutes = rnd(60, 240);
            const soloPic = art('bankjob_solo|bankjob_bust|heist_bust.jpg'); const soloE = e().setColor(0xef4444).setTitle('🚨 BANK JOB: PARTY OF ONE'); if (soloPic) soloE.setImage(`attachment://${soloPic.name}`);
            await msg.edit({ files: soloPic ? [soloPic] : [], embeds: [soloE.setDescription(`Nobody wanted in. **${name}** showed up to the bank alone in a ski mask, holding a water gun and a Publix bag, and asked the teller to "fill it up."\nThe teller pressed the button without even looking up.\n\n🚔 Booked for **${hm(minutes * 60000)}**. Should've made friends first.`)], components: [] }).catch(() => {});
            await lockUp(minutes, 'tried to rob a bank alone');
            return;
          }
          // pick the target: richest bank that isn't the crew, Jesse, home (chatted in the last 15 min), vault-locked, or gone
          await m.guild.members.fetch().catch(() => {});
          const d = econ(); const S2 = G2(); S2.vault ||= {};
          // vault = bank + stocks at live prices (prices fetched first, before any money moves)
          const T = require('./trade'); const prices = {}; const vaultOf = {};
          for (const [id, x] of Object.entries(d.users || {})) {
            if (crew.has(id) || id === m.guild.ownerId || !m.guild.members.cache.has(id) || m.guild.members.cache.get(id).user.bot) continue;
            let stk = 0; for (const [sym, h] of Object.entries(x.stocks || {})) { if (!(sym in prices)) { const q = await T.quote(sym).catch(() => null); prices[sym] = q ? q.p : null; } if (prices[sym]) stk += h.qty * prices[sym]; }
            vaultOf[id] = Math.max(0, x.bank || 0) + stk;
          }
          const cands = Object.entries(vaultOf).filter(([, v]) => v >= 1000).sort((a, b) => b[1] - a[1]);
          const skipped = [];
          let target = null;
          for (const [id] of cands) {
            if ((S2.vault[id] || 0) > Date.now()) { skipped.push(`<@${id}> (vault locked)`); continue; }
            if (Date.now() - (lastSeen.get(id) || 0) < 15 * MIN) { skipped.push(`<@${id}> (home)`); continue; }
            target = id; break;
          }
          for (const id of ids) g2u(S2, id).bankHeist = Date.now();
          saveJ('game2.json', S2);
          if (!target) return msg.edit({ embeds: [new EmbedBuilder().setColor(0x64748b).setTitle('🏦 BANK JOB: NO VAULT WORTH HITTING').setDescription(`The crew drove around for an hour. Every rich vault was either guarded or already hit.${skipped.length ? `\nSkipped: ${skipped.slice(0, 5).join(', ')}` : ''}\nEveryone went home and the getaway driver still charged gas money.`)], components: [] }).catch(() => {});
          const tm = m.guild.members.cache.get(target);
          const python = false;
          const chance = Math.min(0.6, 0.35 + 0.05 * (ids.length - 1));
          const blocked = python && Math.random() < 0.25;
          const ok = !blocked && Math.random() < chance;
          const crewTxt = ids.map((x) => `<@${x}>`).join(' ');
          if (ok) {
            // take from the bank first, then sell off a slice of their stocks for the rest (no awaits: load, change, save)
            const d2 = econ(); const v = wallet(d2, target); const pct = rnd(10, 20) / 100;
            let stkVal = 0; for (const [sym, h] of Object.entries(v.stocks || {})) if (prices[sym]) stkVal += h.qty * prices[sym];
            const want = Math.floor((Math.max(0, v.bank || 0) + stkVal) * pct);
            const fromBank = Math.min(want, Math.max(0, v.bank || 0)); v.bank = (v.bank || 0) - fromBank;
            let fromStocks = 0; const tookStk = [];
            if (want > fromBank && stkVal > 0) {
              const f = Math.min(1, (want - fromBank) / stkVal);
              for (const [sym, h] of Object.entries(v.stocks || {})) {
                if (!prices[sym]) continue; const q = h.qty * f; fromStocks += q * prices[sym]; h.qty -= q; h.cost = (h.cost || 0) * (1 - f); tookStk.push(sym);
                if (h.qty < 1e-9) delete v.stocks[sym];
              }
            }
            const pot = Math.floor(fromBank + fromStocks); const each = Math.floor(pot / ids.length);
            for (const id of ids) wallet(d2, id).cash += each; saveJ('econ.json', d2);
            const S3 = G2(); (S3.vault ||= {})[target] = Date.now() + 24 * HOUR; saveJ('game2.json', S3);
            const how = pick(['Tunneled in from the Waffle House next door.', 'Dressed as pool cleaners. Nobody questions pool cleaners.', 'Cut the power with a Ryobi and cracked the safe by ear.', 'The vault code was 1234. It\'s always 1234.']);
            const winA = art('bankjob_win|heist_win.jpg');
            try { client.emit('dalba:heist', m.guild, ids, true, `${tm.displayName}'s vault`, each * ids.length); } catch {}
            return msg.edit({ content: `<@${target}>`, embeds: [new EmbedBuilder().setColor(0x22c55e).setTitle(`🏦💰 VAULT CRACKED: ${tm.displayName.toUpperCase()}`).setDescription(`${how}\nThe crew walked out with **${Math.round(pct * 100)}%** of <@${target}>'s vault: **${money(each * ids.length)}**${fromStocks >= 1 ? ` (${money(fromBank)} cash + ${money(fromStocks)} in stolen ${tookStk.join(', ')} shares, fenced on the spot)` : ''}. Everyone gets **${money(each)}**.\n\n<@${target}>'s vault is locked for 24 hours.\nCrew: ${crewTxt}`).setImage(winA ? `attachment://${winA.name}` : null)], components: [], files: winA ? [winA] : [], allowedMentions: { users: [target, ...ids] } }).catch(() => {});
          }
          // FAILED: roast + jail + wallets go to the victim
          const roast = blocked ? `<@${target}>'s pet python was curled up in the vault. The crew ran out screaming. One of them left a shoe.` : pick([
            'Tried to drill the vault with a Ryobi from Home Depot. Battery died. Cops found the whole crew asleep inside the vault.',
            'The getaway driver was an Uber. He gave them 1 star and drove straight to the police station.',
            'One of them wore a ski mask with their name embroidered on the front. In glitter.',
            'The tunnel came up in the police station breakroom. During donut hour.',
            'They brought a "bomb" to blow the vault. It was a bag of Pop Rocks and a Mountain Dew. The vault was unharmed. The crew was not.',
            'They practiced the plan in a group chat. The group chat had a cop in it. He was the admin.',
            'Cracked the safe, then stopped to post a selfie with the cash. Geotag on.',
          ]);
          const d2 = econ(); let seized = 0; const lines = [];
          for (const id of ids) { const x = wallet(d2, id); const t = Math.max(0, Math.floor(x.cash)); x.cash -= t; seized += t; }
          wallet(d2, target).cash += seized; saveJ('econ.json', d2);
          for (const id of ids) {
            const mem = m.guild.members.cache.get(id); const minutes = rnd(60, 180);
            lines.push(`<@${id}> · ${hm(minutes * MIN)}`);
            if (mem) { try { await require('./crime').jailMember(mem, minutes, 'botched bank job'); } catch (err) { console.error('bankheist jail', err.message); } }
          }
          const bustA = art('bankjob_bust|heist_bust.jpg');
          try { client.emit('dalba:heist', m.guild, ids, false, `${tm.displayName}'s vault`, 0); } catch {}
          const insult = pick(['Dalba County\'s dumbest crew.', 'The FBI is using this footage in training videos. Under "what not to do".', 'Their moms have been notified.', 'Somebody start a GoFundMe for their brain cells.', 'Florida Man of the Week, all of them.']);
          return msg.edit({ content: `<@${target}>`, embeds: [new EmbedBuilder().setColor(0xef4444).setTitle('🚔 BANK JOB BUSTED').setDescription(`The crew went after <@${target}>'s vault.\n${roast}\n\n${insult}\nThe court handed every dollar in their wallets to <@${target}> as damages: **${money(seized)}**.\n\n🚔 Booked:\n${lines.join('\n')}`).setImage(bustA ? `attachment://${bustA.name}` : null)], components: [], files: bustA ? [bustA] : [], allowedMentions: { users: [target, ...ids] } }).catch(() => {});
        });
        return;
      }
    } catch (e) { console.error('game2', e.message); }
  });
};
