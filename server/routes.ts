import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Response } from 'express';
import {
  CAMPUS_ZONES,
  ITEM_CATEGORIES,
  UPLOAD_ROOT,
  db,
  resolveZone,
} from './db.ts';
import {
  type AuthedRequest,
  getAdminBootstrapStatus,
  hashPassword,
  optionalAuth,
  rateLimit,
  requireAdmin,
  requireAuth,
  revokeToken,
  signToken,
  verifyPassword,
} from './auth.ts';
import {
  analyzeItemImage,
  chatAssistantReply,
  evaluateVerificationAnswers,
  generateVerificationQuestions,
  naturalLanguageSearchRank,
} from './gemini.ts';
import {
  createNotification,
  detectDuplicateItem,
  generateHandoverCode,
  logAgentEvent,
  runFullAgentSweep,
  runMatchingAgentForItem,
} from './agent.ts';

export const apiRouter = express.Router();

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sanitizeImageUrl(url: string | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('/api/uploads/') ||
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }
  return '';
}

function isValidImageBuffer(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function formatLostItem(row: Record<string, unknown>, viewerId?: number, viewerRole?: string) {
  const canSeePrivate = viewerRole === 'admin' || (viewerId !== undefined && viewerId === row.user_id);
  return {
    id: row.id,
    user_id: row.user_id,
    reporter_name: row.reporter_name ?? 'Community Member',
    item_name: row.item_name,
    category: row.category,
    description: row.description,
    image_url: row.image_url,
    ai_image_analysis: safeJsonParse(row.ai_image_analysis as string, {}),
    lost_location: row.lost_location,
    zone_id: row.zone_id,
    lat: row.lat,
    lng: row.lng,
    lost_date: row.lost_date,
    private_identifiers: canSeePrivate ? row.private_identifiers : undefined,
    contact_info: canSeePrivate ? row.contact_info : undefined,
    has_private_clues: Boolean(row.private_identifiers && String(row.private_identifiers).trim().length > 0),
    status: row.status,
    workflow_stage: row.workflow_stage,
    duplicate_of_id: row.duplicate_of_id,
    is_flagged: Boolean(row.is_flagged),
    flag_reason: row.flag_reason,
    created_at: row.created_at,
  };
}

function formatFoundItem(row: Record<string, unknown>, viewerId?: number, viewerRole?: string) {
  const canSeePrivate = viewerRole === 'admin' || (viewerId !== undefined && viewerId === row.user_id);
  return {
    id: row.id,
    user_id: row.user_id,
    reporter_name: row.reporter_name ?? 'Community Finder',
    item_name: row.item_name,
    category: row.category,
    description: row.description,
    image_url: row.image_url,
    ai_image_analysis: safeJsonParse(row.ai_image_analysis as string, {}),
    found_location: row.found_location,
    zone_id: row.zone_id,
    lat: row.lat,
    lng: row.lng,
    found_date: row.found_date,
    additional_observations: row.additional_observations,
    private_identifiers: canSeePrivate ? row.private_identifiers : undefined,
    has_private_clues: Boolean(row.private_identifiers && String(row.private_identifiers).trim().length > 0),
    status: row.status,
    workflow_stage: row.workflow_stage,
    duplicate_of_id: row.duplicate_of_id,
    is_flagged: Boolean(row.is_flagged),
    flag_reason: row.flag_reason,
    created_at: row.created_at,
  };
}

// ============================================================
// PUBLIC STATS & META
// ============================================================
apiRouter.get('/stats', (_req, res: Response) => {
  try {
    const lostCount = (db.prepare('SELECT COUNT(*) as c FROM lost_items').get() as { c: number }).c;
    const foundCount = (db.prepare('SELECT COUNT(*) as c FROM found_items').get() as { c: number }).c;
    const matchCount = (db.prepare('SELECT COUNT(*) as c FROM matches').get() as { c: number }).c;
    const recoveredCount = (
      db
        .prepare("SELECT COUNT(*) as c FROM recoveries WHERE recovery_status IN ('returned', 'closed')")
        .get() as { c: number }
    ).c;

    res.json({
      totalLost: lostCount,
      totalFound: foundCount,
      totalMatches: matchCount,
      totalRecovered: recoveredCount,
      categories: ITEM_CATEGORIES,
      zones: CAMPUS_ZONES,
    });
  } catch (err) {
    console.error('Stats error:', err);
    res.status(500).json({ error: 'Unable to load platform statistics.' });
  }
});

apiRouter.post('/contact', rateLimit(15, 60_000), (req, res: Response) => {
  const { name, email, subject, message } = req.body as Record<string, string>;
  if (!name?.trim() || !email?.includes('@') || !subject?.trim() || !message?.trim()) {
    res.status(400).json({ error: 'Please provide your name, valid email, subject, and message.' });
    return;
  }
  db.prepare('INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)').run(
    name.trim().slice(0, 120),
    email.trim().slice(0, 160),
    subject.trim().slice(0, 180),
    message.trim().slice(0, 2000)
  );
  res.status(201).json({ message: 'Your inquiry has been received by the FindMate Support Desk.' });
});

// ============================================================
// AUTHENTICATION
// ============================================================
apiRouter.post('/auth/register', rateLimit(20, 60_000), (req, res: Response) => {
  const { full_name, email, password, phone, preferred_language } = req.body as Record<string, string>;
  if (!full_name || full_name.trim().length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!password || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const lang = preferred_language === 'te' ? 'te' : 'en';
  const passwordHash = hashPassword(password);
  const result = db
    .prepare(
      `INSERT INTO users (full_name, email, password_hash, role, phone, preferred_language)
       VALUES (?, ?, ?, 'user', ?, ?)`
    )
    .run(full_name.trim().slice(0, 120), normalizedEmail, passwordHash, (phone || '').trim().slice(0, 32), lang);

  const userId = Number(result.lastInsertRowid);
  const user = db
    .prepare(
      'SELECT id, full_name, email, role, phone, preferred_language, false_claim_strikes, is_suspended, created_at FROM users WHERE id = ?'
    )
    .get(userId) as Record<string, unknown>;
  const token = signToken(userId, 'user');

  createNotification(
    userId,
    'Welcome to FindMate AI',
    'Your account is active. You can now submit lost or found reports and track AI-assisted recovery.'
  );

  res.status(201).json({ token, user });
});

apiRouter.post('/auth/login', rateLimit(25, 60_000), (req, res: Response) => {
  const { email, password } = req.body as Record<string, string>;
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const row = db
    .prepare(
      'SELECT id, full_name, email, password_hash, role, phone, preferred_language, false_claim_strikes, is_suspended, created_at FROM users WHERE email = ?'
    )
    .get(normalizedEmail) as (Record<string, unknown> & { password_hash: string; role: 'user' | 'admin'; id: number; is_suspended: number }) | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (row.is_suspended) {
    res.status(403).json({ error: 'Account suspended due to repeated false claim strikes.' });
    return;
  }

  const token = signToken(row.id, row.role);
  const { password_hash: _ph, ...safeUser } = row;
  res.json({ token, user: safeUser });
});

// Standard non-admin demo user sign-in for quick platform exploration
apiRouter.post('/auth/demo-user', rateLimit(20, 60_000), (req, res: Response) => {
  const persona = req.body?.persona === 'finder' ? 'maya.lin@campus.edu' : 'alex.rivera@campus.edu';
  const row = db
    .prepare(
      'SELECT id, full_name, email, role, phone, preferred_language, false_claim_strikes, is_suspended, created_at FROM users WHERE email = ? AND role = ?'
    )
    .get(persona, 'user') as (Record<string, unknown> & { id: number }) | undefined;

  if (!row) {
    res.status(404).json({ error: 'Demo user account unavailable.' });
    return;
  }
  const token = signToken(row.id, 'user');
  res.json({ token, user: row });
});

apiRouter.get('/auth/admin-status', (_req, res: Response) => {
  res.json(getAdminBootstrapStatus());
});

apiRouter.post('/auth/claim-admin', rateLimit(10, 60_000), (req, res: Response) => {
  const status = getAdminBootstrapStatus();
  if (status.envConfigured) {
    res.status(403).json({ error: 'Admin passcode is configured via server environment; please sign in using the Admin Passcode.' });
    return;
  }
  if (status.adminClaimed) {
    res.status(409).json({ error: 'Administrator account has already been claimed. Please sign in with your admin email and password.' });
    return;
  }

  const { full_name, email, password } = req.body as Record<string, string>;
  if (!full_name?.trim() || !email?.includes('@') || !password || password.length < 8) {
    res.status(400).json({ error: 'Provide full name, valid email, and an admin password of at least 8 characters.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail) as { id: number } | undefined;
  const passwordHash = hashPassword(password);

  let adminId: number;
  if (existing) {
    db.prepare(`UPDATE users SET full_name = ?, password_hash = ?, role = 'admin' WHERE id = ?`).run(
      full_name.trim().slice(0, 120),
      passwordHash,
      existing.id
    );
    adminId = existing.id;
  } else {
    const ins = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, preferred_language)
         VALUES (?, ?, ?, 'admin', 'en')`
      )
      .run(full_name.trim().slice(0, 120), normalizedEmail, passwordHash);
    adminId = Number(ins.lastInsertRowid);
  }

  const user = db
    .prepare(
      'SELECT id, full_name, email, role, phone, preferred_language, false_claim_strikes, is_suspended, created_at FROM users WHERE id = ?'
    )
    .get(adminId);
  const token = signToken(adminId, 'admin');
  res.status(201).json({ token, user });
});

apiRouter.post('/auth/admin-passcode', rateLimit(10, 60_000), (req, res: Response) => {
  const expected = (process.env.ADMIN_PASSCODE || '').trim();
  if (!expected) {
    res.status(400).json({ error: 'ADMIN_PASSCODE is not configured on the server.' });
    return;
  }
  const { passcode, email, full_name } = req.body as Record<string, string>;
  if (!passcode) {
    res.status(400).json({ error: 'Passcode is required.' });
    return;
  }
  const a = Buffer.from(passcode);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(401).json({ error: 'Invalid administrator passcode.' });
    return;
  }

  const adminEmail = (email && email.includes('@') ? email : 'admin@findmate.ai').trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail) as { id: number } | undefined;
  let adminId: number;
  if (existing) {
    db.prepare(`UPDATE users SET role = 'admin' WHERE id = ?`).run(existing.id);
    adminId = existing.id;
  } else {
    const ins = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, preferred_language)
         VALUES (?, ?, ?, 'admin', 'en')`
      )
      .run((full_name || 'Platform Administrator').trim(), adminEmail, hashPassword(expected));
    adminId = Number(ins.lastInsertRowid);
  }

  const user = db
    .prepare(
      'SELECT id, full_name, email, role, phone, preferred_language, false_claim_strikes, is_suspended, created_at FROM users WHERE id = ?'
    )
    .get(adminId);
  const token = signToken(adminId, 'admin');
  res.json({ token, user });
});

apiRouter.post('/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  if (req.authToken) revokeToken(req.authToken);
  res.json({ message: 'Signed out cleanly.' });
});

apiRouter.post('/auth/forgot-password', rateLimit(10, 60_000), (req, res: Response) => {
  const { email } = req.body as { email?: string };
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  res.json({
    message:
      'If an account matches that email, recovery instructions have been queued via the FindMate notification service.',
  });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: req.user });
});

