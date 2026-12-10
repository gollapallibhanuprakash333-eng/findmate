import { GoogleGenAI, Type } from '@google/genai';
import { ITEM_CATEGORIES } from './db.ts';

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY' || key.trim().length < 10) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ImageAnalysisResult {
  detectedCategory: string;
  dominantColors: string[];
  characteristics: string[];
  generatedDescription: string;
  aiSource: 'gemini' | 'fallback';
  aiNotice?: string;
}

export interface MatchAnalysisResult {
  confidenceScore: number;
  reasons: string[];
  breakdown: {
    imageSimilarity: number;
    categoryMatch: number;
    textSimilarity: number;
    colorCharacteristics: number;
    timeProximity: number;
    locationProximity: number;
    uniqueTraits: number;
  };
  priorityRank: 'critical' | 'high' | 'medium' | 'low';
  summary: string;
  aiSource: 'gemini' | 'fallback';
}

export interface VerificationEvaluationResult {
  score: number;
  notes: string;
  recommendedResult: 'needs_human_review' | 'rejected';
  aiSource: 'gemini' | 'fallback';
}

function tokenize(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

function jaccardSimilarity(a: string, b: string): number {
  const setA = new Set(tokenize(a));
  const setB = new Set(tokenize(b));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function heuristicImageAnalysis(filenameHint: string, contextText: string): ImageAnalysisResult {
  const combined = `${filenameHint} ${contextText}`.toLowerCase();
  let detectedCategory = 'Other belongings';
  if (combined.includes('wallet') || combined.includes('purse') || combined.includes('cardholder')) {
    detectedCategory = 'Wallets';
  } else if (combined.includes('laptop') || combined.includes('macbook') || combined.includes('ultrabook')) {
    detectedCategory = 'Laptops';
  } else if (combined.includes('phone') || combined.includes('iphone') || combined.includes('pixel')) {
    detectedCategory = 'Mobile phones';
  } else if (combined.includes('watch') || combined.includes('chrono')) {
    detectedCategory = 'Watches';
  } else if (combined.includes('bag') || combined.includes('backpack') || combined.includes('tote')) {
    detectedCategory = 'Bags';
  } else if (combined.includes('key') || combined.includes('fob')) {
    detectedCategory = 'Keys';
  } else if (combined.includes('book') || combined.includes('notebook')) {
    detectedCategory = 'Books';
  } else if (combined.includes('passport') || combined.includes('id') || combined.includes('document')) {
    detectedCategory = 'Documents';
  } else if (combined.includes('earbud') || combined.includes('headphone') || combined.includes('charger')) {
    detectedCategory = 'Electronics';
  }

  const colorList = ['black', 'silver', 'white', 'navy', 'blue', 'brown', 'gray', 'red', 'green', 'gold'];
  const dominantColors = colorList
    .filter((c) => combined.includes(c))
    .map((c) => c.charAt(0).toUpperCase() + c.slice(1));
  if (dominantColors.length === 0) dominantColors.push('Neutral');

  return {
    detectedCategory,
    dominantColors,
    characteristics: [
      `Category signature: ${detectedCategory}`,
      `Primary finish: ${dominantColors.join(', ')}`,
      'Standard visual inspection completed via fallback analyzer',
    ],
    generatedDescription: `${dominantColors.join(' / ')} ${detectedCategory.toLowerCase()} identified from uploaded image metadata and context.`,
    aiSource: 'fallback',
    aiNotice: 'Analyzed using deterministic fallback analyzer (Gemini API key unavailable or rate-limited).',
  };
}

export async function analyzeItemImage(
  base64Data: string,
  mimeType: string,
  filenameHint = '',
  contextText = ''
): Promise<ImageAnalysisResult> {
  const ai = getGeminiClient();
  if (!ai) {
    return heuristicImageAnalysis(filenameHint, contextText);
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          {
            text:
              `Analyze this lost/found personal belonging image. Choose detectedCategory strictly from: ${ITEM_CATEGORIES.join(', ')}. ` +
              'Extract dominant colors, 3-4 visible characteristics (do NOT invent hidden serial numbers), and write a concise 1-sentence objective description.',
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedCategory: { type: Type.STRING },
            dominantColors: { type: Type.ARRAY, items: { type: Type.STRING } },
            characteristics: { type: Type.ARRAY, items: { type: Type.STRING } },
            generatedDescription: { type: Type.STRING },
          },
          required: ['detectedCategory', 'dominantColors', 'characteristics', 'generatedDescription'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<ImageAnalysisResult>;
    const validCat = ITEM_CATEGORIES.includes(parsed.detectedCategory as (typeof ITEM_CATEGORIES)[number])
      ? (parsed.detectedCategory as string)
      : 'Other belongings';

    return {
      detectedCategory: validCat,
      dominantColors: Array.isArray(parsed.dominantColors) && parsed.dominantColors.length > 0 ? parsed.dominantColors : ['Neutral'],
      characteristics: Array.isArray(parsed.characteristics) ? parsed.characteristics : [],
      generatedDescription: parsed.generatedDescription || 'Personal item photograph analyzed.',
      aiSource: 'gemini',
    };
  } catch (err) {
    console.error('Gemini analyzeItemImage error:', err);
    return heuristicImageAnalysis(filenameHint, contextText);
  }
}

export interface ComparableItem {
  id: number;
  item_name: string;
  category: string;
  description: string;
  ai_image_analysis: string;
  location: string;
  zone_id: string;
  lat: number;
  lng: number;
  date: string;
  private_identifiers: string;
}

export function heuristicMatchScore(lost: ComparableItem, found: ComparableItem): MatchAnalysisResult {
  const categoryMatch = lost.category.toLowerCase() === found.category.toLowerCase() ? 100 : 15;

  const lostText = `${lost.item_name} ${lost.description}`;
  const foundText = `${found.item_name} ${found.description}`;
  const textSimRatio = jaccardSimilarity(lostText, foundText);
  const textSimilarity = Math.min(100, Math.round(textSimRatio * 145 + (categoryMatch === 100 ? 22 : 0)));

  let lostAnalysis: { dominantColors?: string[]; characteristics?: string[]; generatedDescription?: string } = {};
  let foundAnalysis: { dominantColors?: string[]; characteristics?: string[]; generatedDescription?: string } = {};
  try {
    lostAnalysis = JSON.parse(lost.ai_image_analysis || '{}');
    foundAnalysis = JSON.parse(found.ai_image_analysis || '{}');
  } catch {
    // ignore malformed json
  }

  const lostColors = new Set((lostAnalysis.dominantColors || []).map((c) => c.toLowerCase()));
  const foundColors = new Set((foundAnalysis.dominantColors || []).map((c) => c.toLowerCase()));
  let colorOverlap = 0;
  for (const c of lostColors) {
    if (foundColors.has(c)) colorOverlap += 1;
  }
  const colorCharacteristics =
    lostColors.size > 0 && foundColors.size > 0
      ? Math.min(100, Math.round((colorOverlap / Math.max(lostColors.size, foundColors.size)) * 100))
      : Math.round(textSimilarity * 0.85);

  const imageSimText = `${lostAnalysis.generatedDescription || ''} ${(lostAnalysis.characteristics || []).join(' ')}`;
  const foundImgText = `${foundAnalysis.generatedDescription || ''} ${(foundAnalysis.characteristics || []).join(' ')}`;
  const imageSimilarity =
    imageSimText.trim() && foundImgText.trim()
      ? Math.min(100, Math.round(jaccardSimilarity(imageSimText, foundImgText) * 140 + colorCharacteristics * 0.35))
      : Math.round((textSimilarity + colorCharacteristics) / 2);

  const distKm = haversineKm(lost.lat, lost.lng, found.lat, found.lng);
  const sameZone = lost.zone_id === found.zone_id || lost.location.toLowerCase() === found.location.toLowerCase();
  const locationProximity = sameZone ? 97 : Math.max(20, Math.round(100 - distKm * 18));

  const lostTs = Date.parse(lost.date) || Date.now();
  const foundTs = Date.parse(found.date) || Date.now();
  const diffHours = Math.abs(foundTs - lostTs) / (1000 * 60 * 60);
  const timeProximity = diffHours <= 4 ? 96 : diffHours <= 24 ? 88 : diffHours <= 72 ? 74 : Math.max(25, Math.round(80 - diffHours / 12));

  const traitSim = jaccardSimilarity(lost.private_identifiers || lost.description, found.private_identifiers || found.description);
  const uniqueTraits = Math.min(100, Math.round(traitSim * 150 + (categoryMatch === 100 ? 25 : 0)));

  const weighted = Math.round(
    categoryMatch * 0.2 +
      textSimilarity * 0.2 +
      imageSimilarity * 0.16 +
      colorCharacteristics * 0.12 +
      locationProximity * 0.14 +
      timeProximity * 0.1 +
      uniqueTraits * 0.08
  );

  const confidenceScore = Math.max(12, Math.min(99, weighted));
  const reasons: string[] = [];
  if (categoryMatch === 100) reasons.push(`Matching item category (${lost.category}).`);
  if (sameZone || locationProximity >= 85) reasons.push(`Close geographic proximity (${lost.location} / ${found.location}).`);
  if (timeProximity >= 80) reasons.push('Reported within a close timestamp window.');
  if (textSimilarity >= 65 || colorCharacteristics >= 70) reasons.push('Strong description and visual color alignment.');
  if (uniqueTraits >= 60) reasons.push('Private identifying characteristics show overlapping clues.');
  if (reasons.length === 0) reasons.push('Partial overlap across category, visual, or contextual signals.');

  const priorityRank: MatchAnalysisResult['priorityRank'] =
    confidenceScore >= 90 ? 'critical' : confidenceScore >= 75 ? 'high' : confidenceScore >= 55 ? 'medium' : 'low';

  return {
    confidenceScore,
    reasons,
    breakdown: {
      imageSimilarity,
      categoryMatch,
      textSimilarity,
      colorCharacteristics,
      timeProximity,
      locationProximity,
      uniqueTraits,
    },
    priorityRank,
    summary: `Confidence ${confidenceScore}% computed from category, visual traits, description NLP, location, and timestamp proximity.`,
    aiSource: 'fallback',
  };
}

export async function computeMatchWithAI(lost: ComparableItem, found: ComparableItem): Promise<MatchAnalysisResult> {
  const baseline = heuristicMatchScore(lost, found);
  const ai = getGeminiClient();
  if (!ai) {
    return baseline;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        'Evaluate whether these Lost and Found reports refer to the exact same physical belonging. ' +
        'Score each dimension from 0 to 100 and calculate an overall confidenceScore (0-100). ' +
        'Do NOT assume ownership—this is a similarity estimate only.\n\n' +
        `LOST REPORT:\nName: ${lost.item_name}\nCategory: ${lost.category}\nDescription: ${lost.description}\n` +
        `Image Analysis: ${lost.ai_image_analysis}\nLocation: ${lost.location}\nDate: ${lost.date}\nPrivate Clues: ${lost.private_identifiers}\n\n` +
        `FOUND REPORT:\nName: ${found.item_name}\nCategory: ${found.category}\nDescription: ${found.description}\n` +
        `Image Analysis: ${found.ai_image_analysis}\nLocation: ${found.location}\nDate: ${found.date}\nPrivate Clues: ${found.private_identifiers}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            confidenceScore: { type: Type.INTEGER },
            reasons: { type: Type.ARRAY, items: { type: Type.STRING } },
            summary: { type: Type.STRING },
            imageSimilarity: { type: Type.INTEGER },
            categoryMatch: { type: Type.INTEGER },
            textSimilarity: { type: Type.INTEGER },
            colorCharacteristics: { type: Type.INTEGER },
            timeProximity: { type: Type.INTEGER },
            locationProximity: { type: Type.INTEGER },
            uniqueTraits: { type: Type.INTEGER },
          },
          required: ['confidenceScore', 'reasons', 'summary'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      confidenceScore?: number;
      reasons?: string[];
      summary?: string;
      imageSimilarity?: number;
      categoryMatch?: number;
      textSimilarity?: number;
      colorCharacteristics?: number;
      timeProximity?: number;
      locationProximity?: number;
      uniqueTraits?: number;
    };

    const score = Math.max(0, Math.min(100, Number(parsed.confidenceScore ?? baseline.confidenceScore)));
    const priorityRank: MatchAnalysisResult['priorityRank'] =
      score >= 90 ? 'critical' : score >= 75 ? 'high' : score >= 55 ? 'medium' : 'low';

    return {
      confidenceScore: score,
      reasons: Array.isArray(parsed.reasons) && parsed.reasons.length > 0 ? parsed.reasons : baseline.reasons,
      breakdown: {
        imageSimilarity: parsed.imageSimilarity ?? baseline.breakdown.imageSimilarity,
        categoryMatch: parsed.categoryMatch ?? baseline.breakdown.categoryMatch,
        textSimilarity: parsed.textSimilarity ?? baseline.breakdown.textSimilarity,
        colorCharacteristics: parsed.colorCharacteristics ?? baseline.breakdown.colorCharacteristics,
        timeProximity: parsed.timeProximity ?? baseline.breakdown.timeProximity,
        locationProximity: parsed.locationProximity ?? baseline.breakdown.locationProximity,
        uniqueTraits: parsed.uniqueTraits ?? baseline.breakdown.uniqueTraits,
      },
      priorityRank,
      summary: parsed.summary || baseline.summary,
      aiSource: 'gemini',
    };
  } catch (err) {
    console.error('Gemini computeMatchWithAI error:', err);
    return baseline;
  }
}

export async function generateVerificationQuestions(
  lost: ComparableItem,
  found: ComparableItem
): Promise<{ questions: string[]; aiSource: 'gemini' | 'fallback' }> {
  const fallbackQuestions = [
    `What specific brand name, label, or emblem is on this ${lost.category.toLowerCase()}?`,
    'Can you describe an unadvertised physical mark, scratch, or interior color detail?',
    'What personal item, accessory, wallpaper, or non-sensitive content was inside or attached to it?',
    'Approximately what exact landmark or room within the zone did you last have it?',
  ];

  const ai = getGeminiClient();
  if (!ai) {
    return { questions: fallbackQuestions, aiSource: 'fallback' };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        'Generate 4 ownership verification questions to test whether a claimant truly owns this item. ' +
        'CRITICAL SECURITY RULE: Never reveal or hint at the answer in the question! Questions must probe private details ' +
        'like brand, interior color, scratches, stored contents, or engravings without leaking them.\n\n' +
        `Category: ${found.category}\nPublic Found Description: ${found.description}\nPrivate Finder Clues: ${found.private_identifiers}\nPrivate Owner Clues: ${lost.private_identifiers}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['questions'],
        },
      },
    });
    const parsed = JSON.parse((response.text ?? '{}').trim()) as { questions?: string[] };
    if (Array.isArray(parsed.questions) && parsed.questions.length >= 2) {
      return { questions: parsed.questions.slice(0, 4), aiSource: 'gemini' };
    }
    return { questions: fallbackQuestions, aiSource: 'fallback' };
  } catch (err) {
    console.error('Gemini generateVerificationQuestions error:', err);
    return { questions: fallbackQuestions, aiSource: 'fallback' };
  }
}

