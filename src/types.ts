export type Language = 'en' | 'te';
export type ThemeMode = 'light' | 'dark';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: 'user' | 'admin';
  phone: string;
  preferred_language: Language;
  false_claim_strikes: number;
  is_suspended: number;
  created_at: string;
}

export interface ImageAnalysis {
  detectedCategory?: string;
  dominantColors?: string[];
  characteristics?: string[];
  generatedDescription?: string;
  aiSource?: 'gemini' | 'fallback';
  aiNotice?: string;
}

export interface LostItem {
  id: number;
  user_id: number;
  reporter_name: string;
  item_name: string;
  category: string;
  description: string;
  image_url: string;
  ai_image_analysis: ImageAnalysis;
  lost_location: string;
  zone_id: string;
  lat: number;
  lng: number;
  lost_date: string;
  private_identifiers?: string;
  contact_info?: string;
  has_private_clues: boolean;
  status: string;
  workflow_stage: string;
  duplicate_of_id: number | null;
  is_flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface FoundItem {
  id: number;
  user_id: number;
  reporter_name: string;
  item_name: string;
  category: string;
  description: string;
  image_url: string;
  ai_image_analysis: ImageAnalysis;
  found_location: string;
  zone_id: string;
  lat: number;
  lng: number;
  found_date: string;
  additional_observations: string;
  private_identifiers?: string;
  has_private_clues: boolean;
  status: string;
  workflow_stage: string;
  duplicate_of_id: number | null;
  is_flagged: boolean;
  flag_reason: string;
  created_at: string;
}

export interface ScoreBreakdown {
  imageSimilarity?: number;
  categoryMatch?: number;
  textSimilarity?: number;
  colorCharacteristics?: number;
  timeProximity?: number;
  locationProximity?: number;
  uniqueTraits?: number;
}

export interface MatchRecord {
  id: number;
  lost_item_id: number;
  found_item_id: number;
  confidence_score: number;
  matching_reasons: string[];
  score_breakdown: ScoreBreakdown;
  priority_rank: 'critical' | 'high' | 'medium' | 'low';
  verification_status: 'pending_verification' | 'awaiting_review' | 'approved' | 'rejected' | 'disputed';
  workflow_stage: string;
  ai_agent_summary: string;
  created_at: string;
  lost_item: {
    id: number;
    user_id: number;
    owner_name: string;
    item_name: string;
    category: string;
    description: string;
    image_url: string;
    location: string;
    zone_id?: string;
    date: string;
  };
  found_item: {
    id: number;
    user_id: number;
    reporter_name: string;
    item_name: string;
    category: string;
    description: string;
    image_url: string;
    location: string;
    zone_id?: string;
    date: string;
  };
  recovery?: {
    id: number;
    status: string;
    pickup_hub: string;
  } | null;
}

export interface VerificationRecord {
  id: number;
  match_id: number;
  claimant_id: number;
  questions: string[];
  answers: string[];
  verification_result: string;
  review_status: string;
  ai_evaluation_score?: number;
  ai_evaluation_notes?: string;
  created_at?: string;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  title: string;
  message: string;
  channel: string;
  related_match_id: number | null;
  is_read: number;
  created_at: string;
}

export interface RecoveryRecord {
  id: number;
  match_id: number;
  recovery_status: string;
  pickup_hub: string;
  meeting_details: string;
  handover_code: string;
  confirmed_by_owner: number;
  confirmed_by_finder: number;
  completed_at: string | null;
  created_at: string;
}

export interface AgentEvent {
  id: number;
  match_id: number | null;
  item_type: string | null;
  item_id: number | null;
  stage: string;
  summary: string;
  created_at: string;
}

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

export interface PlatformStats {
  totalLost: number;
  totalFound: number;
  totalMatches: number;
  totalRecovered: number;
  categories: string[];
  zones: CampusZone[];
}
