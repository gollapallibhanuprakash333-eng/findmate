import crypto from 'node:crypto';
import { db } from './db.ts';
import {
  computeMatchWithAI,
  generateVerificationQuestions,
  type ComparableItem,
} from './gemini.ts';

interface RawItemRow {
  id: number;
  user_id: number;
  item_name: string;
  category: string;
  description: string;
  ai_image_analysis: string;
  location: string;
  zone_id: string;
  lat: number;
  lng: number;
  item_date: string;
  private_identifiers: string;
  status: string;
}

function toComparable(row: RawItemRow): ComparableItem {
  return {
    id: row.id,
    item_name: row.item_name,
    category: row.category,
    description: row.description,
    ai_image_analysis: row.ai_image_analysis,
    location: row.location,
    zone_id: row.zone_id,
    lat: row.lat,
    lng: row.lng,
    date: row.item_date,
    private_identifiers: row.private_identifiers,
  };
}

export function logAgentEvent(
  stage: string,
  summary: string,
  opts: { matchId?: number | null; itemType?: 'lost' | 'found' | null; itemId?: number | null } = {}
): void {
  db.prepare(
    `INSERT INTO agent_events (match_id, item_type, item_id, stage, summary) VALUES (?, ?, ?, ?, ?)`
  ).run(opts.matchId ?? null, opts.itemType ?? null, opts.itemId ?? null, stage, summary);
}

export function createNotification(
  userId: number,
  title: string,
  message: string,
  relatedMatchId: number | null = null,
  channel = 'in_app + email'
): void {
  db.prepare(
    `INSERT INTO notifications (user_id, title, message, channel, related_match_id) VALUES (?, ?, ?, ?, ?)`
  ).run(userId, title, message, channel, relatedMatchId);
}

export function detectDuplicateItem(
  table: 'lost_items' | 'found_items',
  userId: number,
  itemName: string,
  category: string,
  zoneId: string
): number | null {
  const rows = db
    .prepare(
      `SELECT id, item_name, category, zone_id FROM ${table}
       WHERE user_id = ? AND status IN ('open', 'matched', 'verifying')
       ORDER BY id DESC LIMIT 15`
    )
    .all(userId) as Array<{ id: number; item_name: string; category: string; zone_id: string }>;

  const target = itemName.trim().toLowerCase();
  for (const r of rows) {
    const existing = r.item_name.trim().toLowerCase();
    if (
      r.category === category &&
      r.zone_id === zoneId &&
      (existing === target || existing.includes(target) || target.includes(existing))
    ) {
      return r.id;
    }
  }
  return null;
}

export async function runMatchingAgentForItem(
  itemType: 'lost' | 'found',
  itemId: number
): Promise<number[]> {
  const createdOrUpdatedMatchIds: number[] = [];

  if (itemType === 'lost') {
    const lostRow = db
      .prepare(
        `SELECT id, user_id, item_name, category, description, ai_image_analysis,
                lost_location as location, zone_id, lat, lng, lost_date as item_date,
                private_identifiers, status
         FROM lost_items WHERE id = ?`
      )
      .get(itemId) as RawItemRow | undefined;

    if (!lostRow) return [];

    db.prepare(`UPDATE lost_items SET workflow_stage = 'AI Analysis' WHERE id = ?`).run(itemId);
    logAgentEvent('AI Analysis', `Agent analyzed lost report "${lostRow.item_name}" (${lostRow.category}).`, {
      itemType: 'lost',
      itemId,
    });

    const candidates = db
      .prepare(
        `SELECT id, user_id, item_name, category, description, ai_image_analysis,
                found_location as location, zone_id, lat, lng, found_date as item_date,
                private_identifiers, status
         FROM found_items
         WHERE status IN ('open', 'matched', 'verifying') AND user_id != ?
         ORDER BY id DESC LIMIT 25`
      )
      .all(lostRow.user_id) as unknown as RawItemRow[];

    for (const foundRow of candidates) {
      const matchId = await evaluateAndPersistPair(lostRow, foundRow);
      if (matchId) createdOrUpdatedMatchIds.push(matchId);
    }
  } else {
    const foundRow = db
      .prepare(
        `SELECT id, user_id, item_name, category, description, ai_image_analysis,
                found_location as location, zone_id, lat, lng, found_date as item_date,
                private_identifiers, status
         FROM found_items WHERE id = ?`
      )
      .get(itemId) as RawItemRow | undefined;

    if (!foundRow) return [];

    db.prepare(`UPDATE found_items SET workflow_stage = 'AI Analysis' WHERE id = ?`).run(itemId);
    logAgentEvent('AI Analysis', `Agent analyzed found report "${foundRow.item_name}" (${foundRow.category}).`, {
      itemType: 'found',
      itemId,
    });

    const candidates = db
      .prepare(
        `SELECT id, user_id, item_name, category, description, ai_image_analysis,
                lost_location as location, zone_id, lat, lng, lost_date as item_date,
                private_identifiers, status
         FROM lost_items
         WHERE status IN ('open', 'matched', 'verifying') AND user_id != ?
         ORDER BY id DESC LIMIT 25`
      )
      .all(foundRow.user_id) as unknown as RawItemRow[];

    for (const lostRow of candidates) {
      const matchId = await evaluateAndPersistPair(lostRow, foundRow);
      if (matchId) createdOrUpdatedMatchIds.push(matchId);
    }
  }

  return createdOrUpdatedMatchIds;
}

