import { AlertTriangle, CheckCircle2, Flag, ShieldCheck, UserX, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { User } from '../types';

interface AdminReviewItem {
  id: number;
  confidence_score: number;
  priority_rank: string;
  verification_status: string;
  workflow_stage: string;
  lost_name: string;
  lost_category: string;
  lost_description: string;
  lost_private: string;
  lost_location: string;
  owner_name: string;
  owner_email: string;
  owner_strikes: number;
  found_name: string;
  found_description: string;
  found_private: string;
  found_location: string;
  finder_name: string;
  finder_email: string;
  questions: string[];
  answers: string[];
  ai_evaluation_score: number | null;
  ai_evaluation_notes: string;
  review_status: string | null;
  matching_reasons: string[];
}

interface AdminDashboardPayload {
  metrics: {
    totalUsers: number;
    totalLost: number;
    totalFound: number;
    totalMatches: number;
    pendingVerifications: number;
    completedRecoveries: number;
    flaggedCount: number;
  };
  reviewQueue: AdminReviewItem[];
}

export function AdminDashboardPage({ navigate }: { navigate: (path: string) => void }) {
  const { user, apiFetch, showToast } = useApp();
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [reports, setReports] = useState<{ lost: Array<Record<string, unknown>>; found: Array<Record<string, unknown>> } | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [tab, setTab] = useState<'queue' | 'reports' | 'users'>('queue');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    if (!user || user.role !== 'admin') {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [dash, rep, usr] = await Promise.all([
        apiFetch<AdminDashboardPayload>('/api/admin/dashboard'),
        apiFetch<{ lost: Array<Record<string, unknown>>; found: Array<Record<string, unknown>> }>('/api/admin/reports'),
        apiFetch<{ users: User[] }>('/api/admin/users'),
      ]);
      setData(dash);
      setReports(rep);
      setUsers(usr.users || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load admin console', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
          <ShieldCheck className="mx-auto h-8 w-8 text-blue-600" />
          <h1 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
            Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Reviewing private verification evidence, approving matches, and moderating suspicious reports requires an Administrator session.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="mt-6 cursor-pointer rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-blue-600"
          >
            Go to Admin Sign-In / First-Run Claim
          </button>
        </div>
      </div>
    );
  }

  const handleApprove = async (matchId: number) => {
    try {
      const res = await apiFetch<{ message: string; handover_code: string }>(`/api/admin/matches/${matchId}/approve`, {
        method: 'POST',
      });
      showToast(`${res.message} Code: ${res.handover_code}`, 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Approval failed', 'error');
    }
  };

  const handleReject = async (matchId: number, markSuspicious: boolean) => {
    try {
      await apiFetch(`/api/admin/matches/${matchId}/reject`, {
        method: 'POST',
        body: JSON.stringify({
          markSuspicious,
          reason: markSuspicious
            ? 'Claim answers contradicted private item identifiers.'
            : 'Insufficient proof provided.',
        }),
      });
      showToast(markSuspicious ? 'Match rejected & false-claim strike recorded.' : 'Match rejected.', 'info');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Rejection failed', 'error');
    }
  };

  const handleFlagToggle = async (type: 'lost' | 'found', id: number, flagged: boolean) => {
    try {
      await apiFetch(`/api/admin/items/${type}/${id}/flag`, {
        method: 'PUT',
        body: JSON.stringify({ flagged: !flagged, reason: !flagged ? 'Flagged for manual review' : '' }),
      });
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Flag update failed', 'error');
    }
  };

  const handleSuspendToggle = async (u: User) => {
    try {
      await apiFetch(`/api/admin/users/${u.id}/suspend`, {
        method: 'PUT',
        body: JSON.stringify({ suspended: !u.is_suspended }),
      });
      showToast(u.is_suspended ? 'User reinstated.' : 'User suspended.', 'info');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">Governance &amp; Fraud Prevention</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
            Administrator Console
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Verify private ownership answers against confidential clues before authorizing item release.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
          {[
            { id: 'queue', label: 'Match Review Queue' },
            { id: 'reports', label: 'All Reports' },
            { id: 'users', label: 'Users & Fraud Strikes' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as 'queue' | 'reports' | 'users')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Metrics */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
        {[
          { label: 'Users', val: data?.metrics.totalUsers ?? 0 },
          { label: 'Lost Reports', val: data?.metrics.totalLost ?? 0 },
          { label: 'Found Reports', val: data?.metrics.totalFound ?? 0 },
          { label: 'AI Matches', val: data?.metrics.totalMatches ?? 0 },
          { label: 'Pending Review', val: data?.metrics.pendingVerifications ?? 0 },
          { label: 'Recoveries', val: data?.metrics.completedRecoveries ?? 0 },
          { label: 'Flagged', val: data?.metrics.flaggedCount ?? 0 },
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{m.val}</div>
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{m.label}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="mt-8 h-64 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      ) : (
        <div className="mt-8">
          {tab === 'queue' && (
            <div className="space-y-6">
              {(data?.reviewQueue || []).map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold tabular-nums">Match #{item.id}</span>
                        <span aria-hidden="true">·</span>
                        <span>Priority: {item.priority_rank}</span>
                        <span aria-hidden="true">·</span>
                        <span>Status: {item.verification_status}</span>
                        {item.owner_strikes > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-red-600">
                              Owner Strikes: {item.owner_strikes}
                            </span>
                          </>
                        )}
                      </div>
                      <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
                        {item.lost_name} ↔ {item.found_name}
                      </h2>
                    </div>

                    <div className="text-right">
                      <div className="font-mono text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                        {item.confidence_score}%
                      </div>
                      <div className="text-xs text-slate-500">Match Confidence</div>
                    </div>
                  </div>

                  {/* Confidential Private Evidence Comparison (Admin Only) */}
                  <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Lost Report Private Clues ({item.owner_name})
                      </div>
                      <p className="mt-1.5 text-slate-700 dark:text-slate-300">{item.lost_private}</p>
                      <div className="mt-2 text-slate-500">{item.lost_location}</div>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Found Report Private Clues ({item.finder_name})
                      </div>
                      <p className="mt-1.5 text-slate-700 dark:text-slate-300">{item.found_private}</p>
                      <div className="mt-2 text-slate-500">{item.found_location}</div>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950">
                      <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                        <span>Claimant Verification Answers</span>
                        {item.ai_evaluation_score !== null && (
                          <span className="font-mono tabular-nums text-violet-700 dark:text-violet-400">
                            AI Eval: {item.ai_evaluation_score}%
                          </span>
                        )}
                      </div>
                      {item.answers && item.answers.length > 0 ? (
                        <ul className="mt-2 space-y-1.5 text-slate-700 dark:text-slate-300">
                          {item.questions.map((q, i) => (
                            <li key={i}>
                              <span className="text-slate-500">Q{i + 1}:</span> {item.answers[i] || '—'}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-slate-500">Claimant has not submitted answers yet.</p>
                      )}
                      {item.ai_evaluation_notes && (
                        <p className="mt-2 border-t border-slate-200 pt-2 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                          {item.ai_evaluation_notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Admin Decision Buttons */}
                  <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                    {item.verification_status === 'approved' ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/recovery/${item.id}`)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>View Approved Recovery</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleReject(item.id, false)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Reject Claim</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReject(item.id, true)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Reject &amp; Add Strike</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApprove(item.id)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Approve Match &amp; Issue Pickup Code</span>
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {tab === 'reports' && reports && (
            <div className="space-y-6">
              {[
                { title: 'Lost Item Reports', type: 'lost' as const, list: reports.lost },
                { title: 'Found Item Reports', type: 'found' as const, list: reports.found },
              ].map((section) => (
                <div
                  key={section.type}
                  className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {section.title}
                    </h2>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                      <tr>
                        <th className="px-4 py-3">ID</th>
                        <th className="px-4 py-3">Item</th>
                        <th className="px-4 py-3">Reporter</th>
                        <th className="px-4 py-3">Stage</th>
                        <th className="px-4 py-3">Flagged</th>
                        <th className="px-4 py-3 text-right">Moderation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {section.list.map((row) => {
                        const flagged = Boolean(row.is_flagged);
                        return (
                          <tr key={String(row.id)}>
                            <td className="px-4 py-3 font-mono tabular-nums">#{String(row.id)}</td>
                            <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                              {String(row.item_name)}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                              {String(row.reporter_name)}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                              {String(row.workflow_stage)}
                            </td>
                            <td className="px-4 py-3">
                              {flagged ? (
                                <span className="font-semibold text-red-600">Flagged</span>
                              ) : (
                                <span className="text-slate-500">Clean</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleFlagToggle(section.type, Number(row.id), flagged)}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                              >
                                <Flag className="h-3 w-3" />
                                <span>{flagged ? 'Clear Flag' : 'Flag Suspicious'}</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}

          {tab === 'users' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">False Claim Strikes</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{u.full_name}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{u.email}</td>
                      <td className="px-4 py-3">{u.role}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{u.false_claim_strikes}</td>
                      <td className="px-4 py-3">
                        {u.is_suspended ? (
                          <span className="font-semibold text-red-600">Suspended</span>
                        ) : (
                          <span className="font-semibold text-emerald-600">Active</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {u.role !== 'admin' && (
                          <button
                            type="button"
                            onClick={() => handleSuspendToggle(u)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                          >
                            <UserX className="h-3 w-3" />
                            <span>{u.is_suspended ? 'Reinstate' : 'Suspend'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
