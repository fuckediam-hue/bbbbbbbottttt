import express from 'express';
import { loadConfig } from './config.js';
import { NamunAgroRepository } from './db/repository.js';
import { createClientBot } from './bots/clientBot.js';
import { createAdminBot } from './bots/adminBot.js';
import { createServer } from './server.js';

let app;
let config = null;
let repo = null;
let clientBot = null;
let adminBot = null;

try {
  config = loadConfig();
  repo = new NamunAgroRepository(config.dbPath);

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

  app = createServer({
    config,
    repo,
    getClientBot: () => clientBot,
    getAdminBot: () => adminBot
  });

  if (clientBot) {
    app.post('/api/telegram/client-webhook', async (req, res) => {
      try {
        await clientBot.handleUpdate(req.body);
      } catch (err) {
        console.error('Client webhook error:', err?.message || err);
      }
      if (!res.headersSent) res.status(200).json({ ok: true });
    });
  }

  if (adminBot) {
    app.post('/api/telegram/admin-webhook', async (req, res) => {
      try {
        await adminBot.handleUpdate(req.body);
      } catch (err) {
        console.error('Admin webhook error:', err?.message || err);
      }
      if (!res.headersSent) res.status(200).json({ ok: true });
    });
  }

  const setupWebhooks = async () => {
    const result = { appUrl: config.appUrl, client: false, admin: false };
    if (!config.hasPublicAppUrl) return result;
    if (clientBot) {
      await clientBot.telegram.setWebhook(`${config.appUrl}/api/telegram/client-webhook`);
      await clientBot.telegram
        .setChatMenuButton({
          menuButton: { type: 'web_app', text: '🌿 Katalog', web_app: { url: config.appUrl } }
        })
        .catch(() => {});
      result.client = true;
    }
    if (adminBot) {
      await adminBot.telegram.setWebhook(`${config.appUrl}/api/telegram/admin-webhook`);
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
      result.admin = true;
    }
    return result;
  };

  app.get('/api/telegram/setup-webhooks', async (_req, res) => {
    try {
      const result = await setupWebhooks();
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({ ok: false, error: err?.message || String(err) });
    }
  });

  if (process.env.VERCEL && config.hasPublicAppUrl) {
    setupWebhooks().catch((err) =>
      console.error('Auto webhook setup error:', err?.message || err)
    );
  }
} catch (err) {
  console.error('Startup error in src/app.js:', err);
  app = express();
  app.use((_req, res) => {
    res.status(500).json({
      ok: false,
      error: err?.message || String(err)
    });
  });
}

export { app, config, repo, clientBot, adminBot };
export default app;
