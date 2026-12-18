// Auto-post Jesse's new YouTube uploads / live streams to #new-videos with @everyone.
const fs = require('fs');
const path = require('path');

const CHANNEL_ID = 'UCy91QCQAeE8hs0WdAJhOKQQ';
const FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`;
const NEW_VIDEOS = '1581325109698756731';
const STORE = path.join(__dirname, 'yt.json');
const EVERY = 5 * 60 * 1000; // check every 5 minutes

function load() { try { return JSON.parse(fs.readFileSync(STORE, 'utf8')); } catch { return null; } }
function save(s) { try { fs.writeFileSync(STORE, JSON.stringify(s)); } catch (e) { console.error('yt save', e.message); } }

function parse(xml) {
  const out = [];
  for (const block of xml.split('<entry>').slice(1)) {
    const id = /<yt:videoId>([^<]+)<\/yt:videoId>/.exec(block)?.[1];
    const title = /<title>([^<]*)<\/title>/.exec(block)?.[1] || 'New video';
    const published = Date.parse(/<published>([^<]+)<\/published>/.exec(block)?.[1] || '');
    const link = /<link[^>]+href="([^"]+)"/.exec(block)?.[1] || '';
    if (id) out.push({ id, title: decode(title), published, short: link.includes('/shorts/') });
  }
  return out;
}
function decode(s) {
  return s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

// Long videos only. A Short is: listed as /shorts/ in the feed, OR 3 minutes or less,
// OR /shorts/ID loads as a Short instead of redirecting to /watch.
async function isShort(id) {
  try {
    const html = await (await fetch(`https://www.youtube.com/watch?v=${id}&hl=en`, { headers: { 'accept-language': 'en-US', cookie: 'SOCS=CAI; CONSENT=YES+cb' } })).text();
    const len = Number(/"lengthSeconds":"(\d+)"/.exec(html)?.[1] || 0);
    if (len && len <= 180) return true;
    if (/"isShortsEligible":true|"\/shorts\/[\w-]{11}"/.test(html) && len <= 180) return true;
  } catch {}
  try {
    const r = await fetch(`https://www.youtube.com/shorts/${id}`, { redirect: 'manual', headers: { cookie: 'SOCS=CAI; CONSENT=YES+cb' } });
    if (r.status === 200) return true;
  } catch {}
  return false;
}
// 'stream' = livestream (skip for good), 'premiere' = not out yet (check again later), 'video' = post it
async function status(id) {
  try {
    const html = await (await fetch(`https://www.youtube.com/watch?v=${id}`, { headers: { 'accept-language': 'en-US' } })).text();
    if (/"isLiveContent":true/.test(html)) return 'stream';
    if (/"isUpcoming":true/.test(html)) return 'premiere';
  } catch {}
  return 'video';
}

