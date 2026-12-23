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
        await clientBot.handleUpdate(req.body, res);
        if (!res.headersSent) res.status(200).json({ ok: true });
      } catch (err) {
        console.error('Client webhook error:', err?.message || err);
        if (!res.headersSent) res.status(500).json({ ok: false });
      }
    });
  }

  if (adminBot) {
    app.post('/api/telegram/admin-webhook', async (req, res) => {
      try {
        await adminBot.handleUpdate(req.body, res);
        if (!res.headersSent) res.status(200).json({ ok: true });
      } catch (err) {
        console.error('Admin webhook error:', err?.message || err);
        if (!res.headersSent) res.status(500).json({ ok: false });
      }
    });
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
