import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import util from 'util';
import { fileURLToPath } from 'url';
import * as api from '@actual-app/api';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const DATA_DIR = './actual-cache';

const CONFIG_FILE_PATH = './data/config.json';
const CONFIG_FILE = './data/config.json';

function readServerConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch (err) {
    console.error('config.json Lesefehler:', err);
  }
  return {};
}

function writeServerConfig(payload) {
  if (!fs.existsSync('./data')) fs.mkdirSync('./data', { recursive: true });
  const tmpFile = `${CONFIG_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpFile, CONFIG_FILE);
}

function getRuntimeConfig() {
  const f = readServerConfig();
  return {
    ACTUAL_URL: String(f.ACTUAL_URL ?? process.env.ACTUAL_URL ?? '').trim(),
    ACTUAL_PASSWORD: String(f.ACTUAL_PASSWORD ?? process.env.ACTUAL_PASSWORD ?? ''),
    ACTUAL_SYNC_ID: String(f.ACTUAL_SYNC_ID ?? process.env.ACTUAL_SYNC_ID ?? '').trim(),
    ACTUAL_ENCRYPTION_PASSWORD: String(f.ACTUAL_ENCRYPTION_PASSWORD ?? process.env.ACTUAL_ENCRYPTION_PASSWORD ?? ''),
    DASHBOARD_USER: String(f.DASHBOARD_USER ?? process.env.DASHBOARD_USER ?? 'admin').trim() || 'admin',
    DASHBOARD_PASSWORD: String(f.DASHBOARD_PASSWORD ?? process.env.DASHBOARD_PASSWORD ?? ''),
    DEFAULT_LANG: String(f.DEFAULT_LANG ?? process.env.DEFAULT_LANG ?? 'de'),
    DEFAULT_CURRENCY: String(f.DEFAULT_CURRENCY ?? process.env.DEFAULT_CURRENCY ?? 'EUR')
  };
}

function isSetupComplete() {
  const c = getRuntimeConfig();
  return Boolean(c.ACTUAL_URL && c.ACTUAL_PASSWORD && c.ACTUAL_SYNC_ID);
}

process.on('unhandledRejection', (err) => console.error('Unhandled Rejection:', err));
process.on('uncaughtException', (err) => console.error('Uncaught Exception:', err));

app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT) || 3000;
const ACTUAL_URL = (getRuntimeConfig().ACTUAL_URL || '').replace(/\/+$/, '');
const ACTUAL_PASSWORD = getRuntimeConfig().ACTUAL_PASSWORD || '';
const ACTUAL_SYNC_ID = getRuntimeConfig().ACTUAL_SYNC_ID || '';
const ACTUAL_ENCRYPTION_PASSWORD = getRuntimeConfig().ACTUAL_ENCRYPTION_PASSWORD || '';
const DASHBOARD_USER = process.env.DASHBOARD_USER || 'admin';
const DASHBOARD_PASSWORD = process.env.DASHBOARD_PASSWORD || '';
const DEFAULT_LANG = process.env.DEFAULT_LANG || 'en';
const DEFAULT_CURRENCY = process.env.DEFAULT_CURRENCY || 'EUR';

const CACHE_DIR = path.join(__dirname, 'actual-cache');
const STORAGE_DIR = path.join(__dirname, 'data');
const SETTINGS_FILE = path.join(STORAGE_DIR, 'settings.json');
const SESSIONS_FILE = path.join(STORAGE_DIR, 'sessions.json');
const COOKIE_NAME = 'actual_forecast_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

fs.mkdirSync(CACHE_DIR, { recursive: true });
fs.mkdirSync(STORAGE_DIR, { recursive: true });

function loadSessions() {
  try {
    if (!fs.existsSync(SESSIONS_FILE)) return new Map();
    const raw = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
    const now = Date.now();
    return new Map(Object.entries(raw).filter(([, exp]) => Number(exp) > now));
  } catch {
    return new Map();
  }
}

function saveSessions(map) {
  try {
    const tmp = `${SESSIONS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(map), null, 2), 'utf8');
    fs.renameSync(tmp, SESSIONS_FILE);
  } catch (err) {
    console.error('Failed to persist sessions:', err);
  }
}

const sessions = loadSessions();

