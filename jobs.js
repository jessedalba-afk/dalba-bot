// !work: random Florida job, 8-hour shift, locked out of everything else, no quitting
const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');

const FILE = path.join(__dirname, 'jobs.json');
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { active: {}, stats: {} }; } };
const save = (d) => { try { fs.writeFileSync(FILE, JSON.stringify(d)); } catch (e) { console.error('jobs save', e.message); } };
const loadJ = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')); } catch { return d; } };
const saveJ = (f, v) => { try { fs.writeFileSync(path.join(__dirname, f), JSON.stringify(v)); } catch (e) { console.error('save', f, e.message); } };
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const rnd = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const SHIFT = 8 * 3600e3;
const hm = (ms) => { const t = Math.max(1, Math.ceil(ms / 60000)); return t >= 60 ? `${Math.floor(t / 60)}h ${t % 60}m` : `${t}m`; };

const JOBS = [
  { id: 'job_01', name: '🌭 Gas Station Hot Dog Roller', min: 50, max: 120, end: 'survived a full shift of guys buying 40 scratch-offs and one man in a cape.' },
  { id: 'job_02', name: '🛒 Grocery Bagger', min: 60, max: 150, end: 'bagged 900 orders and got yelled at about bread placement 37 times.' },
  { id: 'job_03', name: '🦎 Frozen Iguana Wrangler', min: 80, max: 200, end: 'caught a laundry basket full of frozen iguanas falling out of palm trees.' },
  { id: 'job_04', name: '🍳 3AM Diner Line Cook', min: 100, max: 240, end: 'flipped eggs through two brawls and a man proposing to a waffle.' },
  { id: 'job_05', name: '🌀 Airboat Tour Guide', min: 120, max: 280, end: 'gave 14 airboat tours. A heron lives on their head now.' },
  { id: 'job_06', name: '🪧 Highway Sign Spinner', min: 70, max: 180, end: 'spun a sign for 8 hours in 98° heat next to an inflatable tube man.' },
  { id: 'job_07', name: '🔍 Beach Metal Detector Guy', min: 50, max: 400, end: 'dug up 41 bottle caps, a retainer, and (allegedly) one gold ring.' },
  { id: 'job_08', name: '🛥️ Yacht Detailer', min: 150, max: 350, end: 'scrubbed a yacht while a rich guy in a robe pointed at spots they missed.' },
  { id: 'job_09', name: '🍻 Professional Florida Man Impersonator', min: 200, max: 450, end: 'rode a shopping cart through a bachelor party and got tipped in cash and beads.' },
  { id: 'job_10', name: '🦩 Flamingo Mascot', min: 180, max: 400, end: 'sweated inside a flamingo suit for 8 hours. Lost 6 pounds.' },
  { id: 'job_11', name: '🚛 Repo Man', min: 250, max: 550, end: 'repo\'d 3 lifted trucks and got chased by a man in boxers with a pool noodle.' },
  { id: 'job_12', name: '🏠 July Roofer', min: 220, max: 480, end: 'roofed in July. Fried an egg on the shingles for lunch.' },
  { id: 'job_13', name: '💍 Pawn Shop Appraiser', min: 300, max: 600, end: 'appraised 22 "authentic" Rolexes. All fake. Bought a peacock.' },
  { id: 'job_14', name: '🍾 Crypto Bro Yacht Deckhand', min: 400, max: 800, end: 'carried champagne while the boss lost $2M on a chart and cried.' },
  { id: 'job_15', name: '🛻 Lifted Truck Salesman', min: 500, max: 1000, end: 'sold a lifted truck to a man who paid in cash from a cooler.' },
];

const OWNER = '1581322434127073377'; // Jesse can do anything while on a shift
const busyFor = (id) => { if (id === OWNER) return 0; const j = load().active[id]; return j ? Math.max(0, j.end - Date.now()) : 0; };
const jobOf = (id) => { const j = load().active[id]; return j ? JOBS.find((x) => x.id === j.job) : null; };
function pic(job) { const f = path.join(__dirname, `${job.id}.jpg`); return fs.existsSync(f) ? new AttachmentBuilder(f, { name: `${job.id}.jpg` }) : null; }
function card(color, title, desc, job) { const e = new EmbedBuilder().setColor(color).setTitle(title).setDescription(desc); const a = pic(job); if (a) e.setImage(`attachment://${a.name}`); return { embeds: [e], files: a ? [a] : [] }; }