async function evaluateAndPersistPair(lostRow: RawItemRow, foundRow: RawItemRow): Promise<number | null> {
  // Fast pre-filter: skip if categories differ and descriptions share nothing
  const sameCategory = lostRow.category.toLowerCase() === foundRow.category.toLowerCase();
  const relatedElectronics =
    ['Mobile phones', 'Laptops', 'Electronics'].includes(lostRow.category) &&
    ['Mobile phones', 'Laptops', 'Electronics'].includes(foundRow.category);

  if (!sameCategory && !relatedElectronics) {
    return null;
  }

  const analysis = await computeMatchWithAI(toComparable(lostRow), toComparable(foundRow));
  if (analysis.confidenceScore < 55) {
    return null;
  }

  const existing = db
    .prepare(`SELECT id FROM matches WHERE lost_item_id = ? AND found_item_id = ?`)
    .get(lostRow.id, foundRow.id) as { id: number } | undefined;

  let matchId: number;
  if (existing) {
    matchId = existing.id;
    db.prepare(
      `UPDATE matches
       SET confidence_score = ?, matching_reasons = ?, score_breakdown = ?,
           priority_rank = ?, ai_agent_summary = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      analysis.confidenceScore,
      JSON.stringify(analysis.reasons),
      JSON.stringify(analysis.breakdown),
      analysis.priorityRank,
      analysis.summary,
      matchId
    );
    return matchId;
  }

  const insertRes = db
    .prepare(
      `INSERT INTO matches (
        lost_item_id, found_item_id, confidence_score, matching_reasons, score_breakdown,
        priority_rank, verification_status, workflow_stage, ai_agent_summary
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending_verification', 'Ownership Verification', ?)`
    )
    .run(
      lostRow.id,
      foundRow.id,
      analysis.confidenceScore,
      JSON.stringify(analysis.reasons),
      JSON.stringify(analysis.breakdown),
      analysis.priorityRank,
      analysis.summary
    );

  matchId = Number(insertRes.lastInsertRowid);

  db.prepare(`UPDATE lost_items SET status = 'verifying', workflow_stage = 'Ownership Verification' WHERE id = ? AND status = 'open'`).run(
    lostRow.id
  );
  db.prepare(`UPDATE found_items SET status = 'verifying', workflow_stage = 'Ownership Verification' WHERE id = ? AND status = 'open'`).run(
    foundRow.id
  );

  // Generate private verification questions automatically
  const qResult = await generateVerificationQuestions(toComparable(lostRow), toComparable(foundRow));
  db.prepare(
    `INSERT INTO verifications (match_id, claimant_id, questions, verification_result, review_status)
     VALUES (?, ?, ?, 'pending', 'pending')`
  ).run(matchId, lostRow.user_id, JSON.stringify(qResult.questions));

  logAgentEvent(
    'Potential Match Found',
    `Agent identified a ${analysis.confidenceScore}% match between Lost #${lostRow.id} and Found #${foundRow.id}.`,
    { matchId }
  );
  logAgentEvent(
    'Ownership Verification',
    `Agent generated ${qResult.questions.length} private verification questions for owner review.`,
    { matchId }
  );

  createNotification(
    lostRow.user_id,
    `${analysis.confidenceScore}% Match Found: ${lostRow.item_name}`,
    `FindMate AI identified a potential match near ${foundRow.location}. Answer the private ownership verification questions to proceed.`,
    matchId
  );
  createNotification(
    foundRow.user_id,
    `Potential Owner Matched (${analysis.confidenceScore}%)`,
    `Our matching agent found a likely owner for "${foundRow.item_name}". Verification is underway—your details remain private.`,
    matchId,
    'in_app'
  );

  return matchId;
}

export async function runFullAgentSweep(): Promise<{ pairsEvaluated: number; matchesCreated: number }> {
  const openLost = db
    .prepare(
      `SELECT id, user_id, item_name, category, description, ai_image_analysis,
              lost_location as location, zone_id, lat, lng, lost_date as item_date,
              private_identifiers, status
       FROM lost_items WHERE status IN ('open', 'matched', 'verifying') ORDER BY id DESC LIMIT 20`
    )
    .all() as unknown as RawItemRow[];

  const openFound = db
    .prepare(
      `SELECT id, user_id, item_name, category, description, ai_image_analysis,
              found_location as location, zone_id, lat, lng, found_date as item_date,
              private_identifiers, status
       FROM found_items WHERE status IN ('open', 'matched', 'verifying') ORDER BY id DESC LIMIT 20`
    )
    .all() as unknown as RawItemRow[];

  let pairsEvaluated = 0;
  let matchesCreated = 0;
  for (const lost of openLost) {
    for (const found of openFound) {
      if (lost.user_id === found.user_id) continue;
      const existing = db
        .prepare(`SELECT id FROM matches WHERE lost_item_id = ? AND found_item_id = ?`)
        .get(lost.id, found.id);
      if (existing) continue;
      pairsEvaluated += 1;
      const created = await evaluateAndPersistPair(lost, found);
      if (created) matchesCreated += 1;
    }
  }
  return { pairsEvaluated, matchesCreated };
}

export function generateHandoverCode(): string {
  return `FM-${crypto.randomInt(1000, 9999)}`;
}

// Lightweight scheduled background worker queue (runs safely without blocking server)
const pendingQueue: Array<{ type: 'lost' | 'found'; id: number }> = [];
let workerBusy = false;

export function enqueueAgentAnalysis(type: 'lost' | 'found', id: number): void {
  pendingQueue.push({ type, id });
}

export function startAgentBackgroundWorker(): void {
  setInterval(async () => {
    if (workerBusy || pendingQueue.length === 0) return;
    workerBusy = true;
    const job = pendingQueue.shift();
    if (job) {
      try {
        await runMatchingAgentForItem(job.type, job.id);
      } catch (err) {
        console.error('Background matching agent error:', err);
      }
    }
    workerBusy = false;
  }, 4000);
}
