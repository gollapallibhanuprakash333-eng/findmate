import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export const DB_PATH = path.join(DATA_DIR, 'findmate.db');
export const UPLOAD_ROOT = UPLOADS_DIR;

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    phone TEXT DEFAULT '',
    preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'te')),
    false_claim_strikes INTEGER NOT NULL DEFAULT 0,
    is_suspended INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS lost_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT DEFAULT '',
    ai_image_analysis TEXT DEFAULT '{}',
    lost_location TEXT NOT NULL,
    zone_id TEXT NOT NULL DEFAULT 'innovation-center',
    lat REAL NOT NULL DEFAULT 17.445,
    lng REAL NOT NULL DEFAULT 78.348,
    lost_date TEXT NOT NULL,
    private_identifiers TEXT NOT NULL DEFAULT '',
    contact_info TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'verifying', 'confirmed', 'recovered', 'closed')),
    workflow_stage TEXT NOT NULL DEFAULT 'Report Submitted',
    duplicate_of_id INTEGER DEFAULT NULL,
    is_flagged INTEGER NOT NULL DEFAULT 0,
    flag_reason TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS found_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT DEFAULT '',
    ai_image_analysis TEXT DEFAULT '{}',
    found_location TEXT NOT NULL,
    zone_id TEXT NOT NULL DEFAULT 'innovation-center',
    lat REAL NOT NULL DEFAULT 17.445,
    lng REAL NOT NULL DEFAULT 78.348,
    found_date TEXT NOT NULL,
    private_identifiers TEXT NOT NULL DEFAULT '',
    additional_observations TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'verifying', 'confirmed', 'recovered', 'closed')),
    workflow_stage TEXT NOT NULL DEFAULT 'Report Submitted',
    duplicate_of_id INTEGER DEFAULT NULL,
    is_flagged INTEGER NOT NULL DEFAULT 0,
    flag_reason TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lost_item_id INTEGER NOT NULL REFERENCES lost_items(id) ON DELETE CASCADE,
    found_item_id INTEGER NOT NULL REFERENCES found_items(id) ON DELETE CASCADE,
    confidence_score INTEGER NOT NULL,
    matching_reasons TEXT NOT NULL DEFAULT '[]',
    score_breakdown TEXT NOT NULL DEFAULT '{}',
    priority_rank TEXT NOT NULL DEFAULT 'medium' CHECK (priority_rank IN ('critical', 'high', 'medium', 'low')),
    verification_status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (
      verification_status IN ('pending_verification', 'awaiting_review', 'approved', 'rejected', 'disputed')
    ),
    workflow_stage TEXT NOT NULL DEFAULT 'Potential Match Found',
    ai_agent_summary TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(lost_item_id, found_item_id)
  );

  CREATE TABLE IF NOT EXISTS verifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    claimant_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    questions TEXT NOT NULL DEFAULT '[]',
    answers TEXT NOT NULL DEFAULT '[]',
    ai_evaluation_score INTEGER DEFAULT NULL,
    ai_evaluation_notes TEXT DEFAULT '',
    verification_result TEXT NOT NULL DEFAULT 'pending' CHECK (
      verification_result IN ('pending', 'submitted', 'needs_human_review', 'verified', 'rejected')
    ),
    review_status TEXT NOT NULL DEFAULT 'pending' CHECK (
      review_status IN ('pending', 'awaiting_admin', 'approved', 'rejected')
    ),
    reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'in_app',
    related_match_id INTEGER REFERENCES matches(id) ON DELETE SET NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS recoveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER NOT NULL UNIQUE REFERENCES matches(id) ON DELETE CASCADE,
    recovery_status TEXT NOT NULL DEFAULT 'scheduled' CHECK (
      recovery_status IN ('scheduled', 'ready_for_pickup', 'handover_pending', 'returned', 'closed')
    ),
    pickup_hub TEXT NOT NULL DEFAULT 'University Innovation Center Desk',
    meeting_details TEXT NOT NULL DEFAULT '',
    handover_code TEXT NOT NULL,
    confirmed_by_owner INTEGER NOT NULL DEFAULT 0,
    confirmed_by_finder INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS agent_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id INTEGER REFERENCES matches(id) ON DELETE CASCADE,
    item_type TEXT DEFAULT NULL,
    item_id INTEGER DEFAULT NULL,
    stage TEXT NOT NULL,
    summary TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_lost_category ON lost_items(category);
  CREATE INDEX IF NOT EXISTS idx_lost_user ON lost_items(user_id);
  CREATE INDEX IF NOT EXISTS idx_found_category ON found_items(category);
  CREATE INDEX IF NOT EXISTS idx_found_user ON found_items(user_id);
  CREATE INDEX IF NOT EXISTS idx_matches_score ON matches(confidence_score DESC);
  CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
  CREATE INDEX IF NOT EXISTS idx_verifications_match ON verifications(match_id);