apiRouter.put('/auth/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const { full_name, phone, preferred_language } = req.body as Record<string, string>;
  if (!full_name || full_name.trim().length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  const lang = preferred_language === 'te' ? 'te' : 'en';
  db.prepare('UPDATE users SET full_name = ?, phone = ?, preferred_language = ? WHERE id = ?').run(
    full_name.trim().slice(0, 120),
    (phone || '').trim().slice(0, 32),
    lang,
    req.user!.id
  );
  const updated = db
    .prepare(
      'SELECT id, full_name, email, role, phone, preferred_language, false_claim_strikes, is_suspended, created_at FROM users WHERE id = ?'
    )
    .get(req.user!.id);
  res.json({ user: updated });
});

// ============================================================
// SECURE IMAGE UPLOAD & GEMINI AI UTILITIES
// ============================================================
apiRouter.post('/upload', requireAuth, rateLimit(20, 60_000), async (req: AuthedRequest, res: Response) => {
  try {
    const { imageBase64, mimeType, filename, contextText } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      filename?: string;
      contextText?: string;
    };

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!imageBase64 || !mimeType || !allowedMimes.includes(mimeType)) {
      res.status(400).json({ error: 'Only JPEG, PNG, or WebP images up to 5 MB are supported.' });
      return;
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-z+]+;base64,/i, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Image size exceeds the 5 MB safety limit.' });
      return;
    }
    if (!isValidImageBuffer(buffer, mimeType)) {
      res.status(400).json({ error: 'Uploaded file signature does not match an allowed image format.' });
      return;
    }

    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const safeFile = `item_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const destPath = path.resolve(UPLOAD_ROOT, safeFile);
    if (!destPath.startsWith(UPLOAD_ROOT + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }

    fs.writeFileSync(destPath, buffer);
    const analysis = await analyzeItemImage(cleanBase64, mimeType, filename || safeFile, contextText || '');
    res.status(201).json({
      imageUrl: `/api/uploads/${safeFile}`,
      analysis,
    });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Failed to process uploaded image.' });
  }
});

apiRouter.get('/uploads/:filename', (req, res: Response) => {
  const filename = req.params.filename;
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const resolved = path.resolve(UPLOAD_ROOT, filename);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

apiRouter.post('/ai/analyze-image', requireAuth, rateLimit(20, 60_000), async (req, res: Response) => {
  const { imageBase64, mimeType, filename, contextText } = req.body as {
    imageBase64?: string;
    mimeType?: string;
    filename?: string;
    contextText?: string;
  };
  const clean = (imageBase64 || '').replace(/^data:image\/[a-z+]+;base64,/i, '');
  const analysis = await analyzeItemImage(clean, mimeType || 'image/jpeg', filename || '', contextText || '');
  res.json({ analysis });
});

apiRouter.post('/ai/chat', rateLimit(30, 60_000), async (req, res: Response) => {
  const { message, history, language } = req.body as {
    message?: string;
    history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    language?: 'en' | 'te';
  };
  if (!message || !message.trim()) {
    res.status(400).json({ error: 'Please enter a message.' });
    return;
  }
  const result = await chatAssistantReply(message.trim().slice(0, 1000), history || [], language === 'te' ? 'te' : 'en');
  res.json(result);
});

apiRouter.post('/ai/search', rateLimit(30, 60_000), async (req, res: Response) => {
  const { query, type } = req.body as { query?: string; type?: 'lost' | 'found' };
  if (!query || !query.trim()) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }
  const table = type === 'found' ? 'found_items' : 'lost_items';
  const locCol = type === 'found' ? 'found_location' : 'lost_location';
  const rows = db
    .prepare(`SELECT id, item_name, category, description, ${locCol} as location FROM ${table} ORDER BY id DESC LIMIT 60`)
    .all() as Array<{ id: number; item_name: string; category: string; description: string; location: string }>;
  const ranked = await naturalLanguageSearchRank(query.trim(), rows);
  res.json(ranked);
});

// ============================================================
// LOST ITEMS CRUD
// ============================================================
apiRouter.post('/lost', requireAuth, rateLimit(20, 60_000), async (req: AuthedRequest, res: Response) => {
  try {
    const {
      item_name,
      category,
      description,
      image_url,
      ai_image_analysis,
      lost_location,
      zone_id,
      lost_date,
      private_identifiers,
      contact_info,
    } = req.body as Record<string, unknown>;

    if (!item_name || !category || !description || !lost_location || !lost_date || !private_identifiers || !contact_info) {
      res.status(400).json({ error: 'All required lost item fields including private identifying clues and contact info must be provided.' });
      return;
    }

    const zone = resolveZone(String(lost_location), typeof zone_id === 'string' ? zone_id : undefined);
    const duplicateId = detectDuplicateItem('lost_items', req.user!.id, String(item_name), String(category), zone.id);

    const ins = db
      .prepare(
        `INSERT INTO lost_items (
          user_id, item_name, category, description, image_url, ai_image_analysis,
          lost_location, zone_id, lat, lng, lost_date, private_identifiers, contact_info,
          status, workflow_stage, duplicate_of_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 'Report Submitted', ?)`
      )
      .run(
        req.user!.id,
        String(item_name).trim().slice(0, 140),
        String(category).trim(),
        String(description).trim().slice(0, 2000),
        sanitizeImageUrl(typeof image_url === 'string' ? image_url : ''),
        JSON.stringify(ai_image_analysis || {}),
        String(lost_location).trim().slice(0, 180),
        zone.id,
        zone.lat,
        zone.lng,
        String(lost_date).trim(),
        String(private_identifiers).trim().slice(0, 1500),
        String(contact_info).trim().slice(0, 180),
        duplicateId
      );

    const newId = Number(ins.lastInsertRowid);
    logAgentEvent('Report Submitted', `Lost report #${newId} ("${String(item_name).trim()}") submitted.`, {
      itemType: 'lost',
      itemId: newId,
    });

    const matchIds = await runMatchingAgentForItem('lost', newId);
    const createdRow = db
      .prepare(
        `SELECT l.*, u.full_name as reporter_name FROM lost_items l JOIN users u ON l.user_id = u.id WHERE l.id = ?`
      )
      .get(newId) as Record<string, unknown>;

    res.status(201).json({
      item: formatLostItem(createdRow, req.user!.id, req.user!.role),
      duplicateWarning: duplicateId ? `Possible duplicate of your earlier report #${duplicateId}.` : null,
      matchedIds: matchIds,
    });
  } catch (err) {
    console.error('Create lost error:', err);
    res.status(500).json({ error: 'Unable to submit lost item report.' });
  }
});

