import { MapPin } from 'lucide-react';
import type { CampusZone, FoundItem, LostItem } from '../types';

interface ZoneMapProps {
  zones: CampusZone[];
  lostItems?: LostItem[];
  foundItems?: FoundItem[];
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
  selectable?: boolean;
}

export function ZoneMap({
  zones,
  lostItems = [],
  foundItems = [],
  selectedZoneId,
  onSelectZone,
}: ZoneMapProps) {
  const activeZone = zones.find((z) => z.id === selectedZoneId) || zones[0];

  const getCounts = (zoneId: string) => ({
    lost: lostItems.filter((i) => i.zone_id === zoneId).length,
    found: foundItems.filter((i) => i.zone_id === zoneId).length,
  });

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Interactive Approximate Zone Canvas */}
        <div className="relative h-80 bg-slate-100 lg:col-span-8 lg:h-96 dark:bg-slate-950">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="h-full w-full text-slate-200 dark:text-slate-800"
            aria-hidden="true"
          >
            {/* Architectural grid & walkways */}
            <defs>
              <pattern id="zone-grid" width="10" height="10" patternUnits="userSpaceOnUse">
                <path d="M 10 0 L 0 0 0 10" fill="none" stroke="currentColor" strokeWidth="0.3" />
              </pattern>
            </defs>
            <rect width="100" height="100" fill="url(#zone-grid)" />
            <path
              d="M 12 48 Q 48 40 88 50"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeDasharray="2 1.5"
            />
            <path
              d="M 46 10 Q 50 50 42 90"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeDasharray="2 1.5"
            />
            {activeZone && (
              <circle
                cx={activeZone.x}
                cy={activeZone.y}
                r="13"
                className="fill-blue-500/10 stroke-blue-500/40"
                strokeWidth="0.5"
                strokeDasharray="1.5 1"
              />
            )}
          </svg>

          {/* Interactive Zone Pins */}
          {zones.map((zone) => {
            const isSelected = zone.id === selectedZoneId;
            const counts = getCounts(zone.id);
            const total = counts.lost + counts.found;
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => onSelectZone(zone.id)}
                style={{ left: `${zone.x}%`, top: `${zone.y}%` }}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  isSelected
                    ? 'z-20 border-blue-600 bg-blue-600 text-white shadow-md scale-105'
                    : 'z-10 border-slate-300 bg-white text-slate-800 hover:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                }`}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="whitespace-nowrap">{zone.shortLabel}</span>
                {total > 0 && (
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      isSelected ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {total}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Zone Inspector Panel */}
        <div className="flex flex-col justify-between border-t border-slate-200 p-6 lg:col-span-4 lg:border-t-0 lg:border-l dark:border-slate-800">
          {activeZone ? (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-blue-600 dark:text-blue-400">Approximate Zone Selected</p>
                <h3 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {activeZone.name}
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3 border-y border-slate-200 py-4 dark:border-slate-800">
                <div>
                  <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                    {getCounts(activeZone.id).lost}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Lost in zone</div>
                </div>
                <div>
                  <div className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                    {getCounts(activeZone.id).found}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Found in zone</div>
                </div>
              </div>

              <div className="space-y-1.5 text-sm">
                <div className="font-medium text-slate-900 dark:text-white">Verified Pickup Hub</div>
                <p className="text-slate-600 dark:text-slate-400">{activeZone.hubName}</p>
                <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {activeZone.lat.toFixed(4)}° N, {activeZone.lng.toFixed(4)}° E (approx. 150m radius)
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Select a zone pin to inspect nearby reports.</p>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onSelectZone('all')}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedZoneId === 'all'
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Show All Zones
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
