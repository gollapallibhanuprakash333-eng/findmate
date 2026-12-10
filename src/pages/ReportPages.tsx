import { AlertTriangle, CheckCircle2, Lock, Sparkles, Upload } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../context/AppContext';
import type { ImageAnalysis } from '../types';

const DEFAULT_CATEGORIES = [
  'Mobile phones',
  'Laptops',
  'Wallets',
  'Bags',
  'Watches',
  'Documents',
  'Books',
  'Keys',
  'Electronics',
  'Other belongings',
];

function AuthGate({ navigate, title }: { navigate: (path: string) => void; title: string }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <div className="rounded-xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
        <Lock className="mx-auto h-8 w-8 text-blue-600" />
        <h1 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">{title}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Sign in or use a quick demo account to submit a protected report and receive automatic match notifications.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Sign In to Continue
          </button>
          <button
            type="button"
            onClick={() => navigate('/register')}
            className="cursor-pointer rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Register
          </button>
        </div>
      </div>
    </div>
  );
}

function ReportForm({
  kind,
  navigate,
}: {
  kind: 'lost' | 'found';
  navigate: (path: string) => void;
}) {
  const { user, stats, apiFetch, showToast, refreshStats, refreshNotificationCount, t } = useApp();
  const categories = stats?.categories || DEFAULT_CATEGORIES;
  const zones = stats?.zones || [];

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('Wallets');
  const [description, setDescription] = useState('');
  const [locationText, setLocationText] = useState('College Campus – Innovation Center');
  const [zoneId, setZoneId] = useState('innovation-center');
  const [dateTime, setDateTime] = useState('2026-12-10T10:30');
  const [privateIdentifiers, setPrivateIdentifiers] = useState('');
  const [contactOrObservations, setContactOrObservations] = useState(user?.email || '');
  const [imageUrl, setImageUrl] = useState('');
  const [analysis, setAnalysis] = useState<ImageAnalysis | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!user) {
    return (
      <AuthGate
        navigate={navigate}
        title={kind === 'lost' ? 'Sign in to Report a Lost Item' : 'Sign in to Report a Found Item'}
      />
    );
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast('Please upload a JPEG, PNG, or WebP image.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image must be 5 MB or smaller.', 'error');
      return;
    }

    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const res = await apiFetch<{ imageUrl: string; analysis: ImageAnalysis }>('/api/upload', {
        method: 'POST',
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: file.type,
          filename: file.name,
          contextText: `${itemName} ${description}`,
        }),
      });
      setImageUrl(res.imageUrl);
      setAnalysis(res.analysis);
      if (res.analysis.detectedCategory && categories.includes(res.analysis.detectedCategory)) {
        setCategory(res.analysis.detectedCategory);
      }
      if (!description.trim() && res.analysis.generatedDescription) {
        setDescription(res.analysis.generatedDescription);
      }
      showToast('Image uploaded and analyzed by FindMate Vision.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const endpoint = kind === 'lost' ? '/api/lost' : '/api/found';
      const payload =
        kind === 'lost'
          ? {
              item_name: itemName,
              category,
              description,
              image_url: imageUrl,
              ai_image_analysis: analysis || {},
              lost_location: locationText,
              zone_id: zoneId,
              lost_date: dateTime,
              private_identifiers: privateIdentifiers,
              contact_info: contactOrObservations || user.email,
            }
          : {
              item_name: itemName,
              category,
              description,
              image_url: imageUrl,
              ai_image_analysis: analysis || {},
              found_location: locationText,
              zone_id: zoneId,
              found_date: dateTime,
              private_identifiers: privateIdentifiers,
              additional_observations: contactOrObservations,
            };

      const res = await apiFetch<{
        duplicateWarning: string | null;
        matchedIds: number[];
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      await Promise.all([refreshStats(), refreshNotificationCount()]);

      if (res.duplicateWarning) {
        showToast(res.duplicateWarning, 'info');
      }
      if (res.matchedIds && res.matchedIds.length > 0) {
        showToast(
          `Report saved! AI Agent found ${res.matchedIds.length} potential match(es) automatically.`,
          'success'
        );
        navigate('/matches');
      } else {
        showToast('Report submitted! AI Agent is monitoring incoming items for matches.', 'success');
        navigate('/dashboard');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8">
        <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
          {kind === 'lost' ? 'Missing Belonging Intake' : 'Found Belonging Intake'}
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {kind === 'lost' ? t('reportLostTitle') : t('reportFoundTitle')}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          {kind === 'lost'
            ? 'Our Agentic AI will immediately scan found items across visual, textual, location, and timestamp signals.'
            : 'Public listings hide sensitive identifying details so only the rightful owner can verify ownership.'}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {kind === 'lost' ? 'Item Name *' : 'Found Item Name *'}
            </label>
            <input
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g., Black Leather Wallet"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Image Upload + Instant AI Vision Analysis */}
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-950">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Upload className="h-4 w-4 text-blue-600" />
                <span>Upload Item Photo (JPEG, PNG, WebP · max 5 MB)</span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                AI Vision detects category, dominant colors, and visual traits automatically.
              </p>
            </div>
            <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap">
              {uploading ? 'Analyzing Image...' : imageUrl ? 'Replace Photo' : 'Choose Image'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          {imageUrl && (
            <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-12 dark:border-slate-800">
              <div className="sm:col-span-4">
                <img
                  src={imageUrl}
                  alt="Uploaded belonging preview"
                  referrerPolicy="no-referrer"
                  className="aspect-[4/3] w-full rounded-lg object-cover border border-slate-200 dark:border-slate-800"
                />
              </div>
              {analysis && (
                <div className="space-y-2 text-xs sm:col-span-8">
                  <div className="flex items-center gap-2 font-semibold text-violet-700 dark:text-violet-400">
                    <Sparkles className="h-4 w-4" />
                    <span>
                      AI Vision Recognition ({analysis.aiSource === 'gemini' ? 'Gemini Vision' : 'Fallback Analyzer'})
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{analysis.generatedDescription}</p>
                  <div className="text-slate-600 dark:text-slate-400">
                    Detected Category: <strong className="text-slate-900 dark:text-white">{analysis.detectedCategory}</strong> · Colors:{' '}
                    <strong className="text-slate-900 dark:text-white">{(analysis.dominantColors || []).join(', ')}</strong>
                  </div>
                  {analysis.characteristics && analysis.characteristics.length > 0 && (
                    <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                      {analysis.characteristics.map((c) => (
                        <li key={c} className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {analysis.aiNotice && (
                    <p className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>{analysis.aiNotice}</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Public Description *
          </label>
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe general appearance without revealing private serial numbers or hidden contents..."
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Approximate Campus / City Zone *
            </label>
            <select
              value={zoneId}
              onChange={(e) => {
                setZoneId(e.target.value);
                const z = zones.find((item) => item.id === e.target.value);
                if (z) setLocationText(z.name);
              }}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {kind === 'lost' ? 'Last Seen Spot *' : 'Found Spot *'}
            </label>
            <input
              type="text"
              required
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {kind === 'lost' ? 'Lost Date & Time *' : 'Found Date & Time *'}
            </label>
            <input
              type="datetime-local"
              required
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
        </div>

        {/* Private Verification Clues */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
            <Lock className="h-3.5 w-3.5 text-blue-600" />
            <span>Private Identifying Characteristics (Never Shown Publicly) *</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Used strictly by the AI Verification Agent and Administrators to prove ownership (e.g., brand, interior lining color, engraving, contents).
          </p>
          <textarea
            required
            rows={2}
            value={privateIdentifiers}
            onChange={(e) => setPrivateIdentifiers(e.target.value)}
            placeholder="e.g., Brand is Aurora, charcoal suede interior, blue metro card inside sleeve"
            className="mt-3 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {kind === 'lost' ? 'Protected Contact Information *' : 'Additional Pickup / Desk Observations'}
          </label>
          <input
            type="text"
            required={kind === 'lost'}
            value={contactOrObservations}
            onChange={(e) => setContactOrObservations(e.target.value)}
            placeholder={
              kind === 'lost'
                ? 'Email or phone (shared only after Admin approves a match)'
                : 'e.g., Handed over to Innovation Center Security Desk'
            }
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || uploading}
            className="cursor-pointer rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting
              ? 'Running AI Matching Agent...'
              : kind === 'lost'
              ? 'Submit Lost Report'
              : 'Submit Found Report'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ReportLostPage({ navigate }: { navigate: (path: string) => void }) {
  return <ReportForm kind="lost" navigate={navigate} />;
}

export function ReportFoundPage({ navigate }: { navigate: (path: string) => void }) {
  return <ReportForm kind="found" navigate={navigate} />;
}