function readServerSettings() {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) return null;
    return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function writeServerSettings(payload) {
  const tmpFile = `${SETTINGS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpFile, SETTINGS_FILE);
}

function parseCookies(cookieHeader = '') {
  return Object.fromEntries(
    cookieHeader
      .split(';')
      .map(part => part.trim())
      .filter(Boolean)
      .map(part => {
        const idx = part.indexOf('=');
        return idx === -1 ? [part, ''] : [part.slice(0, idx), decodeURIComponent(part.slice(idx + 1))];
      })
  );
}

function isAuthenticated(req) {
  const { DASHBOARD_PASSWORD } = getRuntimeConfig();
  if (!getRuntimeConfig().DASHBOARD_PASSWORD) return true;
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  if (!token || !sessions.has(token)) return false;

  const expiresAt = sessions.get(token);
  if (Date.now() > expiresAt) {
    sessions.delete(token);
    if (typeof saveSessions === 'function') saveSessions(sessions);
    return false;
  }
  return true;
}

function safeEqual(a = '', b = '') {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function toLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function expandScheduleDates(schedule, startStr, endStr) {
  if (!schedule || schedule.completed) return [];
  const fmt = (dt) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  const normIso = (val) => {
    if (!val) return "";
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
    return "";
  };

  // Wiederholungsregel zuverlässig aus date, _date oder _conditions ermitteln (Objekt bevorzugen)
  const condDate = Array.isArray(schedule._conditions)
    ? schedule._conditions.find(c => c && c.field === "date")?.value
    : null;
  const rawRuleCandidates = [schedule.date, schedule._date, condDate].filter(Boolean);
  let rule = rawRuleCandidates.find(r => typeof r === "object") || rawRuleCandidates[0] || null;
  if (typeof rule === "string" && rule.trim().startsWith("{")) {
    try { rule = JSON.parse(rule); } catch (_) {}
  }

  if (!rule) {
    const nd = normIso(schedule.next_date);
    return nd && nd >= startStr && nd <= endStr ? [nd] : [];
  }
  if (typeof rule === "string" || typeof rule === "number") {
    const dStr = normIso(rule);
    return dStr && dStr >= startStr && dStr <= endStr ? [dStr] : [];
  }

  const freq = String(rule.frequency || "monthly").toLowerCase();
  const interval = Math.max(1, Number(rule.interval) || 1);
  const anchorStr = normIso(rule.start || schedule.next_date);
  if (!anchorStr) return [];

  const [ay, am, ad] = anchorStr.split("-").map(Number);
  const [sy, sm] = startStr.split("-").map(Number);
  const skipWeekend = Boolean(rule.skipWeekend);
  const solveMode = String(rule.weekendSolveMode || "before").toLowerCase();
  const ruleEndDate = (rule.endMode === "on_date" && rule.endDate) ? normIso(rule.endDate) : null;
  const effectiveEnd = (ruleEndDate && ruleEndDate < endStr) ? ruleEndDate : endStr;
  const maxOcc = (rule.endMode === "after_n_occurrences" && Number(rule.endOccurrences) > 0)
    ? Number(rule.endOccurrences)
    : Infinity;

  const patterns = Array.isArray(rule.patterns) ? rule.patterns : [];
  const weekdayMap = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

  const resolveWeekend = (y, m0, day, keepInMonth) => {
    const maxDay = new Date(y, m0 + 1, 0).getDate();
    const clampedDay = Math.min(Math.max(1, day), maxDay);
    const dt = new Date(y, m0, clampedDay, 12, 0, 0);
    if (skipWeekend) {
      const dow = dt.getDay();
      if (dow === 0 || dow === 6) {
        if (solveMode === "after") {
          const fwd = new Date(dt.getTime());
          fwd.setDate(fwd.getDate() + (dow === 6 ? 2 : 1));
          if (keepInMonth && fwd.getMonth() !== m0) {
            dt.setDate(dt.getDate() - (dow === 0 ? 2 : 1));
            return dt;
          }
          return fwd;
        }
        dt.setDate(dt.getDate() - (dow === 0 ? 2 : 1));
      }
    }
    return dt;
  };

  const resolveMonthlyPatterns = (tYear, tMonth) => {
    const maxDay = new Date(tYear, tMonth + 1, 0).getDate();
    if (!patterns.length) return [resolveWeekend(tYear, tMonth, Math.min(ad, maxDay), true)];
    const out = [];
    for (const p of patterns) {
      if (!p || typeof p.value !== "number") continue;
      if (p.type === "day") {
        const td = p.value < 0 ? Math.max(1, maxDay + 1 + p.value) : Math.min(p.value, maxDay);
        out.push(resolveWeekend(tYear, tMonth, td, true));
      } else if (p.type && weekdayMap[String(p.type).toUpperCase()] !== undefined) {
        const targetDow = weekdayMap[String(p.type).toUpperCase()];
        const matchingDays = [];
        for (let d = 1; d <= maxDay; d++) {
          if (new Date(tYear, tMonth, d, 12, 0, 0).getDay() === targetDow) matchingDays.push(d);
        }
        if (matchingDays.length) {
          const idx = p.value < 0 ? matchingDays.length + p.value : p.value - 1;
          const chosen = matchingDays[Math.min(Math.max(0, idx), matchingDays.length - 1)];
          out.push(new Date(tYear, tMonth, chosen, 12, 0, 0));
        }
      }
    }
    return out.length ? out : [resolveWeekend(tYear, tMonth, Math.min(ad, maxDay), true)];
  };

  let step = 0;
  if (maxOcc === Infinity) {
    const anchorMs = new Date(ay, am - 1, ad, 12, 0, 0).getTime();
    const startMs = new Date(startStr + "T12:00:00").getTime();
    if (startMs > anchorMs) {
      if (freq === "daily") step = Math.max(0, Math.floor((startMs - anchorMs) / (86400000 * interval)) - 2);
      else if (freq === "weekly") step = Math.max(0, Math.floor((startMs - anchorMs) / (7 * 86400000 * interval)) - 2);
      else if (freq === "monthly") step = Math.max(0, Math.floor(((sy - ay) * 12 + (sm - am)) / interval) - 2);
      else if (freq === "yearly") step = Math.max(0, Math.floor((sy - ay) / interval) - 1);
    }
  }

  const results = new Set();
  let occCount = 0;
  for (let iter = 0; iter < 5000; iter++, step++) {
    let candidates = [];
    if (freq === "monthly") {
      const totalMonths = ay * 12 + (am - 1) + step * interval;
      const tYear = Math.floor(totalMonths / 12);
      const tMonth = totalMonths % 12;
      candidates = resolveMonthlyPatterns(tYear, tMonth);
    } else if (freq === "yearly") {
      candidates = [resolveWeekend(ay + step * interval, am - 1, ad, true)];
    } else if (freq === "weekly" || freq === "daily") {
      const offsetDays = step * interval * (freq === "weekly" ? 7 : 1);
      const base = new Date(ay, am - 1, ad + offsetDays, 12, 0, 0);
      candidates = [resolveWeekend(base.getFullYear(), base.getMonth(), base.getDate(), false)];
    } else {
      break;
    }

    let allPastEnd = true;
    for (const dt of candidates) {
      occCount++;
      if (occCount > maxOcc) return Array.from(results).sort();
      const iso = fmt(dt);
      if (iso <= effectiveEnd) allPastEnd = false;
      if (iso >= startStr && iso <= effectiveEnd) results.add(iso);
    }
    if (allPastEnd) break;
  }

  return Array.from(results).sort();
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    configured: isSetupComplete(),
    defaults: { lang: getRuntimeConfig().DEFAULT_LANG, currency: getRuntimeConfig().DEFAULT_CURRENCY }
  });
});

app.get('/api/auth-status', (req, res) => {
  const cfg = getRuntimeConfig();
  res.json({
    setupRequired: !isSetupComplete(),
    authRequired: Boolean(cfg.DASHBOARD_PASSWORD),
    authenticated: isAuthenticated(req),
    user: cfg.DASHBOARD_USER || 'admin'
  });
});


app.get('/api/setup/status', (req, res) => {
  const cfg = getRuntimeConfig();
  const configured = isSetupComplete();
  // Falls bereits eingerichtet, Konfigurationsdetails nur an eingeloggte Nutzer ausliefern
  if (configured && !isAuthenticated(req)) {
    return res.json({ configured: true, authRequired: true });
  }
  res.json({
    configured,
    authRequired: Boolean(cfg.DASHBOARD_PASSWORD),
    config: configured ? {
      ACTUAL_URL: cfg.ACTUAL_URL,
      ACTUAL_SYNC_ID: cfg.ACTUAL_SYNC_ID,
      DASHBOARD_USER: cfg.DASHBOARD_USER,
      hasDashboardPassword: Boolean(cfg.DASHBOARD_PASSWORD),
      hasEncryptionPassword: Boolean(cfg.ACTUAL_ENCRYPTION_PASSWORD),
      DEFAULT_LANG: cfg.DEFAULT_LANG,
      DEFAULT_CURRENCY: cfg.DEFAULT_CURRENCY
    } : null
  });
});

app.post('/api/setup/test', async (req, res) => {
  if (isSetupComplete() && !isAuthenticated(req)) {
    return res.status(401).json({ error: 'Nicht angemeldet', authRequired: true });
  }
  const existing = getRuntimeConfig();
  const serverURL = String(req.body?.ACTUAL_URL || existing.ACTUAL_URL || '').trim().replace(/\/+$/, '');
  const password = req.body?.ACTUAL_PASSWORD || existing.ACTUAL_PASSWORD || '';

  if (!serverURL || !password) {
    return res.status(400).json({ error: 'Bitte Server-URL und Actual-Passwort eingeben.' });
  }

  const testCacheDir = '/tmp/actual-setup-test';
  if (!fs.existsSync(testCacheDir)) fs.mkdirSync(testCacheDir, { recursive: true });

  try {
    await api.init({ dataDir: testCacheDir, serverURL, password });
    const budgets = await api.getBudgets();
    await api.shutdown();

    const uniqueBudgets = [];
    const seen = new Set();
    for (const b of budgets || []) {
      const syncId = b.groupId || b.id;
      if (!syncId || seen.has(syncId)) continue;
      seen.add(syncId);
      uniqueBudgets.push({
        syncId,
        name: b.name || syncId,
        encrypted: Boolean(b.encryptKeyId || b.hasKey)
      });
    }
    res.json({ ok: true, budgets: uniqueBudgets });
  } catch (err) {
    try { await api.shutdown(); } catch {}
    const msg = err?.message || (typeof err === 'string' ? err : 'Verbindung zu Actual fehlgeschlagen.');
    res.status(400).json({ error: msg });
  }
});

app.post('/api/setup', (req, res) => {
  if (isSetupComplete() && !isAuthenticated(req)) {
    return res.status(401).json({ error: 'Nicht angemeldet', authRequired: true });
  }
  const existing = getRuntimeConfig();
  const body = req.body || {};

  const nextConfig = {
    ACTUAL_URL: String(body.ACTUAL_URL ?? existing.ACTUAL_URL ?? '').trim().replace(/\/+$/, ''),
    ACTUAL_PASSWORD: body.ACTUAL_PASSWORD ? String(body.ACTUAL_PASSWORD) : existing.ACTUAL_PASSWORD,
    ACTUAL_SYNC_ID: String(body.ACTUAL_SYNC_ID ?? existing.ACTUAL_SYNC_ID ?? '').trim(),
    ACTUAL_ENCRYPTION_PASSWORD: body.ACTUAL_ENCRYPTION_PASSWORD !== undefined
      ? String(body.ACTUAL_ENCRYPTION_PASSWORD)
      : existing.ACTUAL_ENCRYPTION_PASSWORD,
    DASHBOARD_USER: String(body.DASHBOARD_USER ?? existing.DASHBOARD_USER ?? 'admin').trim() || 'admin',
    DASHBOARD_PASSWORD: body.DASHBOARD_PASSWORD !== undefined
      ? String(body.DASHBOARD_PASSWORD)
      : existing.DASHBOARD_PASSWORD,
    DEFAULT_LANG: String(body.DEFAULT_LANG ?? existing.DEFAULT_LANG ?? 'de'),
    DEFAULT_CURRENCY: String(body.DEFAULT_CURRENCY ?? existing.DEFAULT_CURRENCY ?? 'EUR'),
    updatedAt: new Date().toISOString()
  };

  if (!nextConfig.ACTUAL_URL || !nextConfig.ACTUAL_PASSWORD || !nextConfig.ACTUAL_SYNC_ID) {
    return res.status(400).json({ error: 'Server-URL, Actual-Passwort und Budget (Sync-ID) sind erforderlich.' });
  }

  writeServerConfig(nextConfig);

  // Direkt gültige Session ausstellen, falls Dashboard-Passwort gesetzt ist
  if (nextConfig.DASHBOARD_PASSWORD) {
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, Date.now() + SESSION_TTL_MS);
    if (typeof saveSessions === 'function') saveSessions(sessions);
    const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const cookieParts = [
      `${COOKIE_NAME}=${token}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
    ];
    if (isSecure) cookieParts.push('Secure');
    res.setHeader('Set-Cookie', cookieParts.join('; '));
  }

  res.json({ ok: true });
});