apiRouter.get('/lost', optionalAuth, (req: AuthedRequest, res: Response) => {
  const { category, zone_id, mine } = req.query as Record<string, string>;
  let sql = `SELECT l.*, u.full_name as reporter_name FROM lost_items l JOIN users u ON l.user_id = u.id WHERE 1=1`;
  const params: (string | number)[] = [];

  if (category && category !== 'All') {
    sql += ` AND l.category = ?`;
    params.push(category);
  }
  if (zone_id && zone_id !== 'all') {
    sql += ` AND l.zone_id = ?`;
    params.push(zone_id);
  }
  if (mine === 'true' && req.user) {
    sql += ` AND l.user_id = ?`;
    params.push(req.user.id);
  }

  sql += ` ORDER BY l.id DESC LIMIT 100`;
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({
    items: rows.map((r) => formatLostItem(r, req.user?.id, req.user?.role)),
  });
});

apiRouter.get('/lost/:id', optionalAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const row = db
    .prepare(`SELECT l.*, u.full_name as reporter_name FROM lost_items l JOIN users u ON l.user_id = u.id WHERE l.id = ?`)
    .get(id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Lost item report not found.' });
    return;
  }
  res.json({ item: formatLostItem(row, req.user?.id, req.user?.role) });
});

apiRouter.put('/lost/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM lost_items WHERE id = ?').get(id) as { user_id: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Lost item report not found.' });
    return;
  }
  if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to edit this report.' });
    return;
  }

  const { item_name, description, lost_location, status } = req.body as Record<string, string>;
  db.prepare(
    `UPDATE lost_items SET
       item_name = COALESCE(?, item_name),
       description = COALESCE(?, description),
       lost_location = COALESCE(?, lost_location),
       status = COALESCE(?, status)
     WHERE id = ?`
  ).run(item_name ?? null, description ?? null, lost_location ?? null, status ?? null, id);

  const updated = db
    .prepare(`SELECT l.*, u.full_name as reporter_name FROM lost_items l JOIN users u ON l.user_id = u.id WHERE l.id = ?`)
    .get(id) as Record<string, unknown>;
  res.json({ item: formatLostItem(updated, req.user!.id, req.user!.role) });
});

apiRouter.delete('/lost/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT user_id FROM lost_items WHERE id = ?').get(id) as { user_id: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Lost item report not found.' });
    return;
  }
  if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to delete this report.' });
    return;
  }
  db.prepare('DELETE FROM lost_items WHERE id = ?').run(id);
  res.json({ message: 'Lost item report removed.' });
});

// ============================================================
// FOUND ITEMS CRUD
// ============================================================
apiRouter.post('/found', requireAuth, rateLimit(20, 60_000), async (req: AuthedRequest, res: Response) => {
  try {
    const {
      item_name,
      category,
      description,
      image_url,
      ai_image_analysis,
      found_location,
      zone_id,
      found_date,
      private_identifiers,
      additional_observations,
    } = req.body as Record<string, unknown>;

    if (!item_name || !category || !description || !found_location || !found_date || !private_identifiers) {
      res.status(400).json({ error: 'All required found item fields including private verification clues must be provided.' });
      return;
    }

    const zone = resolveZone(String(found_location), typeof zone_id === 'string' ? zone_id : undefined);
    const duplicateId = detectDuplicateItem('found_items', req.user!.id, String(item_name), String(category), zone.id);

    const ins = db
      .prepare(
        `INSERT INTO found_items (
          user_id, item_name, category, description, image_url, ai_image_analysis,
          found_location, zone_id, lat, lng, found_date, private_identifiers, additional_observations,
          status, workflow_stage, duplicate_of_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 'Report Submitted', ?)`
      )
      .run(
        req.user!.id,
        String(item_name).trim().slice(0, 140),
        String(category).trim(),
        String(description).trim().slice(0, 2000),
        sanitizeImageUrl(typeof image_url === 'string' ? image_url : ''),
        JSON.stringify(ai_image_analysis || {}),
        String(found_location).trim().slice(0, 180),
        zone.id,
        zone.lat,
        zone.lng,
        String(found_date).trim(),
        String(private_identifiers).trim().slice(0, 1500),
        String(additional_observations || '').trim().slice(0, 1000),
        duplicateId
      );

    const newId = Number(ins.lastInsertRowid);
    logAgentEvent('Report Submitted', `Found report #${newId} ("${String(item_name).trim()}") logged safely.`, {
      itemType: 'found',
      itemId: newId,
    });

    const matchIds = await runMatchingAgentForItem('found', newId);
    const createdRow = db
      .prepare(`SELECT f.*, u.full_name as reporter_name FROM found_items f JOIN users u ON f.user_id = u.id WHERE f.id = ?`)
      .get(newId) as Record<string, unknown>;

    res.status(201).json({
      item: formatFoundItem(createdRow, req.user!.id, req.user!.role),
      duplicateWarning: duplicateId ? `Possible duplicate of your earlier report #${duplicateId}.` : null,
      matchedIds: matchIds,
    });
  } catch (err) {
    console.error('Create found error:', err);
    res.status(500).json({ error: 'Unable to submit found item report.' });
  }
});

