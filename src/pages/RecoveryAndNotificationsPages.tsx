import { Bell, Check, CheckCircle2, Clock, MapPin, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { AgentEvent, Language, NotificationItem, RecoveryRecord, User } from '../types';

const PIPELINE_STAGES = [
  'Report Submitted',
  'AI Analysis',
  'Potential Match Found',
  'Ownership Verification',
  'Awaiting Review',
  'Match Confirmed',
  'Recovery Arranged',
  'Item Returned',
  'Case Closed',
];

export function RecoveryTrackingPage({
  matchId,
  navigate,
}: {
  matchId?: number;
  navigate: (path: string) => void;
}) {
  const { user, stats, apiFetch, showToast } = useApp();
  const [recovery, setRecovery] = useState<RecoveryRecord | null>(null);
  const [matchInfo, setMatchInfo] = useState<Record<string, unknown> | null>(null);
  const [timeline, setTimeline] = useState<AgentEvent[]>([]);
  const [pickupHub, setPickupHub] = useState('');
  const [meetingDetails, setMeetingDetails] = useState('');
  const [loading, setLoading] = useState(true);

  const loadRecovery = useCallback(async () => {
    if (!user || !matchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{
        recovery: RecoveryRecord;
        match: Record<string, unknown>;
        timeline: AgentEvent[];
      }>(`/api/recovery/${matchId}`);
      setRecovery(res.recovery);
      setMatchInfo(res.match);
      setTimeline(res.timeline || []);
      setPickupHub(res.recovery.pickup_hub);
      setMeetingDetails(res.recovery.meeting_details);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Recovery details not available yet.', 'info');
    } finally {
      setLoading(false);
    }
  }, [user, matchId, apiFetch, showToast]);

  useEffect(() => {
    void loadRecovery();
  }, [loadRecovery]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Sign In to Track Recovery
        </h1>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-4 cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign In
        </button>
      </div>
    );
  }

  if (!matchId) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Recovery Tracking
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Open an approved match from your Dashboard or Match Results to track its handover progress.
        </p>
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="mt-5 cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Go to Dashboard
        </button>
      </div>
    );
  }

  const currentStage = String(matchInfo?.workflow_stage || 'Recovery Arranged');
  const currentStageIdx = PIPELINE_STAGES.indexOf(currentStage);

  const handleAction = async (action: 'owner_confirm' | 'finder_confirm' | 'update_details' | 'close_case') => {
    if (!recovery) return;
    try {
      await apiFetch(`/api/recovery/${recovery.id}/status`, {
        method: 'PUT',
        body: JSON.stringify({
          action,
          pickup_hub: pickupHub,
          meeting_details: meetingDetails,
        }),
      });
      showToast('Recovery status updated.', 'success');
      await loadRecovery();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            Nine-Stage Agentic Recovery Pipeline
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
            Recovery Progress Tracker
          </h1>
          {matchInfo && (
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Item: <strong className="text-slate-900 dark:text-white">{String(matchInfo.item_name)}</strong> · Match #{matchId}
            </p>
          )}
        </div>
        {recovery && (
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-right dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Handover Code</div>
            <div className="font-mono text-xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
              {recovery.handover_code}
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      ) : recovery ? (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* 9-Stage Visual Progress */}
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Workflow Milestones
              </h2>
              <ol className="mt-5 space-y-3">
                {PIPELINE_STAGES.map((stage, idx) => {
                  const completed = idx <= currentStageIdx;
                  const active = idx === currentStageIdx;
                  return (
                    <li key={stage} className="flex items-center gap-3 text-sm">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-mono ${
                          completed
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-300 text-slate-400 dark:border-slate-700'
                        }`}
                      >
                        {completed ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                      </span>
                      <span
                        className={
                          active
                            ? 'font-semibold text-blue-600 dark:text-blue-400'
                            : completed
                            ? 'font-medium text-slate-900 dark:text-white'
                            : 'text-slate-400 dark:text-slate-500'
                        }
                      >
                        {stage}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>

            {/* Agent Event Log */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Agent Recovery Timeline
              </h2>
              <div className="mt-4 space-y-3">
                {timeline.map((ev) => (
                  <div
                    key={ev.id}
                    className="border-b border-slate-100 pb-3 text-xs last:border-0 last:pb-0 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                      <span>{ev.stage}</span>
                      <span className="font-mono text-slate-400">{ev.created_at}</span>
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">{ev.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Safe Pickup Hub & Confirmation */}
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                <MapPin className="h-4 w-4 text-blue-600" />
                <span>Safe Pickup Arrangement</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Supervised Pickup Hub
                </label>
                <select
                  value={pickupHub}
                  onChange={(e) => setPickupHub(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {(stats?.zones || []).map((z) => (
                    <option key={z.id} value={z.hubName}>
                      {z.hubName}
                    </option>
                  ))}
                  <option value={recovery.pickup_hub}>{recovery.pickup_hub}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Meeting Notes &amp; Desk Instructions
                </label>
                <textarea
                  rows={3}
                  value={meetingDetails}
                  onChange={(e) => setMeetingDetails(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <button
                type="button"
                onClick={() => handleAction('update_details')}
                className="w-full cursor-pointer rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Save Pickup Schedule
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Dual Handover Confirmation</span>
              </div>

              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-between">
                  <span>Owner Received Item:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {recovery.confirmed_by_owner ? 'Confirmed' : 'Pending'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Finder / Desk Handed Over:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {recovery.confirmed_by_finder ? 'Confirmed' : 'Pending'}
                  </span>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                {!recovery.confirmed_by_owner &&
                  (user.id === matchInfo?.lost_user_id || user.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => handleAction('owner_confirm')}
                      className="w-full cursor-pointer rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Confirm Item Received (Owner)
                    </button>
                  )}
                {!recovery.confirmed_by_finder &&
                  (user.id === matchInfo?.found_user_id || user.role === 'admin') && (
                    <button
                      type="button"
                      onClick={() => handleAction('finder_confirm')}
                      className="w-full cursor-pointer rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Confirm Handover Completed (Finder)
                    </button>
                  )}
                {user.role === 'admin' && recovery.recovery_status !== 'closed' && (
                  <button
                    type="button"
                    onClick={() => handleAction('close_case')}
                    className="w-full cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    Mark Case Closed (Admin)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <Clock className="mx-auto h-8 w-8 text-amber-500" />
          <h2 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">
            Recovery Pending Administrator Confirmation
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Pickup hub scheduling unlocks automatically once an administrator approves ownership verification.
          </p>
        </div>
      )}
    </div>
  );
}

export function NotificationsPage({ navigate }: { navigate: (path: string) => void }) {
  const { user, apiFetch, showToast, refreshNotificationCount } = useApp();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      setItems(res.notifications || []);
    } catch {
      showToast('Unable to load notifications.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, apiFetch, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Notifications</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Sign in to view your recovery alerts.</p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-4 cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign In
        </button>
      </div>
    );
  }

  const markRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PUT' });
    await Promise.all([load(), refreshNotificationCount()]);
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'PUT' });
    await Promise.all([load(), refreshNotificationCount()]);
    showToast('All notifications marked as read.', 'info');
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Notifications</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Real-time in-app alerts and email digest updates from the matching agent.
          </p>
        </div>
        {items.some((n) => !n.is_read) && (
          <button
            type="button"
            onClick={markAllRead}
            className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Mark All Read
          </button>
        )}
      </div>

      <div className="mt-6 space-y-3">
        {loading ? (
          <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
            <Bell className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">No notifications yet.</p>
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`flex flex-col justify-between gap-4 rounded-xl border p-5 sm:flex-row sm:items-center ${
                n.is_read
                  ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                  : 'border-blue-200 bg-blue-50/50 dark:border-blue-900 dark:bg-blue-950/20'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    {n.is_read ? 'Read' : 'Unread'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{n.channel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{n.created_at}</span>
                </div>
                <h2 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-white">
                  {n.title}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{n.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {n.related_match_id && (
                  <button
                    type="button"
                    onClick={() => navigate(`/verification/${n.related_match_id}`)}
                    className="cursor-pointer rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Open Match
                  </button>
                )}
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white dark:border-slate-700 dark:text-slate-300"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function ProfilePage({ navigate }: { navigate: (path: string) => void }) {
  const { user, setSession, token, apiFetch, showToast, theme, toggleTheme, setLanguage, logout } = useApp();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [preferredLanguage, setPreferredLanguage] = useState<Language>(user?.preferred_language || 'en');
  const [saving, setSaving] = useState(false);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <UserIcon className="mx-auto h-8 w-8 text-blue-600" />
        <h1 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-white">My Profile</h1>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-4 cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          full_name: fullName,
          phone,
          preferred_language: preferredLanguage,
        }),
      });
      setSession(token, res.user);
      setLanguage(preferredLanguage);
      showToast('Profile settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="mb-8 flex items-center justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">My Profile</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Account preferences, language settings, and trust standing.
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/');
          }}
          className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
        >
          Sign Out
        </button>
      </div>

      <div className="space-y-6">
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Email</label>
              <input
                type="email"
                disabled
                value={user.email}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Interface Language
              </label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as Language)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="en">English</option>
                <option value="te">తెలుగు (Telugu)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={toggleTheme}
              className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
            </button>
            <button
              type="submit"
              disabled={saving}
              className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>

        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">
                Role: {user.role === 'admin' ? 'Administrator' : 'Community Member'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                False claim strikes: <span className="font-mono tabular-nums">{user.false_claim_strikes}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
