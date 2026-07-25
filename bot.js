require('dotenv').config();
const { Telegraf } = require('telegraf');
const fs = require('fs');
const path = require('path');

const BOT_TOKEN = process.env.BOT_TOKEN;
const ALLOWED_USER_ID = process.env.ALLOWED_USER_ID ? parseInt(process.env.ALLOWED_USER_ID) : null;
const FILES_DIR = path.resolve(process.env.FILES_DIR || '.');

if (!BOT_TOKEN) {
  console.error('BOT_TOKEN is missing. Copy .env.example to .env and fill in your token.');
  process.exit(1);
}

const bot = new Telegraf(BOT_TOKEN);

function isAllowed(ctx) {
  if (!ALLOWED_USER_ID) return true;
  return ctx.from?.id === ALLOWED_USER_ID;
}

const ALLOWED_EXTS = ['.html', '.md', '.pdf', '.txt'];

function getFiles() {
  return fs.readdirSync(FILES_DIR)
    .filter(f => ALLOWED_EXTS.includes(path.extname(f).toLowerCase()))
    .map(f => {
      const stat = fs.statSync(path.join(FILES_DIR, f));
      return { name: f, mtime: stat.mtime };
    })
    .sort((a, b) => b.mtime - a.mtime);
}

bot.start((ctx) => {
  if (!isAllowed(ctx)) return ctx.reply('Access denied.');
  ctx.reply(
    'Deal File Bot ready.\n\n' +
    '/list — show available files (.html .md .pdf .txt)\n' +
    '/latest — send the most recent file\n' +
    '/get <filename> — send a specific file\n' +
    '/id — show your Telegram user ID'
  );
});

bot.command('id', (ctx) => {
  ctx.reply(`Your Telegram user ID: ${ctx.from.id}`);
});

bot.command('list', (ctx) => {
  if (!isAllowed(ctx)) return ctx.reply('Access denied.');
  const files = getFiles();
  if (files.length === 0) {
    return ctx.reply(`No files found in: ${FILES_DIR}`);
  }
  const lines = files.map((f, i) => `${i + 1}. ${f.name}\n   Modified: ${f.mtime.toLocaleString()}`);
  ctx.reply(`Files in ${FILES_DIR}:\n\n${lines.join('\n\n')}`);
});

bot.command('latest', async (ctx) => {
  if (!isAllowed(ctx)) return ctx.reply('Access denied.');
  const files = getFiles();
  if (files.length === 0) {
    return ctx.reply(`No files found in: ${FILES_DIR}`);
  }
  const latest = files[0];
  const filePath = path.join(FILES_DIR, latest.name);
  await ctx.replyWithDocument({ source: filePath, filename: latest.name });
});

bot.command('get', async (ctx) => {
  if (!isAllowed(ctx)) return ctx.reply('Access denied.');
  const args = ctx.message.text.split(' ').slice(1).join(' ').trim();
  if (!args) {
    return ctx.reply('Usage: /get <filename>\nUse /list to see available files.');
  }

  // Prevent directory traversal
  const filename = path.basename(args);
  if (!ALLOWED_EXTS.includes(path.extname(filename).toLowerCase())) {
    return ctx.reply(`Supported types: ${ALLOWED_EXTS.join(', ')}`);
  }

  const filePath = path.join(FILES_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return ctx.reply(`File not found: ${filename}\nUse /list to see available files.`);
  }

  await ctx.replyWithDocument({ source: filePath, filename });
});

bot.launch();
console.log('Bot started. Press Ctrl+C to stop.');

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