apiRouter.get('/found', optionalAuth, (req: AuthedRequest, res: Response) => {
  const { category, zone_id, mine } = req.query as Record<string, string>;
  let sql = `SELECT f.*, u.full_name as reporter_name FROM found_items f JOIN users u ON f.user_id = u.id WHERE 1=1`;
  const params: (string | number)[] = [];

  if (category && category !== 'All') {
    sql += ` AND f.category = ?`;
    params.push(category);
  }
  if (zone_id && zone_id !== 'all') {
    sql += ` AND f.zone_id = ?`;
    params.push(zone_id);
  }
  if (mine === 'true' && req.user) {
    sql += ` AND f.user_id = ?`;
    params.push(req.user.id);
  }

  sql += ` ORDER BY f.id DESC LIMIT 100`;
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({
    items: rows.map((r) => formatFoundItem(r, req.user?.id, req.user?.role)),
  });
});

apiRouter.get('/found/:id', optionalAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const row = db
    .prepare(`SELECT f.*, u.full_name as reporter_name FROM found_items f JOIN users u ON f.user_id = u.id WHERE f.id = ?`)
    .get(id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Found item report not found.' });
    return;
  }
  res.json({ item: formatFoundItem(row, req.user?.id, req.user?.role) });
});

apiRouter.put('/found/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT user_id FROM found_items WHERE id = ?').get(id) as { user_id: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Found item report not found.' });
    return;
  }
  if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to edit this report.' });
    return;
  }
  const { item_name, description, found_location, status } = req.body as Record<string, string>;
  db.prepare(
    `UPDATE found_items SET
       item_name = COALESCE(?, item_name),
       description = COALESCE(?, description),
       found_location = COALESCE(?, found_location),
       status = COALESCE(?, status)
     WHERE id = ?`
  ).run(item_name ?? null, description ?? null, found_location ?? null, status ?? null, id);

  const updated = db
    .prepare(`SELECT f.*, u.full_name as reporter_name FROM found_items f JOIN users u ON f.user_id = u.id WHERE f.id = ?`)
    .get(id) as Record<string, unknown>;
  res.json({ item: formatFoundItem(updated, req.user!.id, req.user!.role) });
});

apiRouter.delete('/found/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT user_id FROM found_items WHERE id = ?').get(id) as { user_id: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Found item report not found.' });
    return;
  }
  if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to delete this report.' });
    return;
  }
  db.prepare('DELETE FROM found_items WHERE id = ?').run(id);
  res.json({ message: 'Found item report removed.' });
});

// ============================================================
// AI MATCHING ENGINE ROUTES
// ============================================================
apiRouter.post('/matching/analyze', requireAuth, rateLimit(15, 60_000), async (req: AuthedRequest, res: Response) => {
  const { itemType, itemId } = req.body as { itemType?: 'lost' | 'found'; itemId?: number };
  if (itemType && itemId) {
    const matchIds = await runMatchingAgentForItem(itemType, Number(itemId));
    res.json({ message: 'Agentic matching pass completed.', matchIds });
    return;
  }
  const summary = await runFullAgentSweep();
  res.json({ message: 'Full catalog AI matching sweep completed.', ...summary });
});

apiRouter.get('/matching/results', optionalAuth, (req: AuthedRequest, res: Response) => {
  const mineOnly = req.query.mine === 'true' && Boolean(req.user);
  let sql = `
    SELECT
      m.*,
      l.user_id as lost_user_id, l.item_name as lost_name, l.category as lost_category,
      l.description as lost_description, l.image_url as lost_image, l.lost_location, l.lost_date, l.zone_id as lost_zone,
      f.user_id as found_user_id, f.item_name as found_name, f.category as found_category,
      f.description as found_description, f.image_url as found_image, f.found_location, f.found_date, f.zone_id as found_zone,
      lu.full_name as lost_owner_name,
      fu.full_name as found_reporter_name,
      r.id as recovery_id, r.recovery_status, r.pickup_hub
    FROM matches m
    JOIN lost_items l ON m.lost_item_id = l.id
    JOIN found_items f ON m.found_item_id = f.id
    JOIN users lu ON l.user_id = lu.id
    JOIN users fu ON f.user_id = fu.id
    LEFT JOIN recoveries r ON r.match_id = m.id
  `;
  const params: number[] = [];
  if (mineOnly && req.user) {
    sql += ` WHERE l.user_id = ? OR f.user_id = ?`;
    params.push(req.user.id, req.user.id);
  }
  sql += ` ORDER BY m.confidence_score DESC, m.id DESC LIMIT 80`;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({
    matches: rows.map((r) => ({
      id: r.id,
      lost_item_id: r.lost_item_id,
      found_item_id: r.found_item_id,
      confidence_score: r.confidence_score,
      matching_reasons: safeJsonParse(r.matching_reasons as string, []),
      score_breakdown: safeJsonParse(r.score_breakdown as string, {}),
      priority_rank: r.priority_rank,
      verification_status: r.verification_status,
      workflow_stage: r.workflow_stage,
      ai_agent_summary: r.ai_agent_summary,
      created_at: r.created_at,
      lost_item: {
        id: r.lost_item_id,
        user_id: r.lost_user_id,
        owner_name: r.lost_owner_name,
        item_name: r.lost_name,
        category: r.lost_category,
        description: r.lost_description,
        image_url: r.lost_image,
        location: r.lost_location,
        zone_id: r.lost_zone,
        date: r.lost_date,
      },
      found_item: {
        id: r.found_item_id,
        user_id: r.found_user_id,
        reporter_name: r.found_reporter_name,
        item_name: r.found_name,
        category: r.found_category,
        description: r.found_description,
        image_url: r.found_image,
        location: r.found_location,
        zone_id: r.found_zone,
        date: r.found_date,
      },
      recovery: r.recovery_id
        ? { id: r.recovery_id, status: r.recovery_status, pickup_hub: r.pickup_hub }
        : null,
    })),
  });
});

