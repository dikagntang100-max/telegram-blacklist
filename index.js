
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { TelegramClient } = require("telegram");
const { StringSession } = require("telegram/sessions");
const { NewMessage } = require("telegram/events");

const apiId = Number(process.env.API_ID);
const apiHash = process.env.API_HASH;
const stringSession = process.env.STRING_SESSION;

if (!apiId || !apiHash || !stringSession) {
  throw new Error(
    "Environment variables API_ID, API_HASH, STRING_SESSION wajib diisi."
  );
}

const client = new TelegramClient(
  new StringSession(stringSession),
  apiId,
  apiHash,
  { connectionRetries: 5 }
);

const blacklistFile = path.join(__dirname, "blacklist.json");

function loadBlacklist() {
  try {
    const data = JSON.parse(fs.readFileSync(blacklistFile, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function saveBlacklist(list) {
  fs.writeFileSync(blacklistFile, JSON.stringify(list, null, 2));
}

client.addEventHandler(async (event) => {
  try {
    const msg = event.message;
    if (!msg || !event.isGroup) return;

    const chatId = String(event.chatId);
    const command = (msg.message || "").trim();

    // Perintah hanya dijalankan dari pesan akun userbot sendiri
    if (msg.out && command === ".addbl") {
      const list = loadBlacklist();

      if (list.includes(chatId)) {
        await msg.reply({ message: "⚠️ Grup sudah masuk blacklist." });
      } else {
        list.push(chatId);
        saveBlacklist(list);
        await msg.reply({ message: "✅ Grup berhasil masuk blacklist." });
      }
      return;
    }

    if (msg.out && command === ".delbl") {
      const list = loadBlacklist();
      const updated = list.filter(id => id !== chatId);
      saveBlacklist(updated);

      await msg.reply({
        message: updated.length !== list.length
          ? "✅ Grup dikeluarkan dari blacklist."
          : "⚠️ Grup ini tidak ada di blacklist."
      });
      return;
    }

    if (msg.out && command === ".listbl") {
      const list = loadBlacklist();
      await msg.reply({
        message: list.length
          ? "📋 Daftar blacklist:\n" +
            list.map((id, i) => `${i + 1}. ${id}`).join("\n")
          : "📭 Belum ada grup di blacklist."
      });
      return;
    }

    // Moderasi hanya di grup yang sudah diblacklist
    if (!loadBlacklist().includes(chatId)) return;
    if (msg.out) return;

    // Hapus hanya pesan yang pengirim langsungnya teridentifikasi sebagai bot
    const sender = await msg.getSender();

    if (sender && sender.bot) {
      await msg.delete({ revoke: true });
      console.log(`Pesan bot dihapus dari grup ${chatId}`);
    }
  } catch (err) {
    console.error("Handler error:", err.message);
  }
}, new NewMessage({}));

async function main() {
  await client.connect();

  if (!(await client.checkAuthorization())) {
    throw new Error(
      "Sesi belum login. Isi STRING_SESSION yang valid di pengaturan hosting."
    );
  }

  const me = await client.getMe();
  console.log(`Userbot aktif sebagai ${me.username || me.id}`);
}

main().catch(err => {
  console.error("Gagal menjalankan userbot:", err.message);
  process.exit(1);
});