export async function evaluateVerificationAnswers(
  questions: string[],
  answers: string[],
  privateFoundClues: string,
  privateLostClues: string
): Promise<VerificationEvaluationResult> {
  const joinedAnswers = answers.join(' ').trim();
  const reference = `${privateFoundClues} ${privateLostClues}`.trim();
  const sim = jaccardSimilarity(joinedAnswers, reference);
  const nonEmptyCount = answers.filter((a) => a.trim().length >= 2).length;
  const fallbackScore = Math.min(96, Math.max(18, Math.round(sim * 165 + nonEmptyCount * 10)));

  const ai = getGeminiClient();
  if (!ai) {
    return {
      score: fallbackScore,
      notes: `Fallback semantic evaluation scored ${fallbackScore}% against private reference attributes. Human administrator review required before approval.`,
      recommendedResult: fallbackScore >= 50 ? 'needs_human_review' : 'rejected',
      aiSource: 'fallback',
    };
  }

  try {
    const qaText = questions.map((q, i) => `Q${i + 1}: ${q}\nA${i + 1}: ${answers[i] || '(No answer)'}`).join('\n\n');
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        'Compare the claimant answers against the private reference details stored on file. ' +
        'Score accuracy 0-100 and write an objective summary for the human administrator. Never auto-approve ownership.\n\n' +
        `PRIVATE REFERENCE (FOUNDER): ${privateFoundClues}\nPRIVATE REFERENCE (LOST REPORT): ${privateLostClues}\n\nCLAIMANT ANSWERS:\n${qaText}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.INTEGER },
            notes: { type: Type.STRING },
          },
          required: ['score', 'notes'],
        },
      },
    });
    const parsed = JSON.parse((response.text ?? '{}').trim()) as { score?: number; notes?: string };
    const score = Math.max(0, Math.min(100, Number(parsed.score ?? fallbackScore)));
    return {
      score,
      notes: parsed.notes || 'Evaluated against private report details; queued for administrator review.',
      recommendedResult: score >= 45 ? 'needs_human_review' : 'rejected',
      aiSource: 'gemini',
    };
  } catch (err) {
    console.error('Gemini evaluateVerificationAnswers error:', err);
    return {
      score: fallbackScore,
      notes: `Fallback semantic evaluation scored ${fallbackScore}% against private reference attributes. Human administrator review required.`,
      recommendedResult: fallbackScore >= 50 ? 'needs_human_review' : 'rejected',
      aiSource: 'fallback',
    };
  }
}

export async function naturalLanguageSearchRank(
  query: string,
  items: Array<{ id: number; item_name: string; category: string; description: string; location: string }>
): Promise<{ rankedIds: number[]; explanation: string; aiSource: 'gemini' | 'fallback' }> {
  const scored = items
    .map((item) => {
      const hay = `${item.item_name} ${item.category} ${item.description} ${item.location}`;
      const sim = jaccardSimilarity(query, hay);
      const exactSub = hay.toLowerCase().includes(query.toLowerCase()) ? 0.5 : 0;
      return { id: item.id, score: sim + exactSub };
    })
    .filter((x) => x.score > 0.05)
    .sort((a, b) => b.score - a.score);

  const fallbackIds = scored.map((s) => s.id);
  const ai = getGeminiClient();
  if (!ai || items.length === 0) {
    return {
      rankedIds: fallbackIds,
      explanation: fallbackIds.length > 0 ? 'Matched using keyword and category relevance.' : 'No matching reports found for your query.',
      aiSource: 'fallback',
    };
  }

  try {
    const catalog = items
      .slice(0, 40)
      .map((i) => `ID:${i.id} | ${i.item_name} | ${i.category} | ${i.location} | ${i.description}`)
      .join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents:
        `Rank the item IDs that best match this natural-language user search query: "${query}".\n` +
        `Return only relevant IDs ordered best-first.\n\nCATALOG:\n${catalog}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            rankedIds: { type: Type.ARRAY, items: { type: Type.INTEGER } },
            explanation: { type: Type.STRING },
          },
          required: ['rankedIds', 'explanation'],
        },
      },
    });
    const parsed = JSON.parse((response.text ?? '{}').trim()) as { rankedIds?: number[]; explanation?: string };
    const validIds = new Set(items.map((i) => i.id));
    const filtered = (parsed.rankedIds || []).filter((id) => validIds.has(id));
    return {
      rankedIds: filtered,
      explanation: parsed.explanation || 'Ranked using Gemini natural-language search.',
      aiSource: 'gemini',
    };
  } catch (err) {
    console.error('Gemini naturalLanguageSearchRank error:', err);
    return {
      rankedIds: fallbackIds,
      explanation: 'Matched using keyword fallback search.',
      aiSource: 'fallback',
    };
  }
}