apiRouter.get('/matching/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const row = db
    .prepare(
      `SELECT
        m.*,
        l.user_id as lost_user_id, l.item_name as lost_name, l.category as lost_category,
        l.description as lost_description, l.image_url as lost_image, l.lost_location, l.lost_date, l.zone_id as lost_zone,
        f.user_id as found_user_id, f.item_name as found_name, f.category as found_category,
        f.description as found_description, f.image_url as found_image, f.found_location, f.found_date, f.zone_id as found_zone,
        lu.full_name as lost_owner_name,
        fu.full_name as found_reporter_name
      FROM matches m
      JOIN lost_items l ON m.lost_item_id = l.id
      JOIN found_items f ON m.found_item_id = f.id
      JOIN users lu ON l.user_id = lu.id
      JOIN users fu ON f.user_id = fu.id
      WHERE m.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Match record not found.' });
    return;
  }

  const timeline = db
    .prepare(
      `SELECT * FROM agent_events
       WHERE match_id = ? OR (item_type = 'lost' AND item_id = ?) OR (item_type = 'found' AND item_id = ?)
       ORDER BY id ASC`
    )
    .all(id, row.lost_item_id as number, row.found_item_id as number);

  res.json({
    match: {
      id: row.id,
      lost_item_id: row.lost_item_id,
      found_item_id: row.found_item_id,
      confidence_score: row.confidence_score,
      matching_reasons: safeJsonParse(row.matching_reasons as string, []),
      score_breakdown: safeJsonParse(row.score_breakdown as string, {}),
      priority_rank: row.priority_rank,
      verification_status: row.verification_status,
      workflow_stage: row.workflow_stage,
      ai_agent_summary: row.ai_agent_summary,
      lost_item: {
        id: row.lost_item_id,
        user_id: row.lost_user_id,
        owner_name: row.lost_owner_name,
        item_name: row.lost_name,
        category: row.lost_category,
        description: row.lost_description,
        image_url: row.lost_image,
        location: row.lost_location,
        date: row.lost_date,
      },
      found_item: {
        id: row.found_item_id,
        user_id: row.found_user_id,
        reporter_name: row.found_reporter_name,
        item_name: row.found_name,
        category: row.found_category,
        description: row.found_description,
        image_url: row.found_image,
        location: row.found_location,
        date: row.found_date,
      },
    },
    timeline,
  });
});

// ============================================================
// OWNERSHIP VERIFICATION (STRICT PRIVATE ISOLATION)
// ============================================================
apiRouter.post('/verification/questions', requireAuth, async (req: AuthedRequest, res: Response) => {
  const { match_id } = req.body as { match_id?: number };
  const matchId = Number(match_id);
  if (!matchId) {
    res.status(400).json({ error: 'match_id is required.' });
    return;
  }

  const matchRow = db
    .prepare(
      `SELECT m.id, l.user_id as lost_user_id, f.user_id as found_user_id,
              l.id as l_id, l.item_name as l_name, l.category as l_cat, l.description as l_desc,
              l.ai_image_analysis as l_ai, l.lost_location as l_loc, l.zone_id as l_zone, l.lat as l_lat, l.lng as l_lng,
              l.lost_date as l_date, l.private_identifiers as l_priv,
              f.id as f_id, f.item_name as f_name, f.category as f_cat, f.description as f_desc,
              f.ai_image_analysis as f_ai, f.found_location as f_loc, f.zone_id as f_zone, f.lat as f_lat, f.lng as f_lng,
              f.found_date as f_date, f.private_identifiers as f_priv
       FROM matches m
       JOIN lost_items l ON m.lost_item_id = l.id
       JOIN found_items f ON m.found_item_id = f.id
       WHERE m.id = ?`
    )
    .get(matchId) as Record<string, unknown> | undefined;

  if (!matchRow) {
    res.status(404).json({ error: 'Match not found.' });
    return;
  }

  // Only the lost-item owner (or another claimant who isn't the finder) or admin can request questions
  if (req.user!.id === matchRow.found_user_id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Finders cannot submit ownership claims on items they reported found.' });
    return;
  }

  let existing = db
    .prepare('SELECT * FROM verifications WHERE match_id = ? AND claimant_id = ?')
    .get(matchId, req.user!.id) as Record<string, unknown> | undefined;

  if (!existing) {
    // Check if an initial verification was generated for the lost owner
    const ownerVerif = db
      .prepare('SELECT questions FROM verifications WHERE match_id = ? LIMIT 1')
      .get(matchId) as { questions: string } | undefined;

    let questions: string[];
    if (ownerVerif) {
      questions = safeJsonParse(ownerVerif.questions, []);
    } else {
      const gen = await generateVerificationQuestions(
        {
          id: Number(matchRow.l_id),
          item_name: String(matchRow.l_name),
          category: String(matchRow.l_cat),
          description: String(matchRow.l_desc),
          ai_image_analysis: String(matchRow.l_ai),
          location: String(matchRow.l_loc),
          zone_id: String(matchRow.l_zone),
          lat: Number(matchRow.l_lat),
          lng: Number(matchRow.l_lng),
          date: String(matchRow.l_date),
          private_identifiers: String(matchRow.l_priv),
        },
        {
          id: Number(matchRow.f_id),
          item_name: String(matchRow.f_name),
          category: String(matchRow.f_cat),
          description: String(matchRow.f_desc),
          ai_image_analysis: String(matchRow.f_ai),
          location: String(matchRow.f_loc),
          zone_id: String(matchRow.f_zone),
          lat: Number(matchRow.f_lat),
          lng: Number(matchRow.f_lng),
          date: String(matchRow.f_date),
          private_identifiers: String(matchRow.f_priv),
        }
      );
      questions = gen.questions;
    }

    const ins = db
      .prepare(
        `INSERT INTO verifications (match_id, claimant_id, questions, verification_result, review_status)
         VALUES (?, ?, ?, 'pending', 'pending')`
      )
      .run(matchId, req.user!.id, JSON.stringify(questions));
    existing = db.prepare('SELECT * FROM verifications WHERE id = ?').get(Number(ins.lastInsertRowid)) as Record<string, unknown>;
  }

  // Never leak private_identifiers or other claimants' answers!
  res.json({
    verification: {
      id: existing.id,
      match_id: existing.match_id,
      claimant_id: existing.claimant_id,
      questions: safeJsonParse(existing.questions as string, []),
      answers: safeJsonParse(existing.answers as string, []),
      verification_result: existing.verification_result,
      review_status: existing.review_status,
      ai_evaluation_score: req.user!.role === 'admin' ? existing.ai_evaluation_score : undefined,
      ai_evaluation_notes: req.user!.role === 'admin' ? existing.ai_evaluation_notes : undefined,
    },
  });
});

apiRouter.post('/verification/submit', requireAuth, rateLimit(15, 60_000), async (req: AuthedRequest, res: Response) => {
  const { match_id, answers } = req.body as { match_id?: number; answers?: string[] };
  const matchId = Number(match_id);
  if (!matchId || !Array.isArray(answers) || answers.length === 0) {
    res.status(400).json({ error: 'Please answer all verification questions before submitting.' });
    return;
  }

  const matchRow = db
    .prepare(
      `SELECT m.id, m.lost_item_id, m.found_item_id,
              l.private_identifiers as lost_priv, f.private_identifiers as found_priv,
              f.user_id as found_user_id, l.user_id as lost_user_id, l.item_name
       FROM matches m
       JOIN lost_items l ON m.lost_item_id = l.id
       JOIN found_items f ON m.found_item_id = f.id
       WHERE m.id = ?`
    )
    .get(matchId) as Record<string, unknown> | undefined;

  if (!matchRow) {
    res.status(404).json({ error: 'Match not found.' });
    return;
  }
  if (req.user!.id === matchRow.found_user_id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Finders cannot verify ownership for an item they found.' });
    return;
  }

  const verif = db
    .prepare('SELECT * FROM verifications WHERE match_id = ? AND claimant_id = ?')
    .get(matchId, req.user!.id) as Record<string, unknown> | undefined;

  if (!verif) {
    res.status(404).json({ error: 'Verification session not initialized. Please request questions first.' });
    return;
  }

  const questions = safeJsonParse<string[]>(verif.questions as string, []);
  const cleanAnswers = answers.map((a) => String(a || '').trim().slice(0, 500));

  const evaluation = await evaluateVerificationAnswers(
    questions,
    cleanAnswers,
    String(matchRow.found_priv || ''),
    String(matchRow.lost_priv || '')
  );

  // CRITICAL SECURITY RULE: Never auto-approve ownership based on AI score alone!
  // Always route to 'awaiting_admin' / 'Awaiting Review' for human administrator confirmation.
  db.prepare(
    `UPDATE verifications
     SET answers = ?, ai_evaluation_score = ?, ai_evaluation_notes = ?,
         verification_result = ?, review_status = 'awaiting_admin', updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    JSON.stringify(cleanAnswers),
    evaluation.score,
    evaluation.notes,
    evaluation.recommendedResult,
    verif.id as number
  );

  db.prepare(
    `UPDATE matches SET verification_status = 'awaiting_review', workflow_stage = 'Awaiting Review', updated_at = datetime('now') WHERE id = ?`
  ).run(matchId);
  db.prepare(`UPDATE lost_items SET workflow_stage = 'Awaiting Review' WHERE id = ?`).run(matchRow.lost_item_id as number);
  db.prepare(`UPDATE found_items SET workflow_stage = 'Awaiting Review' WHERE id = ?`).run(matchRow.found_item_id as number);

  logAgentEvent(
    'Awaiting Review',
    `Ownership verification submitted by ${req.user!.full_name}. AI evaluated private responses (${evaluation.score}%) and queued for human admin confirmation.`,
    { matchId }
  );

  createNotification(
    req.user!.id,
    'Verification Submitted for Admin Review',
    `Your private answers for "${String(matchRow.item_name)}" have been securely recorded and sent to an administrator for final confirmation.`,
    matchId
  );

  res.json({
    message: 'Your private verification answers have been submitted and queued for administrator review.',
    review_status: 'awaiting_admin',
    workflow_stage: 'Awaiting Review',
  });
});

