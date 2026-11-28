export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationType = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export type UserRole = 'student' | 'organizer' | 'admin';

export type EventCategory =
  | 'AI/ML'
  | 'Web Dev'
  | 'Cyber Security'
  | 'Cultural'
  | 'Robotics'
  | 'Design';

export type ModerationStatus = 'pending' | 'approved' | 'rejected';

export type RegistrationStatus = 'registered' | 'attended' | 'cancelled';

export type PaymentStatus = 'paid' | 'free';

export type InteractionType = 'view' | 'click' | 'register' | 'feedback';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  role: UserRole;
  organizerVerified?: boolean;
  college: string;
  branch: string;
  year: number;
  cgpa: number;
  interests: string[];
  skills: string[];
  pastEvents: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CollegeEvent {
  eventId: string;
  title: string;
  description: string;
  category: EventCategory;
  tags: string[];
  organizerId: string;
  organizerName: string;
  college: string;
  date: string;
  venue: string;
  eligibilityBranches: string[];
  eligibilityYears: number[];
  cgpaMin: number;
  registrationFee: number;
  deadline: string;
  rules: string;
  moderationStatus: ModerationStatus;
  registeredCount: number;
  bannerUrl?: string;
  upiId?: string;
  imageKey?: 'hackathon' | 'robotics' | 'cultural';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EventRegistration {
  registrationId: string;
  userId: string;
  userEmail: string;
  userName: string;
  userPhone?: string;
  userBranch: string;
  userCollege: string;
  userYear?: number;
  userCgpa?: number;
  eventId: string;
  eventTitle: string;
  eventCategory: EventCategory;
  organizerId: string;
  status: RegistrationStatus;
  amountPaid?: number;
  paymentStatus?: PaymentStatus;
  transactionId?: string;
  registeredAt?: unknown;
  updatedAt?: unknown;
}

export interface UserInteraction {
  interactionId: string;
  userId: string;
  eventId: string;
  type: InteractionType;
  timestamp?: unknown;
}

export interface RecommendationScoreBreakdown {
  // RankBERT (BERT cross-encoder) output for this student-event pair
  finalScore: number; // 0.0 to 1.0 - sigmoid(RankBERT logit); the "Profile Match" shown on the website
  rankBertScore: number; // raw RankBERT logit (ranking is sorted by this)
  rank?: number; // 1-based position in the returned list
  // Text-overlap explanations (display only - they never influence the ranking)
  matchedInterests: string[];
  matchedSkills: string[];
  extractedKeywords: string[];
}

export interface RecommendationItem {
  event: CollegeEvent;
  score: RecommendationScoreBreakdown;
  primaryReason: string;
  secondaryReasons: string[];
  isEligible: boolean;
  ineligibilityReason?: string;
}

export interface HomepageSectionVisibility {
  starlitArena: boolean; // Starlit Arena Guest Performances (default: false)
  innovationEcosystem: boolean; // Innovation Ecosystem & Sponsors (default: false)
  entryPasses: boolean; // Entry Passes & Fest Tickets (default: false)
}

export const DEFAULT_SECTION_VISIBILITY: HomepageSectionVisibility = {
  starlitArena: false,
  innovationEcosystem: false,
  entryPasses: false,
};


/** Response of POST /api/recommendations (always produced by the Python RankBERT service). */
export interface RankBertRecommendationResponse {
  studentUid: string;
  engine: 'rankbert';
  algorithm: 'rankbert';
  mode: string;
  rankingModel?: string;
  baseType?: string;
  latencyMs?: number;
  totalEvaluated: number;
  historySize?: number;
  recommendations: RecommendationItem[];
}

/** Response of GET /api/rankbert/info (health + latest evaluation of the RankBERT service). */
export interface RankBertInfo {
  online: boolean;
  health?: {
    base_model?: string;
    base_type?: string;
    pretrained?: boolean;
    best_epoch?: number;
    trained_at?: string;
    device?: string;
  };
  evaluation?: {
    model?: { base_model?: string; base_type?: string; n_params?: number };
    split?: { train_registrations: number; test_registrations: number; n_events: number; n_eval_users: number };
    metrics?: Record<string, number>;
    random_ranking_reference?: Record<string, number>;
    latency_ms_per_request?: { mean: number; p95: number };
    evaluated_at?: string;
    note?: string;
  };
}
