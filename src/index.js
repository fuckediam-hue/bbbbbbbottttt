import { loadConfig } from './config.js';
import { NamunAgroRepository } from './db/repository.js';
import { createClientBot } from './bots/clientBot.js';
import { createAdminBot } from './bots/adminBot.js';
import { createServer } from './server.js';

const config = loadConfig();
const repo = new NamunAgroRepository(config.dbPath);

let clientBot = null;
let adminBot = null;

if (config.clientBotToken) {
  clientBot = createClientBot({
    config,
    repo,
    getAdminBot: () => adminBot
  });
} else {
  console.warn('CLIENT_BOT_TOKEN is not set — Client bot disabled.');
}

if (config.adminBotToken) {
  adminBot = createAdminBot({
    config,
    repo,
    getClientBot: () => clientBot
  });
} else {
  console.warn('ADMIN_BOT_TOKEN is not set — Admin bot disabled.');
}

const app = createServer({
  config,
  repo,
  getClientBot: () => clientBot,
  getAdminBot: () => adminBot
});

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`NamunAgro server listening on port ${config.port}`);
  if (config.hasPublicAppUrl) {
    console.log(`Public WebApp URL: ${config.appUrl}`);
    console.log(`Public Admin URL:  ${config.appUrl}/admin`);
  } else {
    console.warn(
      'APP_URL is empty or points to localhost. Telegram WebApp buttons are disabled until a public HTTPS APP_URL is configured.'
    );
  }
});

async function startBots() {
  if (clientBot) {
    if (config.hasPublicAppUrl) {
      await clientBot.telegram
        .setChatMenuButton({
          menuButton: {
            type: 'web_app',
            text: '🌿 Katalog',
            web_app: { url: config.appUrl }
          }
        })
        .catch(() => {});
    }
    clientBot
      .launch({ dropPendingUpdates: true })
      .catch((err) => console.error('Client Bot launch error:', err?.message || err));
    console.log('NamunAgro Client Bot polling started');
  }

  if (adminBot) {
    if (config.hasPublicAppUrl) {
      for (const adminId of config.adminUserIds) {
        await adminBot.telegram
          .setChatMenuButton({
            chatId: Number(adminId),
            menuButton: {
              type: 'web_app',
              text: '🛠 Admin Panel',
              web_app: { url: `${config.appUrl}/admin` }
            }
          })
          .catch(() => {});
      }
    }
    adminBot
      .launch({ dropPendingUpdates: true })
      .catch((err) => console.error('Admin Bot launch error:', err?.message || err));
    console.log('NamunAgro Admin Bot polling started');
  }
}

startBots();

const shutdown = (signal) => {
  console.log(`\nReceived ${signal}, shutting down...`);
  try { clientBot?.stop(signal); } catch {}
  try { adminBot?.stop(signal); } catch {}
  server.close(() => process.exit(0));
};

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
