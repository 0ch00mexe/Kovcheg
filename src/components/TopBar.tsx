import React from 'react';
import { Download } from 'lucide-react';
import { WorkspaceView } from '../types/migration';

interface TopBarProps {
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  onDownloadBundle: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string }> = [
  { id: 'catalog', label: 'Конструктор' },
  { id: 'structure', label: 'Структура' },
  { id: 'scripts', label: 'Оффлайн-приложение' },
  { id: 'inspector', label: 'Архив и проверка' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onChangeView,
  onDownloadBundle,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0f1523]/95 backdrop-blur-xs border-b border-slate-200/90 dark:border-slate-800 px-6 py-3.5">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onChangeView('catalog');
          }}
          className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="24" height="24" rx="6" className="fill-blue-600 dark:fill-blue-500" />
            <path
              d="M6.5 13.5L12 8.5L17.5 13.5M8.5 13.5V17H15.5V13.5"
              stroke="white"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Ковчег</span>
        </a>

        <nav className="flex items-center gap-7 overflow-x-auto" aria-label="Разделы утилиты">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                className={`py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isActive
                    ? 'text-slate-950 dark:text-white border-blue-600 dark:border-blue-400'
                    : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onDownloadBundle}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 dark:bg-blue-500 dark:hover:bg-blue-400 dark:text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Скачать набор 2.0</span>
          </button>
        </div>
      </div>
    </header>
  );
};
