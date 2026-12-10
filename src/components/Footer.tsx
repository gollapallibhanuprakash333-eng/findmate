import { Moon, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function Footer({ navigate }: { navigate: (path: string) => void }) {
  const { theme, toggleTheme, language, setLanguage } = useApp();

  return (
    <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          <div className="space-y-3">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              FindMate AI
            </span>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              AI-assisted lost and found coordination with private ownership verification and supervised recovery desks.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    language === 'en'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('te')}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    language === 'te'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  తెలుగు
                </button>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                aria-label="Toggle Light and Dark theme"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {theme === 'dark' ? 'Light' : 'Dark'}
              </button>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Platform</h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => navigate('/report-lost')} className="cursor-pointer hover:text-blue-600 dark:hover:text-blue-400">
                  Report Lost Item
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/report-found')} className="cursor-pointer hover:text-blue-600 dark:hover:text-blue-400">
                  Report Found Item
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/lost')} className="cursor-pointer hover:text-blue-600 dark:hover:text-blue-400">
                  Browse Lost Reports
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/found')} className="cursor-pointer hover:text-blue-600 dark:hover:text-blue-400">
                  Browse Found Reports
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Recovery & Governance</h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button type="button" onClick={() => navigate('/matches')} className="cursor-pointer hover:text-blue-600 dark:hover:text-blue-400">
                  AI Match Results
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/dashboard')} className="cursor-pointer hover:text-blue-600 dark:hover:text-blue-400">
                  User Dashboard
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/admin')} className="cursor-pointer hover:text-blue-600 dark:hover:text-blue-400">
                  Admin Review Console
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/about')} className="cursor-pointer hover:text-blue-600 dark:hover:text-blue-400">
                  Privacy & Verification Policy
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Support & Pickup Hubs</h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li>Innovation Center Desk (8 AM – 6 PM)</li>
              <li>Central Library Security Counter</li>
              <li>support@findmate.ai</li>
              <li>
                <button type="button" onClick={() => navigate('/contact')} className="cursor-pointer font-medium text-blue-600 hover:underline dark:text-blue-400">
                  Contact Support Desk
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center dark:border-slate-800 dark:text-slate-400">
          <p>© {new Date().getFullYear()} FindMate AI. Privacy-preserving smart lost &amp; found platform.</p>
          <p>AI confidence scores assist review—human verification confirms ownership.</p>
        </div>
      </div>
    </footer>
  );
}
