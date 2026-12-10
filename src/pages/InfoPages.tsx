import { CheckCircle2, Mail, MapPin, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../context/AppContext';

export function AboutPage({ navigate }: { navigate: (path: string) => void }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">About FindMate AI</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Intelligent Lost &amp; Found Coordination Built Around Human Verification
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
          Traditional lost-and-found boards force owners and finders to broadcast private details or personal phone numbers publicly. FindMate AI replaces guesswork with an autonomous recovery agent that correlates multimodal signals while locking sensitive identifiers behind private verification and human administrator approval.
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
        {[
          {
            title: '01. Seven-Signal Matching',
            desc: 'Evaluates image similarity, category alignment, NLP description overlap, color characteristics, timestamp proximity, geographic zone, and hidden clues.',
          },
          {
            title: '02. Zero Auto-Approval Rule',
            desc: 'AI confidence scores prioritize review queues and draft verification questions, but never automatically release belongings without verified human confirmation.',
          },
          {
            title: '03. Supervised Pickup Hubs',
            desc: 'Approved matches issue unique handover codes routed through staffed campus and civic desks so parties never need to share private home addresses.',
          },
        ].map((card) => (
          <div
            key={card.title}
            className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <ShieldCheck className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h2 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
              {card.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{card.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Need help with an active case?
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Reach our campus recovery support desk or browse safe pickup hubs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/contact')}
          className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Contact Support Desk
        </button>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { apiFetch, showToast, stats } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, message }),
      });
      setSubmitted(true);
      showToast('Inquiry submitted to the FindMate Support Desk.', 'success');
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send message', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div>
            <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">Support &amp; Safe Pickup Hubs</p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Contact FindMate AI Desk
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Questions about a disputed ownership claim, pickup desk hours, or campus integrations? Send our team a message directly.
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Mail className="h-4 w-4 text-blue-600" />
              <span>support@findmate.ai</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supervised pickup desks operate Monday–Saturday, 8:00 AM – 6:00 PM.
            </p>
            <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              {(stats?.zones || []).map((z) => (
                <div key={z.id} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                  <span>
                    <strong className="text-slate-900 dark:text-white">{z.shortLabel}:</strong> {z.hubName}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          {submitted ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <h2 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
                Message Received
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Our recovery coordination desk will respond to your email shortly.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="mt-6 cursor-pointer rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:text-slate-200"
              >
                Send Another Inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Subject *
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Case inquiry or disputed claim review"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Message *
                </label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="cursor-pointer rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {loading ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