const CARDS = require('./cards');
const { AttachmentBuilder } = require('discord.js');
module.exports = (client) => {
  let state = load(); // { seen: [ids] }

  async function check() {
    try {
      const r = await fetch(FEED);
      if (!r.ok) return console.error('yt feed', r.status);
      const items = parse(await r.text());
      if (!items.length) return;
      if (!state) { // first run: remember what's already there, post nothing
        state = { seen: items.map((i) => i.id) };
        save(state);
        return console.log(`YouTube watcher ready (${items.length} existing videos)`);
      }
      const fresh = items.filter((i) => !state.seen.includes(i.id) && Date.now() - i.published < 3 * 86400000).reverse();
      for (const v of fresh) {
        state.seen.push(v.id);
        state.seen = state.seen.slice(-200);
        save(state);
        if (v.short || await isShort(v.id)) { console.log('Skipped Short', v.id); continue; }
        const st = await status(v.id);
        if (st === 'stream') { console.log('Skipped livestream', v.id); continue; }
        if (st === 'premiere') { state.seen = state.seen.filter((x) => x !== v.id); save(state); continue; }
        const head = '🚨 **NEW VIDEO JUST DROPPED!**';
        const ch = await client.channels.fetch(NEW_VIDEOS);
        let png = null;
        try { png = await CARDS.videoCard(v.id, v.title, false); } catch (e) { console.error('video card', e.message); }
        const posted = await ch.send({
          content: `@everyone ${head}\n**${v.title}**\n\nReal talk: YouTube is how I pay the bills. It pays for the AI credits that run this bot and build **The Keys**. If you like what's going on here, this is the best way to help me keep it going:\n▶️ **Watch the whole thing** (watch time is what YouTube cares about most)\n👍 **Like it**\n💬 **Leave a real comment**, even one sentence about your favorite part\n🔁 **Share it** with one friend\n\nThe first hour decides if YouTube pushes it to more people, so right now matters. Thank you 🧡\n${png ? `<https://youtu.be/${v.id}>` : `https://youtu.be/${v.id}`}`,
          files: png ? [new AttachmentBuilder(png, { name: 'new-video.png' })] : [],
          allowedMentions: { parse: ['everyone'] },
        });
        // upload drop party: discussion thread + shoutout in general
        try {
          const th = await posted.startThread({ name: `💬 ${v.title}`.slice(0, 95), autoArchiveDuration: 1440 });
          await th.send('🍿 **Drop party!** Watch the whole thing first, then come talk about it: favorite part, wildest moment, what should the next video be?\n-# Real views and real comments only. No skipping through, no bots, no "nice video" spam. YouTube can tell, and it hurts the channel.');
          const AB = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'abtest.json'), 'utf8')); } catch { return null; } })();
          const opts = AB?.opts?.length >= 2 ? AB.opts : null;
          if (opts) { try { fs.unlinkSync(path.join(__dirname, 'abtest.json')); } catch {} }
          await th.send({
            poll: opts
              ? { question: { text: 'After watching: which title/thumbnail would you have clicked?' }, answers: opts.map((o, k) => ({ text: `${'ABCDE'[k]}: ${o}`.slice(0, 55) })), duration: 48, allowMultiselect: false }
              : { question: { text: 'You watched it. Be honest, how was it?' }, answers: [{ text: 'Banger', emoji: '🔥' }, { text: 'Solid', emoji: '👍' }, { text: 'Mid', emoji: '😐' }], duration: 48, allowMultiselect: false },
          });
        } catch (e) { console.error('yt thread', e.message); }
        setTimeout(async () => { try { const gen = await client.channels.fetch('1581325173855092817'); await gen.send({ content: `⏰ **Missed it?** Jesse's new video has been out for 2 hours: **${v.title}**\nGrab a drink, watch the whole thing, then tell us your favorite part in ${ch} 🍿 https://youtu.be/${v.id}`, allowedMentions: { parse: [] } }); } catch {} }, 2 * 3600e3);
        try { const gen = await client.channels.fetch('1581325173855092817'); await gen.send({ content: `🎬 **New video is LIVE:** ${v.title}\nGo watch it and come talk about it in ${ch} 🍿 https://youtu.be/${v.id}`, allowedMentions: { parse: [] } }); } catch {}
        console.log('Posted YouTube', v.id);
      }
    } catch (e) { console.error('yt check', e.message); }
  }

  client.once('ready', () => { check(); setInterval(check, EVERY); });

  // !abtest A | B | C  (admin): the next new video gets a poll under it with these title/thumbnail options
  client.on('messageCreate', async (m) => {
    if (m.author.bot || !m.guild || !/^!abtest\b/i.test(m.content.trim())) return;
    if (!m.member.permissions.has('Administrator')) return;
    const opts = m.content.trim().replace(/^!abtest\s*/i, '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 5);
    if (opts.length < 2) return m.reply('`!abtest Title or thumbnail A | B | C` · the next new video gets a poll under it with these options.').catch(() => {});
    fs.writeFileSync(path.join(__dirname, 'abtest.json'), JSON.stringify({ opts, at: Date.now() }));
    m.reply(`✅ Got it. The next video that posts gets a poll under it: ${opts.map((o, k) => `**${'ABCDE'[k]}** ${o}`).join(' · ')}`).catch(() => {});
  });

  // !dropping 7pm  (admin): hype countdown in general, @everyone ping when it's time
  client.on('messageCreate', async (m) => {
    if (m.author.bot || !m.guild || !/^!dropping\b/i.test(m.content.trim())) return;
    if (!m.member.permissions.has('Administrator')) return;
    const t = m.content.trim().match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (!t) return m.reply('`!dropping 7pm` (Eastern time) · hypes the upload and pings everyone when it drops.').catch(() => {});
    let h = Number(t[1]) % 12; if ((t[3] || 'pm').toLowerCase() === 'pm') h += 12; const mi = Number(t[2] || 0);
    const nowET = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
    const target = new Date(nowET); target.setHours(h, mi, 0, 0); if (target <= nowET) target.setDate(target.getDate() + 1);
    const ms = target - nowET; const at = Math.floor((Date.now() + ms) / 1000);
    const gen = await client.channels.fetch('1581325173855092817').catch(() => null); if (!gen) return;
    await gen.send({ content: `@everyone 🚨 **NEW VIDEO DROPS <t:${at}:t>** (<t:${at}:R>)\nBe there when it goes live. The first hour decides if YouTube pushes it. Watch the whole thing, leave a real comment. 🙏`, allowedMentions: { parse: ['everyone'] } }).catch(() => {});
    m.react('✅').catch(() => {});
    setTimeout(() => gen.send({ content: '@everyone 🔴 **IT\'S TIME.** Jesse\'s new video is dropping right now. Go go go 🏍️', allowedMentions: { parse: ['everyone'] } }).catch(() => {}), ms);
  });

  // !ytcheck: force a check now (admin)
  client.on('messageCreate', async (m) => {
    if (m.author.bot || !m.guild || m.content.trim().toLowerCase() !== '!ytcheck') return;
    if (!m.member.permissions.has('Administrator')) return;
    await check();
    m.reply('✅ Checked YouTube. New uploads post in #new-videos automatically every 5 minutes.').catch(() => {});
  });
};