apiRouter.get('/verification/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  // Allow lookup by verification id or match_id for the claimant/admin
  const row = db
    .prepare('SELECT * FROM verifications WHERE (id = ? OR match_id = ?) ORDER BY id DESC LIMIT 1')
    .get(id, id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Verification record not found.' });
    return;
  }
  if (req.user!.role !== 'admin' && row.claimant_id !== req.user!.id) {
    res.status(403).json({ error: 'Private verification records are restricted to the claimant and administrators.' });
    return;
  }
  res.json({
    verification: {
      id: row.id,
      match_id: row.match_id,
      claimant_id: row.claimant_id,
      questions: safeJsonParse(row.questions as string, []),
      answers: safeJsonParse(row.answers as string, []),
      verification_result: row.verification_result,
      review_status: row.review_status,
      ai_evaluation_score: req.user!.role === 'admin' ? row.ai_evaluation_score : undefined,
      ai_evaluation_notes: req.user!.role === 'admin' ? row.ai_evaluation_notes : undefined,
      created_at: row.created_at,
    },
  });
});

// ============================================================
// NOTIFICATIONS
// ============================================================
apiRouter.get('/notifications', requireAuth, (req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50')
    .all(req.user!.id) as Array<Record<string, unknown>>;
  const unreadCount = rows.filter((n) => !n.is_read).length;
  res.json({ notifications: rows, unreadCount });
});

apiRouter.put('/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const resUpdate = db
    .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
    .run(id, req.user!.id);
  if (resUpdate.changes === 0) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ message: 'Notification marked as read.' });
});

apiRouter.put('/notifications/read-all', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ message: 'All notifications marked as read.' });
});

// ============================================================
// RECOVERY & HANDOVER TRACKING
// ============================================================
apiRouter.post('/recovery', requireAuth, (req: AuthedRequest, res: Response) => {
  const { match_id, pickup_hub, meeting_details } = req.body as {
    match_id?: number;
    pickup_hub?: string;
    meeting_details?: string;
  };
  const matchId = Number(match_id);
  if (!matchId) {
    res.status(400).json({ error: 'match_id is required.' });
    return;
  }

  const match = db
    .prepare(
      `SELECT m.*, l.user_id as lost_user_id, f.user_id as found_user_id, l.item_name
       FROM matches m
       JOIN lost_items l ON m.lost_item_id = l.id
       JOIN found_items f ON m.found_item_id = f.id
       WHERE m.id = ?`
    )
    .get(matchId) as Record<string, unknown> | undefined;

  if (!match) {
    res.status(404).json({ error: 'Match not found.' });
    return;
  }
  if (match.verification_status !== 'approved') {
    res.status(403).json({ error: 'Recovery can only be arranged after administrator match approval.' });
    return;
  }
  if (
    req.user!.role !== 'admin' &&
    req.user!.id !== match.lost_user_id &&
    req.user!.id !== match.found_user_id
  ) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM recoveries WHERE match_id = ?').get(matchId) as Record<string, unknown> | undefined;
  const hub = (pickup_hub || 'University Innovation Center Pickup Desk').trim();
  const details = (meeting_details || 'Present photo ID and handover verification code at the supervised desk.').trim();

  if (existing) {
    db.prepare(
      `UPDATE recoveries SET pickup_hub = ?, meeting_details = ?, recovery_status = 'ready_for_pickup' WHERE id = ?`
    ).run(hub, details, existing.id as number);
  } else {
    db.prepare(
      `INSERT INTO recoveries (match_id, recovery_status, pickup_hub, meeting_details, handover_code)
       VALUES (?, 'ready_for_pickup', ?, ?, ?)`
    ).run(matchId, hub, details, generateHandoverCode());
  }

  db.prepare(`UPDATE matches SET workflow_stage = 'Recovery Arranged', updated_at = datetime('now') WHERE id = ?`).run(matchId);
  db.prepare(`UPDATE lost_items SET workflow_stage = 'Recovery Arranged' WHERE id = ?`).run(match.lost_item_id as number);
  db.prepare(`UPDATE found_items SET workflow_stage = 'Recovery Arranged' WHERE id = ?`).run(match.found_item_id as number);

  logAgentEvent('Recovery Arranged', `Safe pickup arranged at ${hub}.`, { matchId });
  createNotification(
    Number(match.lost_user_id),
    `Recovery Arranged: ${String(match.item_name)}`,
    `Pickup scheduled at ${hub}. Check your Recovery Tracking page for your secure handover code.`,
    matchId
  );
  createNotification(
    Number(match.found_user_id),
    `Pickup Desk Updated: ${String(match.item_name)}`,
    `Handover arranged via ${hub}.`,
    matchId
  );

  const recovery = db.prepare('SELECT * FROM recoveries WHERE match_id = ?').get(matchId);
  res.status(201).json({ recovery });
});

apiRouter.get('/recovery/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const recovery = db
    .prepare('SELECT * FROM recoveries WHERE id = ? OR match_id = ?')
    .get(id, id) as Record<string, unknown> | undefined;

  if (!recovery) {
    res.status(404).json({ error: 'Recovery record not found.' });
    return;
  }

  const match = db
    .prepare(
      `SELECT m.*, l.user_id as lost_user_id, f.user_id as found_user_id, l.item_name, l.image_url as lost_image,
              l.lost_location, f.found_location, lu.full_name as owner_name, fu.full_name as finder_name
       FROM matches m
       JOIN lost_items l ON m.lost_item_id = l.id
       JOIN found_items f ON m.found_item_id = f.id
       JOIN users lu ON l.user_id = lu.id
       JOIN users fu ON f.user_id = fu.id
       WHERE m.id = ?`
    )
    .get(recovery.match_id as number) as Record<string, unknown> | undefined;

  if (!match) {
    res.status(404).json({ error: 'Associated match not found.' });
    return;
  }
  if (
    req.user!.role !== 'admin' &&
    req.user!.id !== match.lost_user_id &&
    req.user!.id !== match.found_user_id
  ) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const timeline = db
    .prepare('SELECT * FROM agent_events WHERE match_id = ? ORDER BY id ASC')
    .all(recovery.match_id as number);

  res.json({ recovery, match, timeline });
});

