import { MapPin, Package } from 'lucide-react';
import { useState } from 'react';

interface ItemCardProps {
  kind: 'lost' | 'found';
  title: string;
  category: string;
  description: string;
  location: string;
  date: string;
  imageUrl?: string;
  status: string;
  workflowStage: string;
  onAction?: () => void;
  actionLabel?: string;
}

export function ItemCard({
  kind,
  title,
  category,
  description,
  location,
  date,
  imageUrl,
  status,
  workflowStage,
  onAction,
  actionLabel,
}: ItemCardProps) {
  const [imgError, setImgError] = useState(false);

  const formattedDate = date ? date.replace('T', ' ') : 'Recent';

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
        {imageUrl && !imgError ? (
          <img
            src={imageUrl}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200 p-6 text-center dark:from-slate-800 dark:to-slate-900">
            <Package className="h-8 w-8 text-slate-400" />
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{category}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          {/* Zero-pill unboxed metadata with typographic separators */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className={kind === 'lost' ? 'font-semibold text-amber-600 dark:text-amber-400' : 'font-semibold text-emerald-600 dark:text-emerald-400'}>
              {kind === 'lost' ? 'Lost' : 'Found'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formattedDate}</span>
          </div>

          <h3 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white">
            {title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {description}
          </p>
        </div>

        <div className="mt-4 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1 truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{location}</span>
            </span>
            <span className="shrink-0 font-medium text-slate-700 dark:text-slate-300">
              {workflowStage || status}
            </span>
          </div>

          {onAction && actionLabel && (
            <button
              type="button"
              onClick={onAction}
              className="w-full cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-slate-700 dark:text-slate-200 dark:hover:border-blue-500 dark:hover:text-blue-400"
            >
              {actionLabel}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
