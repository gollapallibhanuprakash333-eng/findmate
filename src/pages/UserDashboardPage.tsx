import { Bell, LayoutDashboard, Package, Plus, SearchCheck, ShieldCheck, Trash2, User as UserIcon } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { FoundItem, LostItem, NotificationItem } from '../types';

interface DashboardMatch {
  id: number;
  confidence_score: number;
  verification_status: string;
  workflow_stage: string;
  lost_name: string;
  found_name: string;
  lost_location: string;
  found_location: string;
  lost_user_id: number;
  found_user_id: number;
  verif_review_status?: string;
  recovery_id?: number;
  recovery_status?: string;
  handover_code?: string;
  pickup_hub?: string;
}

interface DashboardPayload {
  stats: {
    totalLost: number;
    totalFound: number;
    potentialMatches: number;
    verifiedMatches: number;
    pendingVerification: number;
    recoveredItems: number;
  };
  myLost: LostItem[];
  myFound: FoundItem[];
  myMatches: DashboardMatch[];
  notifications: NotificationItem[];
}

export function UserDashboardPage({ navigate }: { navigate: (path: string) => void }) {
  const { user, apiFetch, showToast } = useApp();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [tab, setTab] = useState<'overview' | 'lost' | 'found' | 'matches' | 'verification' | 'history'>('overview');
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<DashboardPayload>('/api/dashboard');
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load dashboard', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch, showToast]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
          <LayoutDashboard className="mx-auto h-8 w-8 text-blue-600" />
          <h1 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
            Sign In to Access Your Dashboard
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Track your lost and found reports, AI match confidence scores, verification requests, and recovery history.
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

  const handleDelete = async (type: 'lost' | 'found', id: number) => {
    try {
      await apiFetch(`/api/${type}/${id}`, { method: 'DELETE' });
      showToast('Report removed.', 'info');
      await loadDashboard();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const sidebarItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'lost', label: 'My Lost Items', icon: Package },
    { id: 'found', label: 'My Found Items', icon: Package },
    { id: 'matches', label: 'AI Suggested Matches', icon: SearchCheck },
    { id: 'verification', label: 'Verification Requests', icon: ShieldCheck },
    { id: 'history', label: 'Recovery History', icon: ShieldCheck },
  ] as const;

  const verificationMatches = (data?.myMatches || []).filter(
    (m) => m.verification_status === 'pending_verification' || m.verification_status === 'awaiting_review'
  );
  const recoveredMatches = (data?.myMatches || []).filter(
    (m) => m.recovery_status === 'returned' || m.recovery_status === 'closed' || m.verification_status === 'approved'
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Sidebar */}
        <aside className="space-y-2 lg:col-span-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {user.full_name}
              </div>
              <div className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</div>
            </div>

            <nav className="mt-3 space-y-1">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="my-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => navigate('/notifications')}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Bell className="h-4 w-4 shrink-0" />
                  <span>Notifications</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/profile')}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <UserIcon className="h-4 w-4 shrink-0" />
                  <span>Profile Settings</span>
                </button>
              </div>
            </nav>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="space-y-6 lg:col-span-9">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                User Recovery Workspace
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live counts and agent workflows synced from your database records.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/report-lost')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Report Lost</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/report-found')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Report Found</span>
              </button>
            </div>
          </div>

          {/* 6 KPI Stat Tiles */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'My Lost', val: data?.stats.totalLost ?? 0 },
              { label: 'My Found', val: data?.stats.totalFound ?? 0 },
              { label: 'AI Matches', val: data?.stats.potentialMatches ?? 0 },
              { label: 'Verified', val: data?.stats.verifiedMatches ?? 0 },
              { label: 'Pending Verif.', val: data?.stats.pendingVerification ?? 0 },
              { label: 'Recovered', val: data?.stats.recoveredItems ?? 0 },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {kpi.val}
                </div>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
              </div>
            ))}
          </div>

          {loading ? (
            <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
          ) : (
            <>
              {(tab === 'overview' || tab === 'matches' || tab === 'verification') && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {tab === 'verification' ? 'Pending Verification Requests' : 'AI Suggested Matches'}
                  </h2>
                  <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                    {(tab === 'verification' ? verificationMatches : data?.myMatches || []).length === 0 ? (
                      <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                        No active matches in this queue yet.
                      </p>
                    ) : (
                      (tab === 'verification' ? verificationMatches : data?.myMatches || []).map((m) => (
                        <div key={m.id} className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center">
                          <div>
                            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                                {m.confidence_score}% match
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{m.workflow_stage}</span>
                            </div>
                            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                              {m.lost_name} ↔ {m.found_name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {m.lost_location} / {m.found_location}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {m.verification_status === 'approved' ? (
                              <button
                                type="button"
                                onClick={() => navigate(`/recovery/${m.id}`)}
                                className="cursor-pointer rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                Recovery Tracker
                              </button>
                            ) : m.lost_user_id === user.id ? (
                              <button
                                type="button"
                                onClick={() => navigate(`/verification/${m.id}`)}
                                className="cursor-pointer rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                              >
                                {m.verif_review_status === 'awaiting_admin' ? 'View Status' : 'Verify Ownership'}
                              </button>
                            ) : (
                              <span className="text-xs font-medium text-slate-500">
                                Claimant verifying
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {(tab === 'overview' || tab === 'lost') && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    My Lost Items
                  </h2>
                  <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                    {(data?.myLost || []).length === 0 ? (
                      <p className="py-6 text-sm text-slate-500">You have not reported any lost items.</p>
                    ) : (
                      data!.myLost.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-4 py-3">
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">{item.item_name}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {item.category} · {item.lost_location} · {item.workflow_stage}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDelete('lost', item.id)}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                            aria-label={`Delete ${item.item_name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {(tab === 'overview' || tab === 'found') && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    My Found Items
                  </h2>
                  <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                    {(data?.myFound || []).length === 0 ? (
                      <p className="py-6 text-sm text-slate-500">You have not reported any found items.</p>
                    ) : (
                      data!.myFound.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-4 py-3">
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">{item.item_name}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {item.category} · {item.found_location} · {item.workflow_stage}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDelete('found', item.id)}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                            aria-label={`Delete ${item.item_name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {tab === 'history' && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Recovery History
                  </h2>
                  <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                    {recoveredMatches.length === 0 ? (
                      <p className="py-6 text-sm text-slate-500">No completed recoveries yet.</p>
                    ) : (
                      recoveredMatches.map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-4 py-3">
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">{m.lost_name}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {m.pickup_hub || 'Supervised Desk'} · Status: {m.recovery_status || m.workflow_stage}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => navigate(`/recovery/${m.id}`)}
                            className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-200"
                          >
                            Open Timeline
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {tab === 'overview' && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      Recent Notifications
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate('/notifications')}
                      className="cursor-pointer text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      View All
                    </button>
                  </div>
                  <div className="mt-3 space-y-2">
                    {(data?.notifications || []).slice(0, 4).map((n) => (
                      <div key={n.id} className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-950">
                        <div className="font-semibold text-slate-900 dark:text-white">{n.title}</div>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">{n.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
