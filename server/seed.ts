import { db } from './db.ts';
import { hashPassword } from './auth.ts';

export function seedInitialData(): void {
  const existingLost = db.prepare('SELECT COUNT(*) as cnt FROM lost_items').get() as { cnt: number };
  if (existingLost.cnt > 0) {
    return;
  }

  // Seed realistic sample community members (standard 'user' role only, never admin).
  // Sample demo account uses explicit well-known demo credentials shown in UI for evaluation convenience.
  const insertUser = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role, phone, preferred_language)
    VALUES (?, ?, ?, 'user', ?, ?)
  `);

  const demoOwnerPassword = hashPassword('FindMateDemo2026!');
  const alexRes = insertUser.run(
    'Alex Rivera',
    'alex.rivera@campus.edu',
    demoOwnerPassword,
    '+1 (555) 234-8810',
    'en'
  );
  const mayaRes = insertUser.run(
    'Maya Lin',
    'maya.lin@campus.edu',
    demoOwnerPassword,
    '+1 (555) 892-1402',
    'en'
  );
  const danielRes = insertUser.run(
    'Daniel Carter',
    'daniel.carter@campus.edu',
    demoOwnerPassword,
    '+1 (555) 441-9930',
    'en'
  );
  const priyaRes = insertUser.run(
    'Priya Sharma',
    'priya.sharma@campus.edu',
    demoOwnerPassword,
    '+91 98480 22190',
    'te'
  );

  const alexId = Number(alexRes.lastInsertRowid);
  const mayaId = Number(mayaRes.lastInsertRowid);
  const danielId = Number(danielRes.lastInsertRowid);
  const priyaId = Number(priyaRes.lastInsertRowid);

  const insertLost = db.prepare(`
    INSERT INTO lost_items (
      user_id, item_name, category, description, image_url, ai_image_analysis,
      lost_location, zone_id, lat, lng, lost_date, private_identifiers, contact_info,
      status, workflow_stage
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertFound = db.prepare(`
    INSERT INTO found_items (
      user_id, item_name, category, description, image_url, ai_image_analysis,
      found_location, zone_id, lat, lng, found_date, private_identifiers, additional_observations,
      status, workflow_stage
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // 1. Prompt's flagship Black Wallet example (94% match!)
  const lostWalletRes = insertLost.run(
    alexId,
    'Black Leather Wallet',
    'Wallets',
    'Black leather bifold wallet lost near the main atrium stairs. Smooth pebble texture with a subtle small metallic emblem on the front corner.',
    '/src/assets/images/item_black_wallet_1796901307099.jpg',
    JSON.stringify({
      detectedCategory: 'Wallets',
      dominantColors: ['Black', 'Charcoal'],
      characteristics: ['Pebble-grain leather', 'Bifold stitching', 'Embossed Aurora mark on lower right'],
      generatedDescription: 'Black pebble-grain leather bifold wallet with fine perimeter stitching.',
    }),
    'College Campus – Innovation Center',
    'innovation-center',
    17.4455,
    78.3489,
    '2026-12-09T14:30',
    'Brand is Aurora; interior lining is dark charcoal suede; contains a blue campus metro pass and two library receipts.',
    'alex.rivera@campus.edu',
    'verifying',
    'Ownership Verification'
  );

  const foundWalletRes = insertFound.run(
    mayaId,
    'Black Wallet',
    'Wallets',
    'Found a black leather wallet resting beside the second-floor study bench in the Innovation Center.',
    '/src/assets/images/item_black_wallet_1796901307099.jpg',
    JSON.stringify({
      detectedCategory: 'Wallets',
      dominantColors: ['Black', 'Dark Gray'],
      characteristics: ['Leather bifold', 'Corner emblem', 'Clean condition'],
      generatedDescription: 'Black leather bifold wallet found on a stone bench.',
    }),
    'College Campus – Innovation Center',
    'innovation-center',
    17.4457,
    78.3491,
    '2026-12-09T16:10',
    'Brand stamped inside/corner is Aurora; dark gray suede bill slot; blue transit card visible inside sleeve.',
    'Turned in to the Innovation Center front pickup desk for safe keeping.',
    'verifying',
    'Ownership Verification'
  );

  // 2. Silver Ultrabook Laptop (High confidence match)
  const lostLaptopRes = insertLost.run(
    priyaId,
    'Silver 14-inch Ultrabook Laptop',
    'Laptops',
    'Sleek silver aluminum 14-inch laptop left inside a quiet reading booth on the 3rd floor.',
    '/src/assets/images/item_silver_laptop_1796901308539.jpg',
    JSON.stringify({
      detectedCategory: 'Laptops',
      dominantColors: ['Silver', 'Metallic Gray'],
      characteristics: ['Aluminum chassis', 'USB-C ports on left', 'Minimalist circular lid emblem'],
      generatedDescription: 'Thin silver aluminum ultrabook laptop with dual USB-C ports.',
    }),
    'Central Academic Library – 3rd Floor',
    'central-library',
    17.4472,
    78.3461,
    '2026-12-08T18:15',
    'Dell Inspiron/XPS aluminum series; small scratch near the left hinge; lock screen wallpaper shows Araku Valley hills.',
    'priya.sharma@campus.edu',
    'matched',
    'Potential Match Found'
  );

  const foundLaptopRes = insertFound.run(
    danielId,
    'Silver Aluminum Laptop',
    'Laptops',
    'Found a closed silver laptop left unattended at a desk near the north windows of the Central Library.',
    '/src/assets/images/item_silver_laptop_1796901308539.jpg',
    JSON.stringify({
      detectedCategory: 'Laptops',
      dominantColors: ['Silver', 'Light Gray'],
      characteristics: ['Brushed aluminum lid', 'Dell logo', 'USB-C left side'],
      generatedDescription: 'Closed silver aluminum laptop resting on an oak study table.',
    }),
    'Central Academic Library',
    'central-library',
    17.4474,
    78.3463,
    '2026-12-08T19:00',
    'Dell brand on lid; small scuff mark by the left display hinge; mountain landscape wallpaper on wake.',
    'Handed to Library Ground Security Desk.',
    'matched',
    'Potential Match Found'
  );

  // 3. White Wireless Earbuds (Open lost item)
  insertLost.run(
    danielId,
    'Matte White Wireless Earbuds Case',
    'Electronics',
    'White wireless earbuds charging case with a braided dark charcoal wrist lanyard attached to the side loop.',
    '/src/assets/images/item_wireless_earbuds_1796901307950.jpg',
    JSON.stringify({
      detectedCategory: 'Electronics',
      dominantColors: ['White', 'Charcoal'],
      characteristics: ['Matte charging case', 'Braided dark lanyard with silver bead', 'USB-C port'],
      generatedDescription: 'Matte white wireless earbuds case fitted with a woven gray wrist strap.',
    }),
    'Student Union & Food Court',
    'student-union',
    17.4441,
    78.3522,
    '2026-12-09T12:20',
    'Auraline engraving on front; tiny dent near the pairing hinge; right earbud silicone tip is medium size.',
    'daniel.carter@campus.edu',
    'open',
    'AI Analysis'
  );

  // 4. Chronograph Watch (Recovered case study for Recovery History & Stats)
  const lostWatchRes = insertLost.run(
    alexId,
    'Navy Dial Steel Analog Watch',
    'Watches',
    'Brushed stainless steel wristwatch with a deep navy blue dial and stitched brown leather strap.',
    '/src/assets/images/item_chronograph_watch_1796901311193.jpg',
    JSON.stringify({
      detectedCategory: 'Watches',
      dominantColors: ['Navy Blue', 'Brown', 'Silver'],
      characteristics: ['Stainless steel bezel', 'Date window at 3 o clock', 'Contrast white stitching on leather strap'],
      generatedDescription: 'Stainless steel analog watch featuring a navy dial and stitched brown leather band.',
    }),
    'Athletics & Recreation Pavilion',
    'sports-complex',
    17.4406,
    78.3511,
    '2026-12-06T17:00',
    'Aurora Automatic 100M dial; caseback engraved with initials A.R. 2024; strap worn on 4th hole.',
    'alex.rivera@campus.edu',
    'recovered',
    'Item Returned'
  );

  const foundWatchRes = insertFound.run(
    mayaId,
    'Blue Dial Leather Strap Watch',
    'Watches',
    'Found a stainless steel analog watch with a brown leather strap inside Locker Bay 4.',
    '/src/assets/images/item_chronograph_watch_1796901311193.jpg',
    JSON.stringify({
      detectedCategory: 'Watches',
      dominantColors: ['Navy Blue', 'Tan Brown', 'Steel'],
      characteristics: ['Round steel case', 'Brown stitched leather', 'Date window'],
      generatedDescription: 'Analog wristwatch with navy blue face and stitched brown leather band.',
    }),
    'Athletics & Recreation Pavilion',
    'sports-complex',
    17.4408,
    78.3512,
    '2026-12-06T17:45',
    'Engraving A.R. 2024 on rear steel plate; Aurora Automatic text on dial.',
    'Secured at Athletics Pavilion Front Desk.',
    'recovered',
    'Item Returned'
  );

  // 5. Navy Canvas Backpack (Open found item awaiting match)
  insertFound.run(
    mayaId,
    'Navy Canvas Commuter Backpack',
    'Bags',
    'Structured dark navy canvas backpack with brown leather top handles and brass zippers found near Shuttle Bay 2.',
    '/src/assets/images/item_canvas_backpack_1796901311526.jpg',
    JSON.stringify({
      detectedCategory: 'Bags',
      dominantColors: ['Navy Blue', 'Brown', 'Brass'],
      characteristics: ['Two leather grab handles', 'Front brass zip pockets', 'Insulated bottle in side sleeve'],
      generatedDescription: 'Dark navy canvas commuter backpack with leather accents and brass hardware.',
    }),
    'North Metro & Shuttle Plaza',
    'transit-plaza',
    17.4418,
    78.3474,
    '2026-12-09T09:10',
    'Contains a spiral physics notebook, matte black water bottle in side pocket, and Navy & Co leather patch.',
    'Held at Campus Transit Security Kiosk.',
    'open',
    'AI Analysis'
  );

  const lostWalletId = Number(lostWalletRes.lastInsertRowid);
  const foundWalletId = Number(foundWalletRes.lastInsertRowid);
  const lostLaptopId = Number(lostLaptopRes.lastInsertRowid);
  const foundLaptopId = Number(foundLaptopRes.lastInsertRowid);
  const lostWatchId = Number(lostWatchRes.lastInsertRowid);
  const foundWatchId = Number(foundWatchRes.lastInsertRowid);

  // Create Matches
  const insertMatch = db.prepare(`
    INSERT INTO matches (
      lost_item_id, found_item_id, confidence_score, matching_reasons, score_breakdown,
      priority_rank, verification_status, workflow_stage, ai_agent_summary
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const walletMatchRes = insertMatch.run(
    lostWalletId,
    foundWalletId,
    94,
    JSON.stringify([
      'Exact category alignment (Wallets) and matching pebble-grain leather visual signature.',
      'High text description similarity: both specify black leather wallet with corner emblem.',
      'Identical location zone (College Campus – Innovation Center) within 100 minutes on Dec 9.',
      'Consistent private brand marker detected by AI matching agent.',
    ]),
    JSON.stringify({
      imageSimilarity: 96,
      categoryMatch: 100,
      textSimilarity: 93,
      colorCharacteristics: 95,
      timeProximity: 94,
      locationProximity: 98,
      uniqueTraits: 90,
    }),
    'critical',
    'pending_verification',
    'Ownership Verification',
    'Strong 94% multi-signal match. Ownership verification questions have been issued privately to Alex Rivera.'
  );

  const laptopMatchRes = insertMatch.run(
    lostLaptopId,
    foundLaptopId,
    91,
    JSON.stringify([
      'Exact category match (Laptops) with matching silver aluminum chassis.',
      'Same location zone (Central Academic Library) within 45 minutes on Dec 8.',
      'Matching visual cues (Dell emblem, left-side USB-C profile).',
    ]),
    JSON.stringify({
      imageSimilarity: 93,
      categoryMatch: 100,
      textSimilarity: 88,
      colorCharacteristics: 94,
      timeProximity: 96,
      locationProximity: 95,
      uniqueTraits: 85,
    }),
    'high',
    'pending_verification',
    'Potential Match Found',
    '91% confidence match identified at Central Academic Library. Ready for owner verification.'
  );

  const watchMatchRes = insertMatch.run(
    lostWatchId,
    foundWatchId,
    97,
    JSON.stringify([
      'Matching navy blue dial, stainless steel bezel, and stitched brown leather strap.',
      'Identical location (Athletics & Recreation Pavilion) within 45 minutes.',
      'Private caseback engraving confirmed during verification and approved by administrator.',
    ]),
    JSON.stringify({
      imageSimilarity: 98,
      categoryMatch: 100,
      textSimilarity: 95,
      colorCharacteristics: 98,
      timeProximity: 97,
      locationProximity: 99,
      uniqueTraits: 96,
    }),
    'high',
    'approved',
    'Item Returned',
    'Verified via caseback engraving check, approved by review desk, and returned to owner.'
  );

  const walletMatchId = Number(walletMatchRes.lastInsertRowid);
  const laptopMatchId = Number(laptopMatchRes.lastInsertRowid);
  const watchMatchId = Number(watchMatchRes.lastInsertRowid);

  // Verification questions for the 94% Black Wallet match
  const insertVerification = db.prepare(`
    INSERT INTO verifications (
      match_id, claimant_id, questions, answers, ai_evaluation_score, ai_evaluation_notes,
      verification_result, review_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertVerification.run(
    walletMatchId,
    alexId,
    JSON.stringify([
      'What brand name or emblem is embossed on the wallet?',
      'What is the color and material of the interior bill compartment?',
      'What transit pass or non-sensitive card is stored inside the inner sleeve?',
      'Describe any secondary item or receipt tucked inside the wallet.',
    ]),
    JSON.stringify([]),
    null,
    '',
    'pending',
    'pending'
  );

  insertVerification.run(
    laptopMatchId,
    priyaId,
    JSON.stringify([
      'What is the manufacturer brand on the laptop lid?',
      'Where is there a minor scuff or physical mark on the casing?',
      'What image appears on the lock screen wallpaper?',
    ]),
    JSON.stringify([]),
    null,
    '',
    'pending',
    'pending'
  );

  insertVerification.run(
    watchMatchId,
    alexId,
    JSON.stringify([
      'What brand text appears on the watch face?',
      'What initials or year are engraved on the steel caseback?',
    ]),
    JSON.stringify(['Aurora Automatic 100M', 'A.R. 2024']),
    98,
    'Claimant answers match private caseback engraving and dial inscription accurately.',
    'verified',
    'approved'
  );

  // Recovery record for completed watch
  db.prepare(`
    INSERT INTO recoveries (
      match_id, recovery_status, pickup_hub, meeting_details, handover_code,
      confirmed_by_owner, confirmed_by_finder, completed_at
    ) VALUES (?, 'closed', ?, ?, ?, 1, 1, datetime('now', '-2 days'))
  `).run(
    watchMatchId,
    'Athletics Pavilion Front Desk',
    'Handover completed at Athletics Pavilion Front Desk with photo ID check.',
    'FM-8492'
  );

  // Notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, title, message, channel, related_match_id, is_read)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertNotif.run(
    alexId,
    '94% Match Found: Black Leather Wallet',
    'FindMate AI matched your lost Black Leather Wallet with a found report at Innovation Center. Complete ownership verification to proceed.',
    'in_app + email',
    walletMatchId,
    0
  );
  insertNotif.run(
    mayaId,
    'Potential Owner Identified for Found Wallet',
    'Our matching agent identified a 94% match for the black wallet you turned in. Verification is underway—your contact details remain private.',
    'in_app',
    walletMatchId,
    0
  );
  insertNotif.run(
    priyaId,
    '91% Match Found: Silver Ultrabook Laptop',
    'A matching silver laptop was logged at Central Academic Library. Answer the private verification questions to confirm ownership.',
    'in_app + email',
    laptopMatchId,
    0
  );
  insertNotif.run(
    alexId,
    'Recovery Completed: Navy Dial Watch',
    'Your watch handover was confirmed and the case is now closed. Thank you for using FindMate AI.',
    'in_app',
    watchMatchId,
    1
  );

  // Agent workflow timeline events
  const insertEvent = db.prepare(`
    INSERT INTO agent_events (match_id, item_type, item_id, stage, summary)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertEvent.run(walletMatchId, 'lost', lostWalletId, 'Report Submitted', 'Lost report logged for Black Leather Wallet at College Campus.');
  insertEvent.run(walletMatchId, 'lost', lostWalletId, 'AI Analysis', 'Vision model extracted pebble-grain leather, black palette, and corner emblem.');
  insertEvent.run(walletMatchId, 'found', foundWalletId, 'Potential Match Found', 'Agent correlated lost & found reports with 94% multi-signal confidence.');
  insertEvent.run(walletMatchId, null, null, 'Ownership Verification', 'Generated 4 private verification questions without exposing sensitive details.');

  insertEvent.run(watchMatchId, 'lost', lostWatchId, 'Report Submitted', 'Lost watch report logged at Athletics Pavilion.');
  insertEvent.run(watchMatchId, 'found', foundWatchId, 'Potential Match Found', 'Agent calculated 97% confidence score based on dial and location.');
  insertEvent.run(watchMatchId, null, null, 'Ownership Verification', 'Owner verified private caseback engraving.');
  insertEvent.run(watchMatchId, null, null, 'Match Confirmed', 'Administrator approved match after reviewing private evidence.');
  insertEvent.run(watchMatchId, null, null, 'Recovery Arranged', 'Safe pickup scheduled at Athletics Pavilion Front Desk.');
  insertEvent.run(watchMatchId, null, null, 'Item Returned', 'Both owner and pickup desk confirmed handover.');
  insertEvent.run(watchMatchId, null, null, 'Case Closed', 'Recovery case closed cleanly.');
}