export async function chatAssistantReply(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; text: string }>,
  language: 'en' | 'te'
): Promise<{ reply: string; aiSource: 'gemini' | 'fallback' }> {
  const ai = getGeminiClient();
  const langInstruction =
    language === 'te'
      ? 'Respond politely in clear Telugu (తెలుగు) with helpful English item terms in parentheses when helpful.'
      : 'Respond concisely and helpfully in clear English.';

  if (!ai) {
    const fallback =
      language === 'te'
        ? 'నమస్కారం! FindMate AI సహాయకుడిని. పోయిన లేదా దొరికిన వస్తువును రిపోర్ట్ చేయడానికి "Report Lost" లేదా "Report Found" పేజీని ఉపయోగించండి. AI మ్యాచ్ కనుగొన్న తర్వాత, ప్రైవేట్ యాజమాన్య ధృవీకరణ ప్రశ్నలకు సమాధానం ఇచ్చి, అడ్మిన్ ఆమోదం తర్వాత సేఫ్ పికప్ డెస్క్ వద్ద వస్తువును పొందవచ్చు.'
        : 'Welcome to FindMate AI! You can report a lost or found item with photos and location zones. Once our matching engine finds a potential match, complete the private ownership verification questions—an administrator will review and confirm before a safe pickup code is issued.';
    return { reply: fallback, aiSource: 'fallback' };
  }

  try {
    const transcript = history
      .slice(-6)
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
      .join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `${transcript ? transcript + '\n' : ''}User: ${message}`,
      config: {
        systemInstruction:
          'You are the FindMate AI Recovery Assistant. Help users report lost/found belongings, explain how AI multi-signal matching and confidence scores work, emphasize that AI scores never auto-approve ownership without private verification + administrator confirmation, and recommend safe campus/public hub pickups. ' +
          langInstruction,
      },
    });
    return {
      reply: (response.text ?? '').trim() || 'How can I help with your lost or found report today?',
      aiSource: 'gemini',
    };
  } catch (err) {
    console.error('Gemini chatAssistantReply error:', err);
    return {
      reply:
        language === 'te'
          ? 'క్షమించండి, ప్రస్తుతం AI సేవ అందుబాటులో లేదు. మీరు నేరుగా Report Lost / Report Found ఫారమ్‌ల ద్వారా రిపోర్ట్ చేయవచ్చు.'
          : 'Our AI assistant is temporarily busy. You can submit reports directly via Report Lost or Report Found, and our matching engine will process them automatically.',
      aiSource: 'fallback',
    };
  }
}
