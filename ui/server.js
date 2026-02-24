#!/usr/bin/env node
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import CW from '../src/CW.js';
import fs from 'node:fs/promises';

const CHAINS_DIR = path.join(process.cwd(), 'src', 'chains');
const DATA_DIR = path.join(process.cwd(), 'ui', 'data');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');

async function ensureDataDir() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    try {
      await fs.access(HISTORY_FILE);
    } catch (e) {
      await fs.writeFile(HISTORY_FILE, '[]', 'utf8');
    }
  } catch (e) {
    console.error('Failed to prepare data dir', e);
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  next();
});
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/generate', async (req, res) => {
  try {
    const { chain = 'EVM', mnemonic = '', number = 1, format = '' } = req.body;
    const options = { mnemonic, number, format };
    const cw = new CW(chain, options);
    await cw.init();
    const result = cw.wallet || cw;

    // persist to history (non-blocking)
    (async () => {
      try {
        await ensureDataDir();
        const content = await fs.readFile(HISTORY_FILE, 'utf8');
        const arr = JSON.parse(content || '[]');
        arr.unshift({
          id: Date.now(),
          ts: new Date().toISOString(),
          chain: chain.toUpperCase(),
          options,
          result,
        });
        // keep last 500 entries
        await fs.writeFile(HISTORY_FILE, JSON.stringify(arr.slice(0, 500), null, 2), 'utf8');
      } catch (e) {
        console.error('Failed to write history', e);
      }
    })();

    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ success: false, error: String(err) });
  }
});

app.get('/api/chains', async (req, res) => {
  try {
    const files = await fs.readdir(CHAINS_DIR);
    const chains = [];
    for (const f of files) {
      if (!f.toLowerCase().endsWith('.json')) continue;
      const content = await fs.readFile(path.join(CHAINS_DIR, f), 'utf8');
      try {
        const json = JSON.parse(content);
        const ticker = f.replace(/\.json$/i, '').toUpperCase();
        chains.push({
          ticker,
          title: json.title || ticker,
          formats: json.formats || {},
          flags: json.flags || [],
        });
      } catch (e) {
        // skip invalid json
      }
    }
    // sort alphabetically by ticker
    chains.sort((a, b) => a.ticker.localeCompare(b.ticker));
    res.json({ success: true, chains });
  } catch (err) {
    res.status(500).json({ success: false, error: String(err) });
  }
});

app.get('/api/history', async (req, res) => {
  try {
    await ensureDataDir();
    const content = await fs.readFile(HISTORY_FILE, 'utf8');
    const arr = JSON.parse(content || '[]');
    res.json({ success: true, history: arr });
  } catch (err) {
    res.status(500).json({ success: false, error: String(err) });
  }
});

app.post('/api/history/clear', async (req, res) => {
  try {
    await ensureDataDir();
    await fs.writeFile(HISTORY_FILE, '[]', 'utf8');
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: String(err) });
  }
});

const port = process.env.PORT || 5000;
app.listen(port, '0.0.0.0', () => {
  console.log(`CW UI server running at http://0.0.0.0:${port}`);
});
