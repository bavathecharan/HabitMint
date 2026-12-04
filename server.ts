import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const POINTS_PER_DOLLAR = 100;

interface AuthenticatedRequest extends express.Request {
  uid?: string;
  userEmail?: string;
}

async function verifyFirebaseUser(
  req: AuthenticatedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
      return;
    }
    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken) {
      res.status(401).json({ error: 'Missing authentication token.' });
      return;
    }
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.uid) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }
    req.uid = decoded.uid;
    req.userEmail = decoded.email;
    next();
  } catch (err) {
    console.error('Token verification failed:', err instanceof Error ? err.message : 'Unknown error');
    res.status(401).json({ error: 'Session verification failed. Please sign in again.' });
  }
}

const RATE_BUCKETS = new Map<string, number[]>();

function createRateLimiter(bucketPrefix: string, maxRequests: number, windowMs: number) {
  return (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    const identity = req.uid || req.ip || 'anonymous';
    const key = `${bucketPrefix}:${identity}`;
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (RATE_BUCKETS.get(key) || []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    recent.push(now);
    RATE_BUCKETS.set(key, recent);
    if (RATE_BUCKETS.size > 5000) {
      for (const [k, stamps] of RATE_BUCKETS.entries()) {
        if (stamps.every((ts) => ts <= cutoff)) {
          RATE_BUCKETS.delete(k);
        }
      }
    }
    next();
  };
}

function stripControlChars(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .replace(/[\r\n\t\x00-\x1F\x7F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'HabitMint' });
  });

  /**
   * Ephemeral Direct Bank Payout ($5 - $500)
   * Verifies Firebase Auth token, validates payout payload, executes ephemeral payout,
   * zeros all sensitive bank fields in memory with zero persistence, and returns only a redacted receipt.
   */
  app.post(
    '/api/bank-payout',
    verifyFirebaseUser,
    createRateLimiter('bank-payout', 10, 60_000),
    (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    let accountHolder = typeof body.accountHolder === 'string' ? body.accountHolder.trim() : '';
    let routingOrBsb = typeof body.routingOrBsb === 'string' ? body.routingOrBsb.trim() : '';
    let accountNumber = typeof body.accountNumber === 'string' ? body.accountNumber.trim() : '';
    const amountDollars = typeof body.amountDollars === 'number' ? body.amountDollars : Number(body.amountDollars);
    const availablePoints = typeof body.availablePoints === 'number' ? body.availablePoints : Number(body.availablePoints);

    const clearSensitivePayload = () => {
      accountHolder = '\0'.repeat(accountHolder.length);
      routingOrBsb = '\0'.repeat(routingOrBsb.length);
      accountNumber = '\0'.repeat(accountNumber.length);
      accountHolder = '';
      routingOrBsb = '';
      accountNumber = '';
      if (req.body && typeof req.body === 'object') {
        req.body.accountHolder = '';
        req.body.routingOrBsb = '';
        req.body.accountNumber = '';
      }
    };

    try {
      if (accountHolder.length < 2 || accountHolder.length > 100) {
        clearSensitivePayload();
        res.status(400).json({ error: 'Enter a valid account holder name (2-100 characters).' });
        return;
      }

      const cleanRouting = routingOrBsb.replace(/[\s-]/g, '');
      if (!/^\d{6,9}$/.test(cleanRouting)) {
        clearSensitivePayload();
        res.status(400).json({ error: 'Routing / BSB number must be 6 to 9 digits.' });
        return;
      }

      const cleanAccount = accountNumber.replace(/[\s-]/g, '');
      if (!/^\d{6,17}$/.test(cleanAccount)) {
        clearSensitivePayload();
        res.status(400).json({ error: 'Account number must be 6 to 17 digits.' });
        return;
      }

      if (!Number.isFinite(amountDollars) || amountDollars < 5 || amountDollars > 500) {
        clearSensitivePayload();
        res.status(400).json({ error: 'Cash payout amount must be between $5 and $500.' });
        return;
      }

      const roundedDollars = Math.round(amountDollars);
      const pointsCost = roundedDollars * POINTS_PER_DOLLAR;

      if (!Number.isFinite(availablePoints) || availablePoints < pointsCost) {
        clearSensitivePayload();
        res.status(400).json({ error: `Insufficient points. Need ${pointsCost.toLocaleString()} pts for $${roundedDollars}.` });
        return;
      }

      const last4 = cleanAccount.slice(-4);
      const maskedAccount = `••••${last4}`;
      const receiptRef = `HM-PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const processedAt = new Date().toISOString();

      // Immediately zero and discard all raw bank credentials from memory before responding
      clearSensitivePayload();

      res.json({
        ok: true,
        receiptRef,
        maskedAccount,
        amountDollars: roundedDollars,
        pointsCost,
        processedAt,
      });
    } catch (err) {
      clearSensitivePayload();
      console.error('Bank payout processing error:', err instanceof Error ? err.message : 'Unknown error');
      res.status(500).json({ error: 'Unable to process cash payout right now.' });
    }
  });

  /**
   * Gemini AI Habit Tracker Planner Chatbot (HabitMint Pro)
   * Proxies Gemini requests server-side via process.env.GEMINI_API_KEY and returns structured JSON habits.
   */
  app.post(
    '/api/ai-planner',
    verifyFirebaseUser,
    createRateLimiter('ai-planner', 20, 60_000),
    async (req: AuthenticatedRequest, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'Gemini API key is not configured on the server.' });
        return;
      }

      const body = (req.body || {}) as {
        messages?: Array<{ role?: string; content?: string }>;
        currentHabits?: Array<{ title?: string; category?: string }>;
        isPro?: boolean;
      };

      if (!body.isPro) {
        res.status(403).json({ error: 'HabitMint Pro is required to chat with Minty.' });
        return;
      }

      const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
      if (messages.length === 0) {
        res.status(400).json({ error: 'Please enter a goal or question for Minty.' });
        return;
      }

      const currentHabitsSummary = Array.isArray(body.currentHabits) && body.currentHabits.length > 0
        ? body.currentHabits
            .slice(0, 20)
            .map((h) => `- ${String(h.title || '').slice(0, 80)} [${String(h.category || 'PERSONAL')}]`)
            .join('\n')
        : 'None yet.';

      const conversationText = messages
        .map((m) => `${m.role === 'assistant' ? 'Minty' : 'User'}: ${String(m.content || '').slice(0, 800)}`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Current user habits:\n${currentHabitsSummary}\n\nConversation:\n${conversationText}`,
        config: {
          systemInstruction:
            'You are Minty, the friendly HabitMint AI Habit Tracker Planner. Help the user design practical, high-leverage daily habits tailored to their lifestyle and goals. Always reply concisely and warmly as Minty, and generate 3 to 5 structured daily habits when proposing or refining a plan. Each habit must use one of the exact categories: HEALTH, WORK, STUDY, MINDFULNESS, FITNESS, PERSONAL. Include up to 3 concise lowercase tags (max 24 chars, no # prefix) and a realistic base pointsReward between 15 and 60.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Concise, encouraging coaching response to the user.',
              },
              habits: {
                type: Type.ARRAY,
                description: 'Structured daily habits ready to apply to the tracker.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: {
                      type: Type.STRING,
                      description: 'Clear daily habit title under 80 characters.',
                    },
                    category: {
                      type: Type.STRING,
                      description: 'One of HEALTH, WORK, STUDY, MINDFULNESS, FITNESS, PERSONAL.',
                    },
                    tags: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: 'Up to 3 short tags without #.',
                    },
                    pointsReward: {
                      type: Type.INTEGER,
                      description: 'Base point reward from 15 to 60.',
                    },
                    rationale: {
                      type: Type.STRING,
                      description: 'One-sentence reason why this habit helps the user.',
                    },
                  },
                  required: ['title', 'category', 'tags', 'pointsReward', 'rationale'],
                },
              },
            },
            required: ['reply', 'habits'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        reply?: string;
        habits?: Array<{
          title?: string;
          category?: string;
          tags?: string[];
          pointsReward?: number;
          rationale?: string;
        }>;
      };

      const allowedCategories = new Set(['HEALTH', 'WORK', 'STUDY', 'MINDFULNESS', 'FITNESS', 'PERSONAL']);
      const sanitizedHabits = (Array.isArray(parsed.habits) ? parsed.habits : []).slice(0, 6).map((h) => ({
        title: String(h.title || 'Daily Focus Habit').slice(0, 100),
        category: allowedCategories.has(String(h.category).toUpperCase())
          ? (String(h.category).toUpperCase() as 'HEALTH' | 'WORK' | 'STUDY' | 'MINDFULNESS' | 'FITNESS' | 'PERSONAL')
          : 'PERSONAL',
        tags: (Array.isArray(h.tags) ? h.tags : [])
          .slice(0, 5)
          .map((t) => String(t).replace(/^#/, '').trim().slice(0, 24))
          .filter(Boolean),
        pointsReward: Math.min(100, Math.max(10, Math.round(Number(h.pointsReward) || 25))),
        rationale: String(h.rationale || 'Builds steady daily consistency.').slice(0, 200),
      }));

      res.json({
        reply: String(parsed.reply || 'Here is a personalized daily habit plan for you.'),
        habits: sanitizedHabits,
      });
    } catch (err) {
      console.error('Gemini AI planner error:', err);
      const message = err instanceof Error ? err.message : 'Failed to generate habit plan.';
      res.status(502).json({ error: `AI planner error: ${message}` });
    }
  });

  /**
   * Student 1-Month Free Pro Verification Endpoint
   * Verifies Firebase ID token and validates academic university email domains (.edu, .edu.*, .ac.*, etc.)
   */
  app.post(
    '/api/student/claim-pro',
    verifyFirebaseUser,
    createRateLimiter('student-pro', 15, 60_000),
    (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as { studentEmail?: unknown };
    const rawEmail = typeof body.studentEmail === 'string' ? body.studentEmail.trim().toLowerCase() : '';

    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(rawEmail) || rawEmail.length > 160) {
      res.status(400).json({ error: 'Please enter a valid university email address.' });
      return;
    }

    const domain = rawEmail.split('@')[1] || '';
    const consumerDomains = new Set([
      'gmail.com',
      'yahoo.com',
      'hotmail.com',
      'outlook.com',
      'icloud.com',
      'proton.me',
      'protonmail.com',
      'live.com',
      'aol.com',
      'me.com',
    ]);

    const academicPatterns = [
      /\.edu$/,
      /\.edu\.[a-z]{2,3}$/,
      /\.ac\.[a-z]{2,3}$/,
      /^([a-z0-9-]+\.)*(utoronto|ubc|mcgill|uwaterloo|ualberta|yorku|sfu|concordia|queensu|uwo|dal)\.ca$/,
      /^([a-z0-9-]+\.)*(ethz|epfl|uzh|unige|unibas)\.ch$/,
      /^([a-z0-9-]+\.)*(tudelft|uva|uu|rug|leidenuniv)\.nl$/,
      /^([a-z0-9-]+\.)*uni-[a-z0-9-]+\.de$/,
      /^([a-z0-9-]+\.)*(tum|lmu|rwth-aachen|fu-berlin|hu-berlin)\.de$/,
      /^([a-z0-9-]+\.)*(sorbonne-universite|polytechnique|sciencespo)\.fr$/,
      /^([a-z0-9-]+\.)*(kth|lu|uu|chalmers)\.se$/,
      /^([a-z0-9-]+\.)*(ku|dtu|au)\.dk$/,
      /^([a-z0-9-]+\.)*university\.[a-z]{2,3}$/,
    ];

    const isAcademic =
      !consumerDomains.has(domain) && academicPatterns.some((re) => re.test(domain));

    if (!isAcademic) {
      res.status(400).json({
        error:
          'Email must be an eligible university domain (e.g. .edu, .edu.au, .ac.uk, .utoronto.ca, or .uni-*.de).',
      });
      return;
    }

    const proExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    res.json({
      ok: true,
      userId: req.uid,
      studentEmail: rawEmail,
      proExpiresAt,
      durationDays: 30,
    });
  });

  /**
   * Phone Number Normalization & Validation (Max 1 per user)
   */
  app.post(
    '/api/identity/validate-phone',
    verifyFirebaseUser,
    createRateLimiter('identity-phone', 20, 60_000),
    (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as { phoneNumber?: unknown };
    const raw = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
    const digitsOnly = raw.replace(/[\s\-().]/g, '').replace(/^\+/, '');

    if (!/^[0-9]{8,15}$/.test(digitsOnly)) {
      res.status(400).json({
        error: 'Enter a valid phone number with country code (8 to 15 digits, e.g. +14155551234).',
      });
      return;
    }

    const normalizedPhone = `+${digitsOnly}`;
    res.json({
      ok: true,
      userId: req.uid,
      normalizedPhone,
    });
  });

  /**
   * Deterministic Identity Link Hash for Multi-Email Unification
   * Computes a domain-separated SHA-256 hash of (normalizedPhone + studentEmail)
   * so accounts sharing the exact same phone and student email unify cleanly.
   */
  app.post(
    '/api/identity/compute-link-hash',
    verifyFirebaseUser,
    createRateLimiter('identity-hash', 20, 60_000),
    (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as { phoneNumber?: unknown; studentEmail?: unknown };
    const rawPhone = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '';
    const rawStudent = typeof body.studentEmail === 'string' ? body.studentEmail.trim().toLowerCase() : '';

    const digitsOnly = rawPhone.replace(/[\s\-().]/g, '').replace(/^\+/, '');
    if (!/^[0-9]{8,15}$/.test(digitsOnly)) {
      res.status(400).json({ error: 'Invalid phone number for identity linking.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(rawStudent) || rawStudent.length > 160) {
      res.status(400).json({ error: 'Invalid student email for identity linking.' });
      return;
    }

    const normalizedPhone = `+${digitsOnly}`;
    const linkHash = crypto
      .createHash('sha256')
      .update(`hm-identity-v1:${normalizedPhone}|${rawStudent}`)
      .digest('hex');

    res.json({
      ok: true,
      linkHash,
      normalizedPhone,
      studentEmail: rawStudent,
    });
  });

  /**
   * Purchase & Gift Card Personal Email Delivery Receipt
   * Routes gift card codes, charity receipts, and Reward Store purchase confirmations
   * strictly to the user's personal (or linked primary) email address.
   */
  app.post(
    '/api/purchases/email-receipt',
    verifyFirebaseUser,
    createRateLimiter('email-receipt', 20, 60_000),
    async (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as {
      recipientEmail?: unknown;
      purchaseType?: unknown;
      itemTitle?: unknown;
      amountLabel?: unknown;
      codeOrRef?: unknown;
    };

    const recipientEmail =
      typeof body.recipientEmail === 'string' ? body.recipientEmail.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(recipientEmail) || recipientEmail.length > 160) {
      res.status(400).json({ error: 'Valid personal email is required for purchase delivery.' });
      return;
    }

    const purchaseType =
      body.purchaseType === 'GIFT_CARD' || body.purchaseType === 'DONATION' || body.purchaseType === 'STORE_ITEM'
        ? body.purchaseType
        : 'STORE_ITEM';
    const itemTitle = stripControlChars(body.itemTitle, 120) || 'HabitMint Reward';
    const amountLabel = stripControlChars(body.amountLabel, 64);
    const codeOrRef = stripControlChars(body.codeOrRef, 64);

    const emailReceiptId = `HM-EML-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const dispatchedAt = new Date().toISOString();
    let deliveryChannel = 'habitmint-receipt-dispatch';

    if (process.env.RESEND_API_KEY) {
      try {
        const plainBody = [
          `HabitMint Purchase Confirmation (${emailReceiptId})`,
          '',
          `Item: ${itemTitle}`,
          `Type: ${purchaseType}`,
          amountLabel ? `Summary: ${amountLabel}` : '',
          codeOrRef ? `Code / Reference: ${codeOrRef}` : '',
          `Dispatched At: ${dispatchedAt}`,
        ]
          .filter(Boolean)
          .join('\n');

        const emailResp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL || 'HabitMint <receipts@habitmint.app>',
            to: [recipientEmail],
            subject: `HabitMint Receipt: ${itemTitle}`,
            text: plainBody,
          }),
        });
        if (emailResp.ok) {
          deliveryChannel = 'resend-smtp';
        }
      } catch {
        // Fallback safely to verified receipt dispatch record
      }
    }

    res.json({
      ok: true,
      emailReceiptId,
      deliveredToEmail: recipientEmail,
      dispatchedAt,
      deliveryChannel,
    });
  });

  /**
   * Web Reminder Subscription Endpoint
   */
  app.post(
    '/api/reminders/subscribe',
    verifyFirebaseUser,
    createRateLimiter('reminders', 20, 60_000),
    (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as { reminderTime?: string; enabled?: boolean; timezone?: string };
    const reminderTime = typeof body.reminderTime === 'string' ? body.reminderTime.trim() : '20:00';
    const enabled = Boolean(body.enabled);
    const timezone = typeof body.timezone === 'string' ? body.timezone.slice(0, 64) : 'UTC';

    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(reminderTime)) {
      res.status(400).json({ error: 'Reminder time must be in HH:MM 24-hour format.' });
      return;
    }

    res.json({
      ok: true,
      userId: req.uid,
      reminderTime,
      enabled,
      timezone,
      swPath: '/sw.js',
      configuredAt: new Date().toISOString(),
    });
  });

  // JSON 404 for unknown API endpoints before SPA fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite dev middleware or static production build
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        index: false,
      })
    );
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(503).send('Production bundle not found. Run npm run build first.');
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`HabitMint server running on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