apiRouter.put('/recovery/:id/status', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const recovery = db
    .prepare('SELECT * FROM recoveries WHERE id = ? OR match_id = ?')
    .get(id, id) as Record<string, unknown> | undefined;

  if (!recovery) {
    res.status(404).json({ error: 'Recovery record not found.' });
    return;
  }

  const match = db
    .prepare(
      `SELECT m.*, l.user_id as lost_user_id, f.user_id as found_user_id, l.item_name
       FROM matches m
       JOIN lost_items l ON m.lost_item_id = l.id
       JOIN found_items f ON m.found_item_id = f.id
       WHERE m.id = ?`
    )
    .get(recovery.match_id as number) as Record<string, unknown>;

  if (
    req.user!.role !== 'admin' &&
    req.user!.id !== match.lost_user_id &&
    req.user!.id !== match.found_user_id
  ) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const { action, pickup_hub, meeting_details } = req.body as {
    action?: 'owner_confirm' | 'finder_confirm' | 'close_case' | 'update_details';
    pickup_hub?: string;
    meeting_details?: string;
  };

  let confirmedOwner = Number(recovery.confirmed_by_owner);
  let confirmedFinder = Number(recovery.confirmed_by_finder);
  let status = String(recovery.recovery_status);

  if (action === 'owner_confirm' && (req.user!.id === match.lost_user_id || req.user!.role === 'admin')) {
    confirmedOwner = 1;
  } else if (action === 'finder_confirm' && (req.user!.id === match.found_user_id || req.user!.role === 'admin')) {
    confirmedFinder = 1;
  } else if (action === 'update_details') {
    db.prepare('UPDATE recoveries SET pickup_hub = COALESCE(?, pickup_hub), meeting_details = COALESCE(?, meeting_details) WHERE id = ?').run(
      pickup_hub ?? null,
      meeting_details ?? null,
      recovery.id as number
    );
  }

  if (confirmedOwner && confirmedFinder) {
    status = 'closed';
  } else if (confirmedOwner || confirmedFinder) {
    status = 'returned';
  }
  if (action === 'close_case' && req.user!.role === 'admin') {
    confirmedOwner = 1;
    confirmedFinder = 1;
    status = 'closed';
  }

  const completedAt = status === 'closed' ? new Date().toISOString() : null;
  db.prepare(
    `UPDATE recoveries
     SET confirmed_by_owner = ?, confirmed_by_finder = ?, recovery_status = ?,
         completed_at = COALESCE(?, completed_at)
     WHERE id = ?`
  ).run(confirmedOwner, confirmedFinder, status, completedAt, recovery.id as number);

  const stage = status === 'closed' ? 'Case Closed' : status === 'returned' ? 'Item Returned' : 'Recovery Arranged';
  db.prepare(`UPDATE matches SET workflow_stage = ?, updated_at = datetime('now') WHERE id = ?`).run(stage, match.id as number);
  if (status === 'returned' || status === 'closed') {
    db.prepare(`UPDATE lost_items SET status = 'recovered', workflow_stage = ? WHERE id = ?`).run(stage, match.lost_item_id as number);
    db.prepare(`UPDATE found_items SET status = 'recovered', workflow_stage = ? WHERE id = ?`).run(stage, match.found_item_id as number);
    logAgentEvent(stage, `Recovery updated to "${stage}" for ${String(match.item_name)}.`, { matchId: Number(match.id) });
    createNotification(
      Number(match.lost_user_id),
      `Item Returned: ${String(match.item_name)}`,
      `Recovery stage is now "${stage}".`,
      Number(match.id)
    );
    createNotification(
      Number(match.found_user_id),
      `Handover Updated: ${String(match.item_name)}`,
      `Thank you for helping return this item! Status: ${stage}.`,
      Number(match.id)
    );
  }

  const updated = db.prepare('SELECT * FROM recoveries WHERE id = ?').get(recovery.id as number);
  res.json({ recovery: updated, workflow_stage: stage });
});

// ============================================================
// USER DASHBOARD SUMMARY
// ============================================================
apiRouter.get('/dashboard', requireAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.user!.id;
  const myLost = db
    .prepare(`SELECT l.*, u.full_name as reporter_name FROM lost_items l JOIN users u ON l.user_id = u.id WHERE l.user_id = ? ORDER BY l.id DESC`)
    .all(uid) as Array<Record<string, unknown>>;
  const myFound = db
    .prepare(`SELECT f.*, u.full_name as reporter_name FROM found_items f JOIN users u ON f.user_id = u.id WHERE f.user_id = ? ORDER BY f.id DESC`)
    .all(uid) as Array<Record<string, unknown>>;

  const myMatches = db
    .prepare(
      `SELECT m.*, l.item_name as lost_name, l.image_url as lost_image, l.lost_location, l.user_id as lost_user_id,
              f.item_name as found_name, f.image_url as found_image, f.found_location, f.user_id as found_user_id,
              v.review_status as verif_review_status, v.verification_result,
              r.id as recovery_id, r.recovery_status, r.handover_code, r.pickup_hub
       FROM matches m
       JOIN lost_items l ON m.lost_item_id = l.id
       JOIN found_items f ON m.found_item_id = f.id
       LEFT JOIN verifications v ON v.match_id = m.id AND v.claimant_id = ?
       LEFT JOIN recoveries r ON r.match_id = m.id
       WHERE l.user_id = ? OR f.user_id = ?
       ORDER BY m.confidence_score DESC, m.id DESC`
    )
    .all(uid, uid, uid) as Array<Record<string, unknown>>;

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 15')
    .all(uid);

  res.json({
    stats: {
      totalLost: myLost.length,
      totalFound: myFound.length,
      potentialMatches: myMatches.length,
      verifiedMatches: myMatches.filter((m) => m.verification_status === 'approved').length,
      pendingVerification: myMatches.filter(
        (m) => m.verification_status === 'pending_verification' || m.verification_status === 'awaiting_review'
      ).length,
      recoveredItems: myMatches.filter(
        (m) => m.recovery_status === 'returned' || m.recovery_status === 'closed'
      ).length,
    },
    myLost: myLost.map((r) => formatLostItem(r, uid, req.user!.role)),
    myFound: myFound.map((r) => formatFoundItem(r, uid, req.user!.role)),
    myMatches: myMatches.map((m) => ({
      ...m,
      matching_reasons: safeJsonParse(m.matching_reasons as string, []),
      score_breakdown: safeJsonParse(m.score_breakdown as string, {}),
    })),
    notifications,
  });
});

