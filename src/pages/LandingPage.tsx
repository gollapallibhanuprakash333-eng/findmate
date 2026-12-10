import { ArrowRight, CheckCircle2, ChevronDown, ShieldCheck, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { ItemCard } from '../components/ItemCard';
import { ZoneMap } from '../components/ZoneMap';
import { useApp } from '../context/AppContext';
import type { FoundItem, LostItem } from '../types';

const HERO_IMAGE = '/src/assets/images/hero_findmate_recovery_1796901308581.jpg';

const FAQS = [
  {
    q: 'Does a high AI match confidence score automatically grant ownership?',
    a: 'No. Even a 95%+ match confidence score only initiates private ownership verification. The claimant must answer confidential questions derived from non-public details, and an authorized administrator must approve the match before recovery is scheduled.',
  },
  {
    q: 'How are my identifying details and contact information protected?',
    a: 'Private identifiers (brands, interior colors, engravings, stored items) and personal contact details are never displayed in public lost or found listings. Only the claimant and administrator see relevant verification steps.',
  },
  {
    q: 'What happens if the external Gemini AI service is temporarily unavailable?',
    a: 'FindMate AI includes a built-in deterministic multi-signal fallback analyzer for image metadata, NLP text similarity, timestamp proximity, and zone matching so reporting and recovery workflows continue uninterrupted.',
  },
  {
    q: 'Where do safe item handovers take place?',
    a: 'Verified recoveries are routed through supervised campus or civic pickup desks (such as the Innovation Center Pickup Desk or Central Library Security Counter) with a unique handover verification code.',
  },
];

export function LandingPage({ navigate }: { navigate: (path: string) => void }) {
  const { stats, t } = useApp();
  const [lostItems, setLostItems] = useState<LostItem[]>([]);
  const [foundItems, setFoundItems] = useState<FoundItem[]>([]);
  const [selectedZone, setSelectedZone] = useState('innovation-center');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/lost').then((r) => r.json()),
      fetch('/api/found').then((r) => r.json()),
    ])
      .then(([lData, fData]) => {
        setLostItems(lData.items || []);
        setFoundItems(fData.items || []);
      })
      .catch(() => {});
  }, []);

  const filteredLost =
    selectedZone === 'all' ? lostItems : lostItems.filter((i) => i.zone_id === selectedZone);
  const filteredFound =
    selectedZone === 'all' ? foundItems : foundItems.filter((i) => i.zone_id === selectedZone);

  return (
    <div className="bg-slate-50 dark:bg-slate-950">
      {/* 1. Hero Section */}
      <section className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="flex flex-col justify-center lg:col-span-6"
            >
              <p className="text-xs font-semibold tracking-wide text-blue-600 dark:text-blue-400">
                Agentic Lost &amp; Found Recovery Platform
              </p>
              <h1 className="mt-3 text-balance font-display text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
                {t('heroHeading')}
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
                {t('heroSubheading')}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/report-lost')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  <span>{t('ctaReportLost')}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/report-found')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <span>{t('ctaReportFound')}</span>
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Gemini Vision Recognition</span>
                <span aria-hidden="true">·</span>
                <span>Private Ownership Verification</span>
                <span aria-hidden="true">·</span>
                <span>Supervised Pickup Hubs</span>
              </div>
            </motion.div>

            <div className="lg:col-span-6">
              <div className="h-72 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 sm:h-96 lg:h-full dark:border-slate-800 dark:bg-slate-900">
                {!heroImgError ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Modern campus lost and found smart pickup desk with arranged belongings"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center p-8 text-center text-sm text-slate-500">
                    FindMate AI Supervised Recovery Hub
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-width 4-column live Platform Statistics Strip */}
          <div className="mt-12 grid grid-cols-2 gap-6 border-t border-slate-200 pt-8 md:grid-cols-4 dark:border-slate-800">
            <div>
              <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {stats?.totalLost ?? 4}
              </div>
              <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('statLost')}
              </div>
            </div>
            <div>
              <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {stats?.totalFound ?? 4}
              </div>
              <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('statFound')}
              </div>
            </div>
            <div>
              <div className="font-mono text-3xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                {stats?.totalMatches ?? 3}
              </div>
              <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('statMatches')}
              </div>
            </div>
            <div>
              <div className="font-mono text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {stats?.totalRecovered ?? 1}
              </div>
              <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('statRecovered')}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. How It Works + Agentic Workflow */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-balance font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {t('howItWorksTitle')}
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
            {t('howItWorksSubtitle')}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              num: '01. Submit & Analyze',
              desc: 'Report a lost or found item with a photo. Gemini Vision extracts category, colors, and physical markers while checking for duplicates.',
            },
            {
              num: '02. Multi-Signal Match',
              desc: 'The autonomous agent correlates visual traits, text descriptions, zone proximity, and timestamps to compute a 0–100% confidence score.',
            },
            {
              num: '03. Private Verification',
              desc: 'When a match appears, the AI generates private ownership questions from non-public clues. Answers are isolated from the other party.',
            },
            {
              num: '04. Admin & Safe Handover',
              desc: 'An authorized administrator confirms ownership before issuing a pickup hub and verification code for safe item return.',
            },
          ].map((step) => (
            <div
              key={step.num}
              className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {step.num}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. AI-Powered Matching Explanation (Black Wallet Case Study) */}
      <section className="border-y border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-violet-700 dark:text-violet-400">
                <Sparkles className="h-4 w-4" />
                <span>Explainable AI Matching</span>
              </div>
              <h2 className="text-balance font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                {t('matchingExplainerTitle')}
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {t('matchingExplainerSubtitle')}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/matches')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  <span>{t('ctaExploreMatches')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Case Example · Wallets · December 9
                  </div>
                  <h3 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Black Leather Wallet ↔ Found Black Wallet
                  </h3>
                </div>
                <div className="text-right">
                  <div className="font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    94%
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Match Confidence</div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1 text-sm">
                  <div className="font-semibold text-slate-900 dark:text-white">Lost Report</div>
                  <p className="text-slate-600 dark:text-slate-300">
                    College Campus · Dec 9 · Black leather wallet with a small emblem.
                  </p>
                </div>
                <div className="space-y-1 text-sm">
                  <div className="font-semibold text-slate-900 dark:text-white">Found Report</div>
                  <p className="text-slate-600 dark:text-slate-300">
                    College Campus · Dec 9 · Black leather wallet resting near study bench.
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-white">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Reason: Similar item category, visual texture, campus zone, and timestamp proximity.</span>
                </div>
                <p className="text-slate-500 dark:text-slate-400">
                  Next mandatory gate: Claimant answers 4 private verification questions → Administrator reviews &amp; confirms.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Interactive Approximate Location Map */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              {t('mapTitle')}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
              {t('mapSubtitle')}
            </p>
          </div>
        </div>

        {stats?.zones && stats.zones.length > 0 && (
          <ZoneMap
            zones={stats.zones}
            lostItems={lostItems}
            foundItems={foundItems}
            selectedZoneId={selectedZone}
            onSelectZone={setSelectedZone}
          />
        )}
      </section>

      {/* 5. Recent Lost & Found Items */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('recentItemsTitle')}
          </h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/lost')}
              className="cursor-pointer text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Browse All Lost
            </button>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <button
              type="button"
              onClick={() => navigate('/found')}
              className="cursor-pointer text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Browse All Found
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredLost.slice(0, 3).map((item) => (
            <ItemCard
              key={`lost-${item.id}`}
              kind="lost"
              title={item.item_name}
              category={item.category}
              description={item.description}
              location={item.lost_location}
              date={item.lost_date}
              imageUrl={item.image_url}
              status={item.status}
              workflowStage={item.workflow_stage}
              onAction={() => navigate('/matches')}
              actionLabel="Check Potential Matches"
            />
          ))}
          {filteredFound.slice(0, 3).map((item) => (
            <ItemCard
              key={`found-${item.id}`}
              kind="found"
              title={item.item_name}
              category={item.category}
              description={item.description}
              location={item.found_location}
              date={item.found_date}
              imageUrl={item.image_url}
              status={item.status}
              workflowStage={item.workflow_stage}
              onAction={() => navigate('/matches')}
              actionLabel="Verify & Claim Item"
            />
          ))}
        </div>
      </section>

      {/* 6. Benefits + Clearly Labeled Sample Testimonials */}
      <section className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <span>Safety &amp; Anti-Fraud Design</span>
              </div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                {t('benefitsTitle')}
              </h2>
              <ul className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
                <li>
                  <strong className="text-slate-900 dark:text-white">Private Identifiers Stay Hidden:</strong>{' '}
                  Serial hints, interior colors, and personal notes never appear on public browse cards.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Duplicate &amp; Fraud Screening:</strong>{' '}
                  Repeated false claims increment user strike counters and alert administrators automatically.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Bilingual Experience:</strong>{' '}
                  Full support for English and Telugu across navigation, forms, and the AI assistant.
                </li>
              </ul>
            </div>

            <div className="space-y-4 lg:col-span-7">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {t('testimonialsTitle')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('testimonialsNote')}</p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <blockquote className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    “I misplaced my watch at the Athletics Pavilion and uploaded a photo from my phone. The agent flagged a 97% match within minutes and asked about the engraving on the back before scheduling desk pickup.”
                  </p>
                  <footer className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-white">Alex Rivera</span> · Sample Student Scenario · Innovation Campus
                  </footer>
                </blockquote>
                <blockquote className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    “Turning in a wallet used to mean sharing my personal phone number on bulletin boards. FindMate AI kept my contact info private until the campus desk verified the rightful owner.”
                  </p>
                  <footer className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-white">Maya Lin</span> · Sample Finder Scenario · Library Volunteer
                  </footer>
                </blockquote>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. FAQ Section */}
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-center font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          {t('faqTitle')}
        </h2>
        <div className="mt-8 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-4 text-left text-sm font-semibold text-slate-900 dark:text-white"
                  aria-expanded={isOpen}
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
