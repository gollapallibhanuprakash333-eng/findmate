import { Map, Search, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ItemCard } from '../components/ItemCard';
import { ZoneMap } from '../components/ZoneMap';
import { useApp } from '../context/AppContext';
import type { FoundItem, LostItem } from '../types';

export function BrowseItemsPage({
  mode,
  navigate,
}: {
  mode: 'lost' | 'found';
  navigate: (path: string) => void;
}) {
  const { stats, apiFetch, showToast } = useApp();
  const [items, setItems] = useState<Array<LostItem | FoundItem>>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [zoneId, setZoneId] = useState('all');
  const [query, setQuery] = useState('');
  const [rankedIds, setRankedIds] = useState<number[] | null>(null);
  const [searchNote, setSearchNote] = useState('');
  const [showMap, setShowMap] = useState(false);

  useEffect(() => {
    setLoading(true);
    setRankedIds(null);
    setSearchNote('');
    const params = new URLSearchParams();
    if (category !== 'All') params.set('category', category);
    if (zoneId !== 'all') params.set('zone_id', zoneId);

    fetch(`/api/${mode}?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
      .catch(() => showToast('Unable to load reports.', 'error'))
      .finally(() => setLoading(false));
  }, [mode, category, zoneId, showToast]);

  const handleSmartSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setRankedIds(null);
      setSearchNote('');
      return;
    }
    try {
      const res = await apiFetch<{ rankedIds: number[]; explanation: string }>('/api/ai/search', {
        method: 'POST',
        body: JSON.stringify({ query: query.trim(), type: mode }),
      });
      setRankedIds(res.rankedIds);
      setSearchNote(res.explanation);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Smart search failed', 'error');
    }
  };

  const displayedItems = rankedIds
    ? rankedIds
        .map((id) => items.find((i) => i.id === id))
        .filter((i): i is LostItem | FoundItem => Boolean(i))
    : items;

  const categories = ['All', ...(stats?.categories || [])];

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => navigate('/lost')}
              className={`cursor-pointer ${mode === 'lost' ? 'font-semibold text-blue-600 dark:text-blue-400' : 'hover:text-slate-900 dark:hover:text-white'}`}
            >
              Lost Reports
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => navigate('/found')}
              className={`cursor-pointer ${mode === 'found' ? 'font-semibold text-blue-600 dark:text-blue-400' : 'hover:text-slate-900 dark:hover:text-white'}`}
            >
              Found Reports
            </button>
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {mode === 'lost' ? 'Browse Lost Belongings' : 'Browse Found Belongings'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Sensitive identifiers remain protected. Use natural language to search across active reports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMap((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Map className="h-4 w-4 text-blue-600" />
            <span>{showMap ? 'Hide Zone Map' : 'Interactive Map'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate(mode === 'lost' ? '/report-lost' : '/report-found')}
            className="cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            {mode === 'lost' ? 'Report Lost Item' : 'Report Found Item'}
          </button>
        </div>
      </div>

      {/* Natural Language Search + Category Filter */}
      <div className="mt-6 space-y-4">
        <form onSubmit={handleSmartSearch} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Try natural search: "black wallet near innovation center" or "silver laptop library"'
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4" />
            <span>AI Smart Search</span>
          </button>
          {rankedIds && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setRankedIds(null);
                setSearchNote('');
              }}
              className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
            >
              Reset
            </button>
          )}
        </form>

        {searchNote && (
          <p className="text-xs text-blue-600 dark:text-blue-400">{searchNote}</p>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                category === cat
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {showMap && stats?.zones && (
        <div className="mt-6">
          <ZoneMap
            zones={stats.zones}
            lostItems={mode === 'lost' ? (items as LostItem[]) : []}
            foundItems={mode === 'found' ? (items as FoundItem[]) : []}
            selectedZoneId={zoneId}
            onSelectZone={setZoneId}
          />
        </div>
      )}

      {/* Results Grid */}
      <div className="mt-8">
        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((k) => (
              <div
                key={k}
                className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              />
            ))}
          </div>
        ) : displayedItems.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              No matching {mode} reports
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Try clearing your category/zone filter or submit a new report so our matching agent can alert you.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {displayedItems.map((item) => {
              const isLost = 'lost_location' in item;
              return (
                <ItemCard
                  key={item.id}
                  kind={mode}
                  title={item.item_name}
                  category={item.category}
                  description={item.description}
                  location={isLost ? item.lost_location : item.found_location}
                  date={isLost ? item.lost_date : item.found_date}
                  imageUrl={item.image_url}
                  status={item.status}
                  workflowStage={item.workflow_stage}
                  onAction={() => navigate('/matches')}
                  actionLabel={mode === 'found' ? 'Check Match & Verify' : 'View AI Matches'}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