// ============================================================
// ADMIN DASHBOARD & GOVERNANCE
// ============================================================
apiRouter.get('/admin/dashboard', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const totalUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  const totalLost = (db.prepare('SELECT COUNT(*) as c FROM lost_items').get() as { c: number }).c;
  const totalFound = (db.prepare('SELECT COUNT(*) as c FROM found_items').get() as { c: number }).c;
  const totalMatches = (db.prepare('SELECT COUNT(*) as c FROM matches').get() as { c: number }).c;
  const pendingVerifications = (
    db
      .prepare("SELECT COUNT(*) as c FROM matches WHERE verification_status IN ('pending_verification', 'awaiting_review')")
      .get() as { c: number }
  ).c;
  const completedRecoveries = (
    db
      .prepare("SELECT COUNT(*) as c FROM recoveries WHERE recovery_status IN ('returned', 'closed')")
      .get() as { c: number }
  ).c;
  const flaggedCount =
    (db.prepare('SELECT COUNT(*) as c FROM lost_items WHERE is_flagged = 1').get() as { c: number }).c +
    (db.prepare('SELECT COUNT(*) as c FROM found_items WHERE is_flagged = 1').get() as { c: number }).c;

  // Priority-ranked review queue with full private evidence ONLY for Admins
  const reviewQueue = db
    .prepare(
      `SELECT
        m.*,
        l.item_name as lost_name, l.category as lost_category, l.description as lost_description,
        l.private_identifiers as lost_private, l.lost_location, l.lost_date, l.image_url as lost_image,
        lu.full_name as owner_name, lu.email as owner_email, lu.false_claim_strikes as owner_strikes,
        f.item_name as found_name, f.description as found_description,
        f.private_identifiers as found_private, f.found_location, f.found_date, f.image_url as found_image,
        fu.full_name as finder_name, fu.email as finder_email,
        v.id as verification_id, v.questions, v.answers, v.ai_evaluation_score, v.ai_evaluation_notes, v.review_status
      FROM matches m
      JOIN lost_items l ON m.lost_item_id = l.id
      JOIN found_items f ON m.found_item_id = f.id
      JOIN users lu ON l.user_id = lu.id
      JOIN users fu ON f.user_id = fu.id
      LEFT JOIN verifications v ON v.match_id = m.id
      ORDER BY
        CASE m.verification_status WHEN 'awaiting_review' THEN 0 WHEN 'pending_verification' THEN 1 ELSE 2 END,
        m.confidence_score DESC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    metrics: {
      totalUsers,
      totalLost,
      totalFound,
      totalMatches,
      pendingVerifications,
      completedRecoveries,
      flaggedCount,
    },
    reviewQueue: reviewQueue.map((r) => ({
      ...r,
      matching_reasons: safeJsonParse(r.matching_reasons as string, []),
      questions: safeJsonParse(r.questions as string, []),
      answers: safeJsonParse(r.answers as string, []),
    })),
  });
});

apiRouter.get('/admin/reports', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const lost = db
    .prepare(`SELECT l.*, u.full_name as reporter_name, u.email as reporter_email FROM lost_items l JOIN users u ON l.user_id = u.id ORDER BY l.id DESC`)
    .all();
  const found = db
    .prepare(`SELECT f.*, u.full_name as reporter_name, u.email as reporter_email FROM found_items f JOIN users u ON f.user_id = u.id ORDER BY f.id DESC`)
    .all();
  res.json({ lost, found });
});

apiRouter.get('/admin/users', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const users = db
    .prepare(
      'SELECT id, full_name, email, role, phone, preferred_language, false_claim_strikes, is_suspended, created_at FROM users ORDER BY id DESC'
    )
    .all();
  res.json({ users });
});

apiRouter.put('/admin/users/:id/suspend', requireAdmin, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { suspended } = req.body as { suspended?: boolean };
  if (id === req.user!.id) {
    res.status(400).json({ error: 'Administrators cannot suspend their own account.' });
    return;
  }
  db.prepare('UPDATE users SET is_suspended = ? WHERE id = ?').run(suspended ? 1 : 0, id);
  res.json({ message: suspended ? 'User suspended.' : 'User reinstated.' });
});

apiRouter.put('/admin/items/:type/:id/flag', requireAdmin, (req: AuthedRequest, res: Response) => {
  const table = req.params.type === 'found' ? 'found_items' : 'lost_items';
  const id = Number(req.params.id);
  const { flagged, reason } = req.body as { flagged?: boolean; reason?: string };
  db.prepare(`UPDATE ${table} SET is_flagged = ?, flag_reason = ? WHERE id = ?`).run(
    flagged ? 1 : 0,
    (reason || '').trim().slice(0, 300),
    id
  );
  res.json({ message: flagged ? 'Report flagged for review.' : 'Flag cleared.' });
});

apiRouter.post('/admin/matches/:id/approve', requireAdmin, (req: AuthedRequest, res: Response) => {
  const matchId = Number(req.params.id);
  const match = db
    .prepare(
      `SELECT m.*, l.user_id as lost_user_id, f.user_id as found_user_id, l.item_name, l.zone_id, l.lost_location
       FROM matches m
       JOIN lost_items l ON m.lost_item_id = l.id
       JOIN found_items f ON m.found_item_id = f.id
       WHERE m.id = ?`
    )
    .get(matchId) as Record<string, unknown> | undefined;

  if (!match) {
    res.status(404).json({ error: 'Match not found.' });
    return;
  }

  db.prepare(
    `UPDATE matches SET verification_status = 'approved', workflow_stage = 'Match Confirmed', updated_at = datetime('now') WHERE id = ?`
  ).run(matchId);
  db.prepare(
    `UPDATE verifications SET verification_result = 'verified', review_status = 'approved', reviewed_by = ?, updated_at = datetime('now') WHERE match_id = ?`
  ).run(req.user!.id, matchId);

  db.prepare(`UPDATE lost_items SET status = 'confirmed', workflow_stage = 'Match Confirmed' WHERE id = ?`).run(
    match.lost_item_id as number
  );
  db.prepare(`UPDATE found_items SET status = 'confirmed', workflow_stage = 'Match Confirmed' WHERE id = ?`).run(
    match.found_item_id as number
  );

  const zone = resolveZone(String(match.lost_location), String(match.zone_id));
  const code = generateHandoverCode();
  const existingRecovery = db.prepare('SELECT id FROM recoveries WHERE match_id = ?').get(matchId);
  if (!existingRecovery) {
    db.prepare(
      `INSERT INTO recoveries (match_id, recovery_status, pickup_hub, meeting_details, handover_code)
       VALUES (?, 'ready_for_pickup', ?, ?, ?)`
    ).run(
      matchId,
      zone.hubName,
      `Bring a valid photo ID and present handover code ${code} at ${zone.hubName}.`,
      code
    );
  }

  logAgentEvent('Match Confirmed', `Administrator ${req.user!.full_name} approved match #${matchId} and generated safe handover code.`, {
    matchId,
  });

  createNotification(
    Number(match.lost_user_id),
    `Match Approved: ${String(match.item_name)}`,
    `Administrator confirmed your ownership! Proceed to Recovery Tracking for pickup instructions at ${zone.hubName}.`,
    matchId
  );
  createNotification(
    Number(match.found_user_id),
    `Match Confirmed by Admin`,
    `Ownership of "${String(match.item_name)}" has been verified. Safe pickup is scheduled at ${zone.hubName}.`,
    matchId
  );

  res.json({ message: 'Match approved and recovery desk initialized.', handover_code: code, pickup_hub: zone.hubName });
});

apiRouter.post('/admin/matches/:id/reject', requireAdmin, (req: AuthedRequest, res: Response) => {
  const matchId = Number(req.params.id);
  const { markSuspicious, reason } = req.body as { markSuspicious?: boolean; reason?: string };
  const match = db
    .prepare(
      `SELECT m.*, l.user_id as lost_user_id, l.item_name
       FROM matches m
       JOIN lost_items l ON m.lost_item_id = l.id
       WHERE m.id = ?`
    )
    .get(matchId) as Record<string, unknown> | undefined;

  if (!match) {
    res.status(404).json({ error: 'Match not found.' });
    return;
  }

  db.prepare(
    `UPDATE matches SET verification_status = 'rejected', workflow_stage = 'AI Analysis', updated_at = datetime('now') WHERE id = ?`
  ).run(matchId);
  db.prepare(
    `UPDATE verifications SET verification_result = 'rejected', review_status = 'rejected', reviewed_by = ?, updated_at = datetime('now') WHERE match_id = ?`
  ).run(req.user!.id, matchId);

  if (markSuspicious) {
    db.prepare('UPDATE users SET false_claim_strikes = false_claim_strikes + 1 WHERE id = ?').run(
      match.lost_user_id as number
    );
    db.prepare('UPDATE lost_items SET is_flagged = 1, flag_reason = ? WHERE id = ?').run(
      (reason || 'Failed ownership verification — flagged by administrator.').slice(0, 300),
      match.lost_item_id as number
    );
  }

  logAgentEvent('Awaiting Review', `Administrator rejected match #${matchId}. ${reason ? 'Note: ' + reason : ''}`, {
    matchId,
  });

  createNotification(
    Number(match.lost_user_id),
    `Verification Not Confirmed: ${String(match.item_name)}`,
    reason || 'An administrator could not confirm ownership from the submitted verification details.',
    matchId
  );

  res.json({ message: 'Match rejected.' });
});
