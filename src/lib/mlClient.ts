import type { CollegeEvent, RankBertInfo, RecommendationItem, UserProfile } from '../types.ts';

/**
 * Client for the Python RankBERT service (ml_pipeline/7_deployment.py).
 *
 * RankBERT is the ONLY recommendation algorithm of this app. There is no TypeScript or
 * other fallback: if the service is down the caller gets an error and the website says so,
 * instead of silently showing results from some other algorithm.
 */

export interface MlRecommendationResponse {
  engine: 'rankbert';
  algorithm: 'rankbert';
  mode: string;
  rankingModel?: string;
  baseType?: string;
  latencyMs?: number;
  historySize?: number;
  totalEvaluated: number;
  recommendations: RecommendationItem[];
}

const DEFAULT_URL = 'http://localhost:5001';
// The first request can be slow (model warm-up), later ones are served from a cache.
const TIMEOUT_MS = Number(process.env.ML_SERVICE_TIMEOUT_MS ?? 60000);

export function getMlServiceUrl(): string {
  return (process.env.ML_SERVICE_URL || DEFAULT_URL).replace(/\/+$/, '');
}

export class RankBertUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RankBertUnavailableError';
  }
}

async function callService(path: string, init?: RequestInit, timeoutMs = TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${getMlServiceUrl()}${path}`, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchRankBertRecommendations(
  student: UserProfile,
  events: CollegeEvent[],
  topN: number,
  registeredEventIds: string[] = []
): Promise<MlRecommendationResponse> {
  try {
    const res = await callService('/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student: { ...student, registeredEventIds }, events, topN }),
    });
    if (!res.ok) throw new Error(`RankBERT service responded ${res.status}`);
    const json = (await res.json()) as MlRecommendationResponse;
    if (!Array.isArray(json.recommendations)) throw new Error('Malformed RankBERT response');
    return json;
  } catch (err) {
    throw new RankBertUnavailableError(
      `Recommendation service unreachable at ${getMlServiceUrl()} (${(err as Error).message}). ` +
        'Start it with `npm run ml:serve` after training with `npm run ml:train`.'
    );
  }
}

/** Health + latest evaluation (models/metrics.json) for the website's model panel. */
export async function fetchRankBertInfo(): Promise<RankBertInfo> {
  try {
    const [h, e] = await Promise.all([
      callService('/health', undefined, 4000),
      callService('/metrics', undefined, 4000),
    ]);
    if (!h.ok) return { online: false };
    return { online: true, health: await h.json(), evaluation: e.ok ? await e.json() : undefined };
  } catch {
    return { online: false };
  }
}
