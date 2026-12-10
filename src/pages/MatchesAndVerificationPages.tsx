import { ArrowRight, CheckCircle2, Lock, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { MatchRecord, VerificationRecord } from '../types';

export function AIMatchResultsPage({ navigate }: { navigate: (path: string) => void }) {
  const { user, apiFetch, showToast } = useApp();
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [sweeping, setSweeping] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'mine'>('all');

  const loadMatches = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filterMode === 'mine' && user ? '?mine=true' : '';
      const data = await apiFetch<{ matches: MatchRecord[] }>(`/api/matching/results${qs}`);
      setMatches(data.matches || []);
    } catch {
      showToast('Unable to load AI match results.', 'error');
    } finally {
      setLoading(false);
    }
  }, [filterMode, user, apiFetch, showToast]);

  useEffect(() => {
    void loadMatches();
  }, [loadMatches]);

  const handleRunSweep = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    setSweeping(true);
    try {
      const res = await apiFetch<{ message: string; matchesCreated?: number }>('/api/matching/analyze', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showToast(res.message, 'success');
      await loadMatches();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Matching sweep failed', 'error');
    } finally {
      setSweeping(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-violet-700 dark:text-violet-400">
            Agentic Multi-Signal Correlation
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            AI Match Results
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
            Scores combine image traits, description NLP, category, color, location, and timestamp proximity. Ownership still requires private verification and administrator approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user && (
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
                  filterMode === 'all' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All Matches
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('mine')}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
                  filterMode === 'mine' ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                My Matches
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleRunSweep}
            disabled={sweeping}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${sweeping ? 'animate-spin' : ''}`} />
            <span>{sweeping ? 'Scanning Catalog...' : 'Run AI Match Analysis'}</span>
          </button>
        </div>
      </div>

      <div className="mt-8 space-y-6">
        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
            ))}
          </div>
        ) : matches.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
            <Sparkles className="mx-auto h-8 w-8 text-slate-400" />
            <h3 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
              No matches found in this view
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Submit a lost or found report, or run an AI matching sweep to analyze open reports.
            </p>
          </div>
        ) : (
          matches.map((match) => {
            const breakdownEntries = [
              { label: 'Image Similarity', val: match.score_breakdown?.imageSimilarity ?? 0 },
              { label: 'Category', val: match.score_breakdown?.categoryMatch ?? 0 },
              { label: 'Text NLP', val: match.score_breakdown?.textSimilarity ?? 0 },
              { label: 'Location', val: match.score_breakdown?.locationProximity ?? 0 },
              { label: 'Time Proximity', val: match.score_breakdown?.timeProximity ?? 0 },
            ];

            const isApproved = match.verification_status === 'approved';
            const isRejected = match.verification_status === 'rejected';

            return (
              <article
                key={match.id}
                className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                        Match #{match.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Priority: {match.priority_rank}</span>
                      <span aria-hidden="true">·</span>
                      <span>Stage: {match.workflow_stage}</span>
                    </div>
                    <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
                      {match.lost_item.item_name} ↔ {match.found_item.item_name}
                    </h2>
                  </div>

                  <div className="text-right">
                    <div
                      className={`font-mono text-3xl font-bold tabular-nums ${
                        match.confidence_score >= 85
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      {match.confidence_score}%
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Match Confidence</div>
                  </div>
                </div>

                {/* Lost & Found Side-by-Side Comparison */}
                <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
                    <div className="flex gap-3">
                      {match.lost_item.image_url && (
                        <img
                          src={match.lost_item.image_url}
                          alt={match.lost_item.item_name}
                          referrerPolicy="no-referrer"
                          className="h-20 w-24 shrink-0 rounded-lg object-cover border border-slate-200 dark:border-slate-800"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">Lost Report</div>
                        <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {match.lost_item.item_name}
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                          {match.lost_item.description}
                        </p>
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {match.lost_item.location}
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-3">
                      {match.found_item.image_url && (
                        <img
                          src={match.found_item.image_url}
                          alt={match.found_item.item_name}
                          referrerPolicy="no-referrer"
                          className="h-20 w-24 shrink-0 rounded-lg object-cover border border-slate-200 dark:border-slate-800"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Found Report</div>
                        <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {match.found_item.item_name}
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                          {match.found_item.description}
                        </p>
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {match.found_item.location}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 7-Signal Breakdown */}
                  <div className="space-y-2 border-t border-slate-100 pt-4 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6 dark:border-slate-800">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Smart Match Signal Breakdown
                    </div>
                    {breakdownEntries.map((entry) => (
                      <div key={entry.label} className="space-y-1">
                        <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                          <span>{entry.label}</span>
                          <span className="font-mono tabular-nums">{entry.val}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-blue-600"
                            style={{ width: `${Math.min(100, entry.val)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Smart Match Explanation + Action */}
                <div className="mt-5 flex flex-col justify-between gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:items-center dark:border-slate-800">
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {match.matching_reasons.slice(0, 3).map((reason) => (
                      <li key={reason} className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex items-center gap-2 shrink-0">
                    {isApproved ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/recovery/${match.id}`)}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        <span>Track Recovery</span>
                      </button>
                    ) : isRejected ? (
                      <span className="text-xs font-semibold text-slate-500">Verification Rejected</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => navigate(`/verification/${match.id}`)}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>Verify Ownership</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}

export function OwnershipVerificationPage({
  matchId,
  navigate,
}: {
  matchId?: number;
  navigate: (path: string) => void;
}) {
  const { user, apiFetch, showToast } = useApp();
  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [verification, setVerification] = useState<VerificationRecord | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user || !matchId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    Promise.all([
      apiFetch<{ match: MatchRecord }>(`/api/matching/${matchId}`),
      apiFetch<{ verification: VerificationRecord }>('/api/verification/questions', {
        method: 'POST',
        body: JSON.stringify({ match_id: matchId }),
      }),
    ])
      .then(([mRes, vRes]) => {
        setMatch(mRes.match);
        setVerification(vRes.verification);
        const qCount = vRes.verification.questions.length;
        const existingAns = vRes.verification.answers || [];
        setAnswers(
          Array.from({ length: qCount }, (_, i) => existingAns[i] || '')
        );
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Unable to load verification session', 'error');
      })
      .finally(() => setLoading(false));
  }, [user, matchId, apiFetch, showToast]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
          <Lock className="mx-auto h-8 w-8 text-blue-600" />
          <h1 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
            Sign In for Private Ownership Verification
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Verification questions probe confidential details and are strictly accessible to signed-in claimants.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="mt-6 cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  if (!matchId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Select a Match to Verify Ownership
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Choose any AI-matched item pair from the Match Results page to begin private verification.
        </p>
        <button
          type="button"
          onClick={() => navigate('/matches')}
          className="mt-6 cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          View AI Matches
        </button>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (answers.some((a) => !a.trim())) {
      showToast('Please answer every verification question.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/verification/submit', {
        method: 'POST',
        body: JSON.stringify({ match_id: matchId, answers }),
      });
      showToast(res.message, 'success');
      setVerification((prev) =>
        prev ? { ...prev, answers, review_status: 'awaiting_admin' } : prev
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
          Confidential Ownership Challenge
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
          Ownership Verification
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Questions are generated solely from non-public details. Your answers are never visible to the other party and require administrator approval.
        </p>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      ) : verification && match ? (
        <div className="space-y-6">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Match #{match.id} · {match.lost_item.category}
              </div>
              <div className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-white">
                {match.lost_item.item_name} ↔ {match.found_item.item_name}
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                {match.confidence_score}%
              </div>
              <div className="text-xs text-slate-500">Confidence</div>
            </div>
          </div>

          {verification.review_status === 'approved' ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 dark:border-emerald-900 dark:bg-emerald-950/40">
              <h2 className="font-display text-lg font-bold text-emerald-900 dark:text-emerald-200">
                Ownership Approved by Administrator
              </h2>
              <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-300">
                Proceed to Recovery Tracking to view your safe pickup hub and verification code.
              </p>
              <button
                type="button"
                onClick={() => navigate(`/recovery/${match.id}`)}
                className="mt-4 cursor-pointer rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Open Recovery Tracking
              </button>
            </div>
          ) : verification.review_status === 'awaiting_admin' ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 dark:border-amber-900 dark:bg-amber-950/30">
              <h2 className="font-display text-lg font-bold text-amber-900 dark:text-amber-200">
                Awaiting Administrator Review
              </h2>
              <p className="mt-2 text-sm text-amber-800 dark:text-amber-300">
                Your private responses have been evaluated by the AI agent and securely queued for human confirmation. You will receive an in-app notification once an administrator approves or requests clarification.
              </p>
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="mt-4 cursor-pointer rounded-lg border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200"
              >
                Return to Dashboard
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              {verification.questions.map((question, idx) => (
                <div key={idx}>
                  <label className="block text-sm font-semibold text-slate-900 dark:text-white">
                    {idx + 1}. {question}
                  </label>
                  <input
                    type="text"
                    required
                    value={answers[idx] || ''}
                    onChange={(e) => {
                      const next = [...answers];
                      next[idx] = e.target.value;
                      setAnswers(next);
                    }}
                    placeholder="Enter your private answer..."
                    className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              ))}

              <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Protected by private isolation · Human review mandatory
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit Verification Answers'}
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Unable to load verification challenge for this match.
          </p>
        </div>
      )}
    </div>
  );
}