module.exports = (client) => {
  async function finish() {
    // Pay + remove every finished shift and save BOTH files before any await, so two finish() runs
    // (timer + Jesse's !off) can never pay the same shift twice, and no stale jobs.json overwrites new shifts.
    const d = load(); d.stats ||= {}; const done = [];
    const e0 = loadJ('econ.json', { users: {} }); e0.users ||= {};
    for (const [uid, j] of Object.entries(d.active)) {
      if (Date.now() < j.end) continue;
      delete d.active[uid];
      const job = JOBS.find((x) => x.id === j.job) || JOBS[0];
      let pay = rnd(job.min, job.max); let bonus = '';
      if (Math.random() < 0.05) { pay *= 2; bonus = '\n🏆 **EMPLOYEE OF THE MONTH.** Pay doubled.'; }
      const u = (e0.users[uid] ||= { cash: 100, lastWork: 0, lastDaily: 0, lastHeist: 0, won: 0, lost: 0 }); u.cash += pay;
      const s = (d.stats[uid] ||= { shifts: 0, earned: 0 }); s.shifts++; s.earned += pay;
      done.push({ uid, ch: j.ch, job, pay, bonus, wallet: u.cash });
    }
    if (!done.length) return;
    saveJ('econ.json', e0); save(d);
    for (const x of done) {
      const ch = await client.channels.fetch(x.ch).catch(() => null);
      if (ch) ch.send({ content: `<@${x.uid}>`, ...card(0x22c55e, `✅ SHIFT OVER: ${x.job.name}`, `<@${x.uid}> ${x.job.end}\n**+${money(x.pay)}**${x.bonus}\n\nYou're free. Wallet: **${money(x.wallet)}** · \`!work\` to clock in again`, x.job) }).catch(() => {});
    }
  }
  client.once('ready', () => { setInterval(() => finish().catch(() => {}), 60e3); setTimeout(() => finish().catch(() => {}), 20000); });

  client.on('messageCreate', async (m) => {
    if (!m.guild || m.author.bot) return;
    const c = (m.content || '').trim().split(/\s+/)[0].toLowerCase();
    if ((c === '!off' || c === '!clockout') && m.author.id === m.guild.ownerId) { // only Jesse can walk off a shift
      const t = m.mentions.members?.first() || m.member; const d0 = load(); const j0 = d0.active[t.id];
      if (!j0) return m.reply(`${t.id === m.author.id ? 'You\'re' : `${t.displayName} is`} not on the clock.`).catch(() => {});
      j0.end = Date.now(); save(d0); await finish(); return;
    }
    if (!['!work', '!job', '!shift'].includes(c)) return;
    if (c === '!work') { let jl = 0; try { jl = require('./crime').jailedFor(m.author.id); } catch {} if (jl) return m.reply(`🚔 You're in county jail for ${Math.ceil(jl / 60000)}m. Nobody's hiring inmates. \`!bail\` · \`!escape\``).catch(() => {}); }
    const d = load(); const j = d.active[m.author.id];
    if (j) {
      const job = JOBS.find((x) => x.id === j.job);
      return m.reply(`🕗 You're on the clock as **${job.name}**. ${hm(j.end - Date.now())} left. No quitting, no breaks, no casino.`).catch(() => {});
    }
    if (c !== '!work') { const s = d.stats[m.author.id]; return m.reply(s ? `💼 ${s.shifts} shifts worked · ${money(s.earned)} earned. \`!work\` to clock in.` : 'Never worked a day in your life. `!work`').catch(() => {}); }
    let jailed = 0; try { jailed = require('./crime').jailedFor(m.author.id); } catch {}
    if (jailed) return m.reply('🚔 You can\'t clock in from a jail cell.').catch(() => {});
    const job = JOBS[Math.floor(Math.random() * JOBS.length)];
    d.active[m.author.id] = { job: job.id, start: Date.now(), end: Date.now() + SHIFT, ch: m.channel.id }; save(d);
    const endTs = Math.floor((Date.now() + SHIFT) / 1000);
    return m.channel.send(card(0xf97316, `🕗 CLOCKED IN: ${job.name}`, `**${m.member.displayName}** got assigned **${job.name}**.\nPays **${money(job.min)}–${money(job.max)}** · 8-hour shift · done <t:${endTs}:R>\n\n🔒 No quitting. No casino, no robbing, no duels, no pets until the shift ends.`, job)).catch(() => {});
  });
};
module.exports.busyFor = busyFor;
module.exports.jobOf = jobOf;
module.exports.JOBS = JOBS;
