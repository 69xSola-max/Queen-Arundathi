const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, downloadMediaMessage, delay } = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs');
const axios = require('axios');
const ytdl = require('ytdl-core');
const express = require('express');
const app = express();
const { botName, ownerNumber, prefix } = require('./config');

const slotEmojis = ["🍇", "🍉", "🍊", "🍎", "🍓", "🍒", "💎"];

// === RENDER SERVER SETUP (24/7 ONLINE තැබීමට) ===
const PORT = process.env.PORT || 8000;
app.get('/', (req, res) => { res.send('👑 Queen Arundathi Bot is Running 24/7!'); });
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('session_auth');
    const { version } = await fetchLatestBaileysVersion();
    
    // Render එකේදී QR පෙන්වන්න බැරි නිසා කෙලින්ම Pairing Code යවමු
    const sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        auth: state,
        browser: ["Ubuntu", "Chrome", "20.0.04"]
    });

    if (!sock.authState.creds.registered) {
        setTimeout(async () => {
            try {
                if (ownerNumber) {
                    const code = await sock.requestPairingCode(ownerNumber);
                    console.log(`\n\n🟢 YOUR PAIRING CODE: ${code?.match(/.{1,4}/g)?.join("-") || code}\n\n`);
                } else {
                    console.log("⚠️ Error: config.js හි අංකය දමා නැත.");
                }
            } catch (e) { console.log("⚠️ Pairing Error:", e.message); }
        }, 5000);
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            if (lastDisconnect.error?.output?.statusCode !== DisconnectReason.loggedOut) startBot();
            else console.log("Session Expired. Please delete session_auth and restart.");
        } else if (connection === 'open') {
            console.log(`✅ ${botName} IS ONLINE!`);
        }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async (m) => {
        try {
            const msg = m.messages[0];
            if (!msg.message || msg.key.fromMe) return;
            const messageType = Object.keys(msg.message)[0];
            const from = msg.key.remoteJid;

            // Anti-View Once
            if (messageType === 'viewOnceMessageV2' || messageType === 'viewOnceMessage') {
                const viewOnceMsg = msg.message.viewOnceMessageV2?.message || msg.message.viewOnceMessage?.message;
                const type = Object.keys(viewOnceMsg)[0];
                if (type === 'imageMessage' || type === 'videoMessage') {
                    const buffer = await downloadMediaMessage({ key: msg.key, message: viewOnceMsg }, 'buffer', {}, { logger: pino({ level: 'silent' }) });
                    const captionText = "🕵️ *Anti-View Once*\nබොට් විසින් ආරක්ෂිතව Save කරගන්නා ලදී.";
                    if (type === 'imageMessage') await sock.sendMessage(from, { image: buffer, caption: captionText });
                    else if (type === 'videoMessage') await sock.sendMessage(from, { video: buffer, caption: captionText });
                    return;
                }
            }

            const text = messageType === 'conversation' ? msg.message.conversation : messageType === 'extendedTextMessage' ? msg.message.extendedTextMessage.text : '';
            if (!text.startsWith(prefix)) return;
            const command = text.slice(1).split(' ')[0].toLowerCase();
            const args = text.split(' ').slice(1).join(' ');

            switch (command) {
                case 'alive': 
                    await sock.sendMessage(from, { 
                        image: { url: "https://ibb.co/xKGZh2MQ" }, 
                        caption: `👋 *${botName} Online!*\n\nමෙනුව සඳහා *.menu* භාවිතා කරන්න.` 
                    }, { quoted: msg }); 
                    break;

                case 'menu': 
                    const menuText = `
┏━━━ 👑 *${botName}* ━━━
┃
┃ 📥 *DOWNLOADS*
┃ ├ 🎵 ${prefix}song [Link]
┃ └ 🎬 ${prefix}movie [Name]
┃
┃ 🎮 *GAMES*
┃ └ 🎰 ${prefix}777
┃
┃ ⚙️ *SYSTEM*
┃ ├ 👋 ${prefix}alive
┃ └ 🕵️ Anti-View Once (Auto)
┃
┗━━━━━━━━━━━━━━━━━━━━`;
                    await sock.sendMessage(from, { 
                        image: { url: "https://telegra.ph/file/54efddccf41281ad7ec51.jpg" }, 
                        caption: menuText 
                    }, { quoted: msg }); 
                    break;

                case '777': 
                    const s = slotEmojis[Math.floor(Math.random() * slotEmojis.length)]; 
                    await sock.sendMessage(from, { text: `🎰 ${s} | ${s} | ${s} \n\n${s===slotEmojis[0]?'DINUMA! 🎉':'TRY AGAIN! 💩'}` }, { quoted: msg }); 
                    break;

                case 'song': 
                    if(!args) return sock.sendMessage(from, { text: "කරුණාකර YouTube Link එකක් එවන්න." }, { quoted: msg }); 
                    try { 
                        await sock.sendMessage(from, { text: "⬇️ සින්දුව බාගත කරමින්..." }, { quoted: msg });
                        let stream = ytdl(args, { filter: 'audioonly', quality: 'highestaudio' }); 
                        const f = `./song.mp3`; 
                        const ws = fs.createWriteStream(f); 
                        stream.pipe(ws); 
                        ws.on('finish', async () => { 
                            await sock.sendMessage(from, { audio: fs.readFileSync(f), mimetype: 'audio/mp4', ptt: false }, { quoted: msg }); 
                            fs.unlinkSync(f); 
                        }); 
                    } catch(e) { await sock.sendMessage(from, { text: "❌ දෝෂයක්!" }, { quoted: msg }); } 
                    break;

                case 'movie': 
                    if(!args) return sock.sendMessage(from, { text: "ෆිල්ම් එකේ නම එවන්න." }, { quoted: msg }); 
                    try { 
                        const r = await axios.get(`https://yts.mx/api/v2/list_movies.json?query_term=${args}`); 
                        if (r.data.data.movie_count > 0) {
                            const m = r.data.data.movies[0];
                            await sock.sendMessage(from, { 
                                image: { url: m.medium_cover_image }, 
                                caption: `🎬 *${m.title_long}*\n⭐ Rating: ${m.rating}\n📅 Year: ${m.year}\n\n🔗 Download: ${m.torrents[0].url}` 
                            }, { quoted: msg }); 
                        } else { await sock.sendMessage(from, { text: "ෆිල්ම් එක හමු නොවුණි." }, { quoted: msg }); } 
                    } catch(e) { await sock.sendMessage(from, { text: "සෙවීමේ දෝෂයක්." }, { quoted: msg }); } 
                    break;
            }
        } catch (e) { console.log("Error:", e); }
    });
    return sock;
}
startBot();
