import React from 'react';
import type { RecommendationScoreBreakdown } from '../types';

/**
 * Shows matched interests/skills behind a recommendation (no internal engine names exposed).
 */
export default function RankBertBreakdown({ score }: { score: RecommendationScoreBreakdown }) {
  const hasMatches = score.matchedInterests.length > 0 || score.matchedSkills.length > 0;
  if (!hasMatches) return null;

  return (
    <div className="pt-1 space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {score.matchedInterests.map((m) => (
          <span key={`i-${m}`} className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] text-blue-800">
            interest: {m}
          </span>
        ))}
        {score.matchedSkills.map((m) => (
          <span key={`s-${m}`} className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800">
            skill: {m}
          </span>
        ))}
      </div>
    </div>
  );
}