`);

export const ITEM_CATEGORIES = [
  'Mobile phones',
  'Laptops',
  'Wallets',
  'Bags',
  'Watches',
  'Documents',
  'Books',
  'Keys',
  'Electronics',
  'Other belongings',
] as const;

export const WORKFLOW_STAGES = [
  'Report Submitted',
  'AI Analysis',
  'Potential Match Found',
  'Ownership Verification',
  'Awaiting Review',
  'Match Confirmed',
  'Recovery Arranged',
  'Item Returned',
  'Case Closed',
] as const;

export interface CampusZone {
  id: string;
  name: string;
  shortLabel: string;
  x: number;
  y: number;
  lat: number;
  lng: number;
  hubName: string;
}

export const CAMPUS_ZONES: CampusZone[] = [
  {
    id: 'innovation-center',
    name: 'College Campus – Innovation Center',
    shortLabel: 'Innovation Center',
    x: 48,
    y: 36,
    lat: 17.4455,
    lng: 78.3489,
    hubName: 'Innovation Center Pickup Desk (Lobby A)',
  },
  {
    id: 'central-library',
    name: 'Central Academic Library',
    shortLabel: 'Central Library',
    x: 24,
    y: 28,
    lat: 17.4472,
    lng: 78.3461,
    hubName: 'Library Ground Security Desk',
  },
  {
    id: 'student-union',
    name: 'Student Union & Food Court',
    shortLabel: 'Student Union',
    x: 72,
    y: 44,
    lat: 17.4441,
    lng: 78.3522,
    hubName: 'Student Union Welcome Counter',
  },
  {
    id: 'transit-plaza',
    name: 'North Metro & Shuttle Plaza',
    shortLabel: 'Transit Plaza',
    x: 34,
    y: 74,
    lat: 17.4418,
    lng: 78.3474,
    hubName: 'Campus Transit Security Kiosk',
  },
  {
    id: 'science-quad',
    name: 'Engineering & Science Quad',
    shortLabel: 'Science Quad',
    x: 78,
    y: 22,
    lat: 17.4484,
    lng: 78.3531,
    hubName: 'Engineering Block B Reception',
  },
  {
    id: 'sports-complex',
    name: 'Athletics & Recreation Pavilion',
    shortLabel: 'Sports Complex',
    x: 64,
    y: 78,
    lat: 17.4406,
    lng: 78.3511,
    hubName: 'Athletics Pavilion Front Desk',
  },
];

export function resolveZone(locationText: string, explicitZoneId?: string): CampusZone {
  if (explicitZoneId) {
    const found = CAMPUS_ZONES.find((z) => z.id === explicitZoneId);
    if (found) return found;
  }
  const lower = (locationText || '').toLowerCase();
  if (lower.includes('library') || lower.includes('study')) return CAMPUS_ZONES[1];
  if (lower.includes('union') || lower.includes('cafeteria') || lower.includes('cafe') || lower.includes('food')) {
    return CAMPUS_ZONES[2];
  }
  if (lower.includes('metro') || lower.includes('bus') || lower.includes('shuttle') || lower.includes('station')) {
    return CAMPUS_ZONES[3];
  }
  if (lower.includes('science') || lower.includes('engineering') || lower.includes('lab')) {
    return CAMPUS_ZONES[4];
  }
  if (lower.includes('sport') || lower.includes('gym') || lower.includes('athletic')) {
    return CAMPUS_ZONES[5];
  }
  return CAMPUS_ZONES[0];
}
