import React from 'react';
import { useQuery } from '@tanstack/react-query';
import type { RankBertInfo } from '../types';

const fmt = (v: number | undefined, d = 3) => (typeof v === 'number' ? v.toFixed(d) : '–');

const ROWS: { label: string; key: string }[] = [
  { label: 'NDCG', key: 'ndcg' },
  { label: 'Precision', key: 'precision' },
  { label: 'Recall', key: 'recall' },
  { label: 'MAP', key: 'map' },
  { label: 'Hit rate', key: 'hit_rate' },
];

/**
 * RankBERT metrics dashboard. All numbers come from models/metrics.json, written by
 * ml_pipeline/evaluate_rankbert.py on the held-out test registrations and served via
 * GET /api/rankbert/info.
 */
export default function RankBertInfoPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ['rankbert-info'],
    queryFn: async (): Promise<RankBertInfo> => {
      const res = await fetch('/api/rankbert/info');
      return res.ok ? ((await res.json()) as RankBertInfo) : { online: false };
    },
    refetchInterval: 30_000,
  });

  if (isLoading || !data) return null;

  if (!data.online) {
    return (
      <div className="border border-amber-300 bg-amber-50 rounded-lg p-4 text-xs text-amber-900">
        <span className="font-semibold">RankBERT service is offline.</span> Train it with{' '}
        <code className="font-mono">npm run ml:train</code>, then start it with{' '}
        <code className="font-mono">npm run ml:serve</code>.
      </div>
    );
  }

  const ev = data.evaluation;
  const m = ev?.metrics ?? {};
  const base = data.health?.base_model ?? ev?.model?.base_model ?? 'RankBERT';

  return (
    <div className="border border-slate-200 bg-white rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-bold text-slate-900">
          RankBERT <span className="font-normal text-slate-500">(BERT cross-encoder · {base})</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> online
        </span>
      </div>

      {ev ? (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="py-1 pr-4 font-medium">Metric</th>
                  <th className="py-1 pr-4 font-medium">@5</th>
                  <th className="py-1 pr-4 font-medium">@10</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums text-slate-900">
                {ROWS.map((r) => (
                  <tr key={r.key} className="border-t border-slate-100">
                    <td className="py-1 pr-4 font-sans font-medium">{r.label}</td>
                    <td className="py-1 pr-4">{fmt(m[`${r.key}@5`])}</td>
                    <td className="py-1 pr-4">{fmt(m[`${r.key}@10`])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <span className="rounded border border-slate-200 px-2 py-0.5">MRR <b className="font-mono">{fmt(m['mrr'])}</b></span>
            <span className="rounded border border-slate-200 px-2 py-0.5">AUC <b className="font-mono">{fmt(m['auc'])}</b></span>
            <span className="rounded border border-slate-200 px-2 py-0.5">Coverage@10 <b className="font-mono">{fmt(m['coverage@10'])}</b></span>
          </div>
          <p className="text-[11px] text-slate-500">
            Held-out test: {ev.split?.n_eval_users} students, {ev.split?.test_registrations} unseen registrations
            {ev.latency_ms_per_request ? ` · ${ev.latency_ms_per_request.mean} ms per request` : ''}
            {ev.evaluated_at ? ` · evaluated ${ev.evaluated_at.replace('T', ' ')}` : ''}.
          </p>
        </>
      ) : (
        <p className="text-[11px] text-slate-500">
          No metrics yet - run <code className="font-mono">python ml_pipeline/evaluate_rankbert.py</code>.
        </p>
      )}
    </div>
  );
}