app.post('/api/login', (req, res) => {
  if (!getRuntimeConfig().DASHBOARD_PASSWORD) return res.json({ ok: true, authEnabled: false });

  const { username = '', password = '' } = req.body || {};
  if (safeEqual(username.trim(), DASHBOARD_USER) && safeEqual(password, DASHBOARD_PASSWORD)) {
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, Date.now() + SESSION_TTL_MS);
    saveSessions(sessions);

    const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    const cookieParts = [
      `${COOKIE_NAME}=${token}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
    ];
    if (isSecure) cookieParts.push('Secure');

    res.setHeader('Set-Cookie', cookieParts.join('; '));
    return res.json({ ok: true });
  }

  return res.status(401).json({ error: 'Invalid credentials' });
});

app.post('/api/logout', (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  if (token) {
    sessions.delete(token);
    saveSessions(sessions);
  }
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  res.json({ ok: true });
});

app.get('/api/settings', (req, res) => {
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized', authRequired: true });
  res.json({ settings: readServerSettings() });
});

app.post('/api/settings', (req, res) => {
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized', authRequired: true });
  try {
    const payload = { ...req.body, updatedAt: new Date().toISOString() };
    writeServerSettings(payload);
    res.json({ ok: true, updatedAt: payload.updatedAt });
  } catch {
    res.status(500).json({ error: 'Could not persist settings' });
  }
});

let isSyncing = false;

async function fetchLiveForecastData(requestedUntilStr) {
  const { ACTUAL_URL, ACTUAL_PASSWORD, ACTUAL_SYNC_ID, ACTUAL_ENCRYPTION_PASSWORD } = getRuntimeConfig();
  if (!ACTUAL_URL || !ACTUAL_PASSWORD || !ACTUAL_SYNC_ID) {
    throw new Error('Missing ACTUAL_URL, ACTUAL_PASSWORD, or ACTUAL_SYNC_ID environment variables.');
  }

  await api.init({
    dataDir: CACHE_DIR,
    serverURL: ACTUAL_URL,
    password: ACTUAL_PASSWORD
  });

  try {
    try {
      if (ACTUAL_ENCRYPTION_PASSWORD) {
        await api.downloadBudget(ACTUAL_SYNC_ID, { password: ACTUAL_ENCRYPTION_PASSWORD });
      } else {
        await api.downloadBudget(ACTUAL_SYNC_ID);
      }
    } catch (dlErr) {
      console.warn('downloadBudget notice:', dlErr?.message || dlErr);
    }

    const budgets = await api.getBudgets();
    const localBudget = budgets.find(b => b.id && b.groupId === ACTUAL_SYNC_ID) || budgets.find(b => b.id);
    if (!localBudget) throw new Error('Budget file not found for configured ACTUAL_SYNC_ID.');
    await api.loadBudget(localBudget.id);

    const accounts = await api.getAccounts();
    const accountDetails = [];
    for (const acc of accounts) {
      if (acc.closed) continue;
      const balance = await api.getAccountBalance(acc.id);
      accountDetails.push({
        id: acc.id,
        name: acc.name,
        offbudget: Boolean(acc.offbudget),
        balance: balance / 100
      });
    }

    const schedules = await api.getSchedules();
    const payees = await api.getPayees();
    const categories = await api.getCategories();
    const categoryGroups = await api.getCategoryGroups();

    const payeeMap = Object.fromEntries(payees.map(p => [p.id, p]));
    const accountMap = Object.fromEntries(accounts.map(a => [a.id, a.name]));
    const groupMap = Object.fromEntries(categoryGroups.map(g => [g.id, g]));

    const today = new Date();
    const todayStr = toLocalISO(today);
    const currentMonthStr = todayStr.slice(0, 7);

    const defaultHorizon = new Date(today.getFullYear(), today.getMonth() + 3, 0);
    const maxHorizon = new Date(today.getFullYear() + 5, today.getMonth(), today.getDate());
    let horizonEndStr = toLocalISO(defaultHorizon);

    if (requestedUntilStr && /^\d{4}-\d{2}-\d{2}$/.test(requestedUntilStr) && requestedUntilStr > horizonEndStr) {
      const maxStr = toLocalISO(maxHorizon);
      horizonEndStr = requestedUntilStr > maxStr ? maxStr : requestedUntilStr;
    }

    const upcomingSchedules = [];

    for (const s of schedules) {
      const occurrenceDates = expandScheduleDates(s, todayStr, horizonEndStr);
      if (!occurrenceDates.length) continue;

      const rawAmtField = s.amount !== undefined ? s.amount : s._amount;
      const rawAmount = typeof rawAmtField === 'object' && rawAmtField !== null ? rawAmtField.num1 : rawAmtField;
      const amount = (rawAmount || 0) / 100;

      const payeeId = s.payee || s._payee;
      const accountId = s.account || s._account;
      const categoryId = s.category || s._category || null;
      const payeeObj = payeeMap[payeeId] || {};
      const schedTitle = s.name || payeeObj.name || 'Scheduled Transaction';
      const transferAccountId = payeeObj.transfer_acct && payeeObj.transfer_acct !== accountId
        ? payeeObj.transfer_acct
        : null;

      for (const occDate of occurrenceDates) {
        upcomingSchedules.push({
          id: `${s.id}_${occDate}`,
          name: schedTitle,
          payee: payeeObj.name || '',
          accountId,
          accountName: accountMap[accountId] || 'Unknown',
          categoryId,
          date: occDate,
          amount,
          isTransfer: Boolean(transferAccountId),
          transferPeerAccountId: transferAccountId
        });

        if (transferAccountId && accountMap[transferAccountId]) {
          upcomingSchedules.push({
            id: `${s.id}_${occDate}_transfer_in`,
            name: `${schedTitle} (${accountMap[accountId] || 'Transfer'})`,
            payee: accountMap[accountId] || '',
            accountId: transferAccountId,
            accountName: accountMap[transferAccountId],
            categoryId: null,
            date: occDate,
            amount: -amount,
            isTransfer: true,
            transferPeerAccountId: accountId
          });
        }
      }
    }

    upcomingSchedules.sort((a, b) => a.date.localeCompare(b.date));

    // Read current month budget balances for all expense categories
    const budgetMonth = await api.getBudgetMonth(currentMonthStr);
    const budgetGroupMap = Object.fromEntries((budgetMonth?.categoryGroups || []).map(g => [g.id, g]));
    const budgetCategories = [];

    for (const cat of categories) {
      if (cat.hidden || cat.is_income) continue;
      const grpId = cat.group_id || cat.group;
      const grp = groupMap[grpId];
      if (!grp || grp.hidden || grp.is_income) continue;

      const bGroup = budgetGroupMap[grpId];
      const bCat = bGroup?.categories?.find(c => (c.id || c.category) === cat.id);
      const remaining = bCat ? (bCat.balance || 0) / 100 : 0;


            const budgeted = bCat ? Number(((bCat.budgeted || 0) / 100).toFixed(2)) : 0;
      const rawSpent = bCat ? (bCat.spent || 0) / 100 : 0;
      const spentActual = Number(Math.abs(Math.min(0, rawSpent)).toFixed(2));
      const simRemaining = Number(Math.max(0, budgeted - spentActual).toFixed(2));

      budgetCategories.push({
        id: cat.id,
        name: cat.name,
        groupName: grp.name,
        budgeted,
        spentActual,
        remaining: simRemaining
      });
    }

    return {
      updatedAt: new Date().toISOString(),
      today: todayStr,
      loadedUntil: horizonEndStr,
      defaults: { lang: DEFAULT_LANG, currency: DEFAULT_CURRENCY },
      accounts: accountDetails,
      upcomingSchedules,
      budgetCategories,
      savedSettings: readServerSettings()
    };
  } finally {
    await api.shutdown();
  }
}

app.get('/api/forecast', async (req, res) => {
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized', authRequired: true });
  if (isSyncing) return res.status(429).json({ error: 'Sync already in progress, please retry shortly.' });

  isSyncing = true;
  try {
    const data = await fetchLiveForecastData(req.query.until);
    res.json(data);
  } catch (err) {
    const msg = err?.stack || err?.message || util.inspect(err);
    console.error('Forecast error:', msg);
    res.status(500).json({ error: err?.message || 'Failed to fetch Actual Budget data' });
  } finally {
    isSyncing = false;
  }
});


async function fetchHistoricalAnalytics(monthsBackParam) {
  const { ACTUAL_URL, ACTUAL_PASSWORD, ACTUAL_SYNC_ID, ACTUAL_ENCRYPTION_PASSWORD } = getRuntimeConfig();
  if (!ACTUAL_URL || !ACTUAL_PASSWORD || !ACTUAL_SYNC_ID) {
    throw new Error('Missing ACTUAL_URL, ACTUAL_PASSWORD, or ACTUAL_SYNC_ID environment variables.');
  }

  await api.init({
    dataDir: CACHE_DIR,
    serverURL: ACTUAL_URL,
    password: ACTUAL_PASSWORD
  });

  try {
    try {
      if (ACTUAL_ENCRYPTION_PASSWORD) {
        await api.downloadBudget(ACTUAL_SYNC_ID, { password: ACTUAL_ENCRYPTION_PASSWORD });
      } else {
        await api.downloadBudget(ACTUAL_SYNC_ID);
      }
    } catch {}

    const budgets = await api.getBudgets();
    const localBudget = budgets.find(b => b.id && b.groupId === ACTUAL_SYNC_ID) || budgets.find(b => b.id);
    if (!localBudget) throw new Error('Budget file not found.');
    await api.loadBudget(localBudget.id);

    const accounts = await api.getAccounts();
    const payeesList = await api.getPayees();
    const commonPayees = typeof api.getCommonPayees === 'function' ? await api.getCommonPayees() : [];
    const categoriesList = await api.getCategories();

    const accNameById = Object.fromEntries(accounts.map(a => [a.id, a.name]));
    const payeeMap = {};
    for (const p of [...payeesList, ...commonPayees]) {
      if (!p || !p.id) continue;
      payeeMap[p.id] = p.transfer_acct
        ? `Umbuchung: ${accNameById[p.transfer_acct] || p.name || 'Konto'}`
        : (p.name || '');
    }
    const categoryMap = Object.fromEntries(categoriesList.map(c => [c.id, c.name]));

    const activeAccounts = accounts.filter(a => !a.closed);
    const currentBalances = {};
    for (const acc of activeAccounts) {
      currentBalances[acc.id] = (await api.getAccountBalance(acc.id)) / 100;
    }

    const today = new Date();
    const todayStr = toLocalISO(today);
    const monthsBack = monthsBackParam === 'all' ? 60 : Math.min(60, Math.max(4, Number(monthsBackParam) || 6));
    const startDt = new Date(today.getFullYear(), today.getMonth() - (monthsBack - 1), 1);
    const startStr = toLocalISO(startDt);
    const fifoStartStr = '2015-01-01';

    const allTx = [];
    for (const acc of activeAccounts) {
      const txs = await api.getTransactions(acc.id, fifoStartStr, todayStr);
      for (const tx of txs) {
        if (tx.is_parent || (Array.isArray(tx.subtransactions) && tx.subtransactions.length > 0)) continue;
        const pId = tx.payee || tx.payee_id || null;
        const cId = tx.category || tx.category_id || null;
        const pName = (pId && payeeMap[pId]) || tx.imported_payee || tx.notes || (tx.transfer_id ? 'Umbuchung' : 'Buchung');
        const cName = (cId && categoryMap[cId]) || (tx.transfer_id ? 'Umbuchung' : 'Ohne Kategorie');

        allTx.push({
          id: tx.id,
          accountId: acc.id,
          offbudget: Boolean(acc.offbudget),
          date: tx.date,
          amount: (tx.amount || 0) / 100,
          isTransfer: Boolean(tx.transfer_id),
          accountName: acc.name,
          payeeName: pName,
          categoryName: cName,
          notes: tx.notes || ''
        });
      }
    }

    const txByAccAndDate = {};
    for (const tx of allTx) {
      if (tx.date < startStr || tx.date > todayStr) continue;
      if (!txByAccAndDate[tx.accountId]) txByAccAndDate[tx.accountId] = {};
      txByAccAndDate[tx.accountId][tx.date] = (txByAccAndDate[tx.accountId][tx.date] || 0) + tx.amount;
    }

    const dates = [];
    for (let d = new Date(startDt); d <= today; d.setDate(d.getDate() + 1)) {
      dates.push(toLocalISO(d));
    }

    const balanceSeries = {};
    for (const acc of activeAccounts) {
      const series = new Array(dates.length);
      let running = currentBalances[acc.id] || 0;
      for (let i = dates.length - 1; i >= 0; i--) {
        series[i] = Number(running.toFixed(2));
        const dayDelta = txByAccAndDate[acc.id]?.[dates[i]] || 0;
        running -= dayDelta;
      }
      balanceSeries[acc.id] = series;
    }

    const onBudgetTx = allTx
      .filter(tx => !tx.offbudget && !tx.isTransfer && tx.amount !== 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    const incomeBuckets = [];
    const ageSamples = [];
    for (const tx of onBudgetTx) {
      if (tx.amount > 0) {
        incomeBuckets.push({ date: tx.date, remaining: tx.amount });
      } else {
        let toSpend = Math.abs(tx.amount);
        let weightedDays = 0;
        let matchedAmt = 0;
        const spendMs = new Date(tx.date + 'T12:00:00').getTime();

        while (toSpend > 0.005 && incomeBuckets.length > 0) {
          const head = incomeBuckets[0];
          const take = Math.min(head.remaining, toSpend);
          const incMs = new Date(head.date + 'T12:00:00').getTime();
          const ageDays = Math.max(0, Math.round((spendMs - incMs) / 86400000));
          weightedDays += ageDays * take;
          matchedAmt += take;
          head.remaining -= take;
          toSpend -= take;
          if (head.remaining <= 0.005) incomeBuckets.shift();
        }
        if (matchedAmt > 0) {
          ageSamples.push({ date: tx.date, age: weightedDays / matchedAmt, amount: matchedAmt });
        }
      }
    }

    const recent10 = ageSamples.slice(-10);
    const currentAgeDays = recent10.length
      ? Math.round(recent10.reduce((s, x) => s + x.age, 0) / recent10.length)
      : 0;
    const prev10 = ageSamples.slice(-20, -10);
    const prevAgeDays = prev10.length
      ? Math.round(prev10.reduce((s, x) => s + x.age, 0) / prev10.length)
      : currentAgeDays;

    const unspentPool = incomeBuckets.reduce((s, b) => s + b.remaining, 0);
    const oldestBucketDate = incomeBuckets[0]?.date || todayStr;
    const oldestUnspentDays = Math.max(0, Math.round((today.getTime() - new Date(oldestBucketDate + 'T12:00:00').getTime()) / 86400000));

    const compactTx = allTx
      .filter(tx => tx.date <= todayStr)
      .map(tx => ({
        accountId: tx.accountId,
        offbudget: tx.offbudget,
        date: tx.date,
        amount: Number(tx.amount.toFixed(2)),
        isTransfer: tx.isTransfer,
        accountName: tx.accountName || '',
        payeeName: tx.payeeName || 'Buchung',
        categoryName: tx.categoryName || 'Ohne Kategorie',
        notes: tx.notes || ''
      }));

    return {
      startStr,
      todayStr,
      dates,
      balanceSeries,
      transactions: compactTx,
      ageOfMoney: {
        days: currentAgeDays,
        trend: currentAgeDays - prevAgeDays,
        unspentPool: Number(unspentPool.toFixed(2)),
        oldestBucketDate,
        oldestUnspentDays
      }
    };
  } finally {
    await api.shutdown();
  }
}

app.get('/api/history', async (req, res) => {
  if (!isAuthenticated(req)) return res.status(401).json({ error: 'Unauthorized', authRequired: true });
  if (isSyncing) return res.status(429).json({ error: 'Sync already in progress, please retry shortly.' });

  isSyncing = true;
  try {
    const data = await fetchHistoricalAnalytics(req.query.months);
    res.json(data);
  } catch (err) {
    console.error('History error:', err?.message || err);
    res.status(500).json({ error: err?.message || 'Failed to load history' });
  } finally {
    isSyncing = false;
  }
});


async function fetchBudgetMatrixData(startMonthStr, monthCount = 12, historyMonths = 0) {
  if (!ACTUAL_URL || !ACTUAL_PASSWORD || !ACTUAL_SYNC_ID) {
    throw new Error("Missing ACTUAL_URL, ACTUAL_PASSWORD, or ACTUAL_SYNC_ID.");
  }
  await api.init({ dataDir: CACHE_DIR, serverURL: ACTUAL_URL, password: ACTUAL_PASSWORD });
  try {
    try {
      if (ACTUAL_ENCRYPTION_PASSWORD) {
        await api.downloadBudget(ACTUAL_SYNC_ID, { password: ACTUAL_ENCRYPTION_PASSWORD });
      } else {
        await api.downloadBudget(ACTUAL_SYNC_ID);
      }
    } catch {}

    const budgets = await api.getBudgets();
    const localBudget = budgets.find(b => b.id && b.groupId === ACTUAL_SYNC_ID) || budgets.find(b => b.id);
    if (!localBudget) throw new Error("Budget file not found.");
    await api.loadBudget(localBudget.id);

    const today = new Date();
    const todayStr = toLocalISO(today);
    const currentMonthStr = todayStr.slice(0, 7);

    let [sy, sm] = (startMonthStr && /^\d{4}-\d{2}$/.test(startMonthStr))
      ? startMonthStr.split("-").map(Number)
      : currentMonthStr.split("-").map(Number);

    const histOffset = Math.max(0, Math.min(24, Number(historyMonths) || 0));
    const months = [];
    for (let i = -histOffset; i < monthCount; i++) {
      const d = new Date(sy, (sm - 1) + i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    }

    const firstMonthStart = `${months[0]}-01`;
    const [ly, lm] = months[months.length - 1].split("-").map(Number);
    const lastMonthEnd = toLocalISO(new Date(ly, lm, 0));

    // Terminpläne für den 12-Monats-Zeitraum ausrollen
    const schedules = await api.getSchedules();
    const scheduledByCatMonth = {};
    const scheduleDetailsByCatMonth = {};
    const scheduledIncomeByMonth = {};
    const scheduledIncomeDetails = {};

    for (const s of schedules) {
      if (s.completed) continue;
      const occDates = expandScheduleDates(s, firstMonthStart, lastMonthEnd);
      if (!occDates.length) continue;
      const rawAmtField = s.amount !== undefined ? s.amount : s._amount;
      const rawAmount = typeof rawAmtField === "object" && rawAmtField !== null ? rawAmtField.num1 : rawAmtField;
      const amount = (rawAmount || 0) / 100;
      if (Math.abs(amount) < 0.005) continue;

      const catId = s.category || s._category || null;
      const payeeId = s.payee || s._payee || null;
      const payeeObj = (typeof payeeMap !== "undefined" && payeeId && payeeMap[payeeId]) ? payeeMap[payeeId] : {};
      const isInternalTransfer = Boolean(payeeObj.transfer_acct);
      const title = s.name || payeeObj.name || "Terminplan";

      for (const occDate of occDates) {
        const ym = occDate.slice(0, 7);
        if (amount > 0 && !isInternalTransfer) {
          scheduledIncomeByMonth[ym] = Number(((scheduledIncomeByMonth[ym] || 0) + amount).toFixed(2));
          if (!scheduledIncomeDetails[ym]) scheduledIncomeDetails[ym] = [];
          scheduledIncomeDetails[ym].push({ date: occDate, name: title, amount });
        }
        if (catId) {
          const key = `${catId}_${ym}`;
          scheduledByCatMonth[key] = Number(((scheduledByCatMonth[key] || 0) + amount).toFixed(2));
          if (!scheduleDetailsByCatMonth[key]) scheduleDetailsByCatMonth[key] = [];
          scheduleDetailsByCatMonth[key].push({ date: occDate, name: title, amount });
        }
      }
    }

    const groupMap = new Map();
    const monthTotals = {};

    for (const ym of months) {
      const bm = await api.getBudgetMonth(ym);
      monthTotals[ym] = {
        budgeted: 0,
        spent: 0,
        scheduled: 0,
        incomeBudgeted: 0,
        incomeActual: 0
      };

      for (const grp of (bm.categoryGroups || [])) {
        if (grp.hidden) continue;
        if (!groupMap.has(grp.id)) {
          groupMap.set(grp.id, {
            id: grp.id,
            name: grp.name,
            isIncome: Boolean(grp.is_income),
            categories: new Map()
          });
        }
        const gEntry = groupMap.get(grp.id);

        for (const cat of (grp.categories || [])) {
          if (cat.hidden) continue;
          if (!gEntry.categories.has(cat.id)) {
            gEntry.categories.set(cat.id, {
              id: cat.id,
              name: cat.name,
              groupId: grp.id,
              groupName: grp.name,
              isIncome: Boolean(grp.is_income),
              cells: {}
            });
          }
          const cEntry = gEntry.categories.get(cat.id);
          const bGrp = bm?.categoryGroups?.find(g => g.id === grp.id) || bm?.categoryGroups?.find(g => g.name === grp.name);
        const bCat = bGrp?.categories?.find(c => c.id === cat.id) || bGrp?.categories?.find(c => c.name === cat.name) || cat;
        const budgeted = (bCat.budgeted ?? cat.budgeted ?? 0) / 100;
          const rawSpentCents = bCat ? (bCat.spent || 0) : 0;
          const rawReceivedCents = bCat ? (bCat.received || 0) : 0;
          const computedSpent = grp.is_income
            ? (Math.abs(rawReceivedCents) > 0 ? Math.abs(rawReceivedCents) / 100 : Math.abs(rawSpentCents) / 100)
            : (rawSpentCents / 100);
          const spent = computedSpent;
          const balance = (cat.balance || 0) / 100;
          const key = `${cat.id}_${ym}`;
          const scheduled = Number((scheduledByCatMonth[key] || 0).toFixed(2));
          const schedulesList = scheduleDetailsByCatMonth[key] || [];

          const isPastOrCurMonth = ym <= currentMonthStr;
          const actualIncome = grp.is_income
            ? (isPastOrCurMonth ? Math.abs(spent) : (Math.abs(spent) + Math.abs(scheduled)))
            : 0;

          cEntry.cells[ym] = {
            budgeted,
            spent,
            scheduled,
            balance,
            actualIncome: Number(actualIncome.toFixed(2)),
            schedules: schedulesList
          };

          if (grp.is_income) {
            (monthTotals[ym] = monthTotals[ym] || { budgeted: 0, spent: 0, incomeBudgeted: 0, incomeActual: 0 }), monthTotals[ym].incomeBudgeted += budgeted;
            (monthTotals[ym] = monthTotals[ym] || { budgeted: 0, spent: 0, incomeBudgeted: 0, incomeActual: 0 }), monthTotals[ym].incomeActual += spent + scheduled;
          } else {
            (monthTotals[ym] = monthTotals[ym] || { budgeted: 0, spent: 0, incomeBudgeted: 0, incomeActual: 0 }), monthTotals[ym].budgeted += budgeted;
            (monthTotals[ym] = monthTotals[ym] || { budgeted: 0, spent: 0, incomeBudgeted: 0, incomeActual: 0 }), monthTotals[ym].spent += spent;
            monthTotals[ym].scheduled += scheduled;
          }
        }
      }
    }

    const groups = Array.from(groupMap.values()).map(g => ({
      id: g.id,
      name: g.name,
      isIncome: g.isIncome,
      categories: Array.from(g.categories.values())
    }));

    return {
      updatedAt: new Date().toISOString(),
      currentMonth: currentMonthStr,
      months,
      groups,
      monthTotals,
      scheduledIncomeByMonth,
      scheduledIncomeDetails
    };
  } finally {
    await api.shutdown();
  }
}

app.get("/api/budget-matrix", async (req, res) => {
  if (!isAuthenticated(req)) return res.status(401).json({ error: "Unauthorized" });
  if (isSyncing) return res.status(429).json({ error: "Sync bereits aktiv, bitte kurz warten." });
  isSyncing = true;
  try {
    const start = String(req.query.start || "");
    const count = Math.min(24, Math.max(3, Number(req.query.months) || 12));
    const histCount = Math.min(24, Math.max(0, Number(req.query.history) || 0));
    const data = await fetchBudgetMatrixData(start, count, histCount);
    res.json(data);
  } catch (err) {
    console.error("Budget-Matrix Fehler:", err);
    res.status(500).json({ error: err.message });
  } finally {
    isSyncing = false;
  }
});

app.post("/api/budget-matrix/commit", async (req, res) => {
  if (!isAuthenticated(req)) return res.status(401).json({ error: "Unauthorized" });
  const changes = Array.isArray(req.body?.changes) ? req.body.changes : [];
  if (!changes.length) return res.status(400).json({ error: "Keine Änderungen übergeben." });
  if (isSyncing) return res.status(429).json({ error: "Sync bereits aktiv, bitte kurz warten." });

  isSyncing = true;
  try {
    await api.init({ dataDir: CACHE_DIR, serverURL: ACTUAL_URL, password: ACTUAL_PASSWORD });
    try {
      if (ACTUAL_ENCRYPTION_PASSWORD) {
        await api.downloadBudget(ACTUAL_SYNC_ID, { password: ACTUAL_ENCRYPTION_PASSWORD });
      } else {
        await api.downloadBudget(ACTUAL_SYNC_ID);
      }
      const budgets = await api.getBudgets();
      const localBudget = budgets.find(b => b.id && b.groupId === ACTUAL_SYNC_ID) || budgets.find(b => b.id);
      if (!localBudget) throw new Error("Budget file not found.");
      await api.loadBudget(localBudget.id);

      for (const item of changes) {
        if (!/^\d{4}-\d{2}$/.test(item.month) || !item.categoryId) continue;
        const cents = Math.round(Number(item.amount) * 100);
        await api.setBudgetAmount(item.month, item.categoryId, cents);
      }
      await api.sync();
      res.json({ ok: true, applied: changes.length });
    } finally {
      await api.shutdown();
    }
  } catch (err) {
    console.error("Budget-Matrix Commit Fehler:", err);
    res.status(500).json({ error: err.message });
  } finally {
    isSyncing = false;
  }
});

app.get('/favicon.ico', (_req, res) => {
  res.type('image/svg+xml').send('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#38bdf8"/><path d="M22 68 L42 46 L58 56 L78 30" stroke="#0f172a" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>');
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`Actual Cashflow Forecast running on port ${PORT}`);
});
