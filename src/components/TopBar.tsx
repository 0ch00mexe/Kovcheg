import React from 'react';
import { Download } from 'lucide-react';
import { WorkspaceView } from '../types/migration';

interface TopBarProps {
  activeView: WorkspaceView;
  onChangeView: (view: WorkspaceView) => void;
  onDownloadBundle: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string }> = [
  { id: 'catalog', label: 'Конструктор' },
  { id: 'structure', label: 'Структура' },
  { id: 'scripts', label: 'Оффлайн-программа' },
  { id: 'inspector', label: 'Хранилище' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onChangeView,
  onDownloadBundle,
  theme,
  onToggleTheme,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white dark:bg-[#050505] border-b border-[#050505] dark:border-[#00ff41] px-6 py-3">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-6">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onChangeView('catalog');
          }}
          className="inline-flex items-center gap-2.5 font-display text-base font-extrabold tracking-[-0.06em] text-[#050505] dark:text-[#00ff41] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#050505] dark:focus-visible:ring-[#00ff41]"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="24" height="24" className="fill-[#050505] dark:fill-[#00ff41]" />
            <path
              d="M6.5 13.5L12 8.25L17.5 13.5M8.5 13.5V17H15.5V13.5"
              className="stroke-white dark:stroke-[#050505]"
              strokeWidth="2"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
          </svg>
          <span>КОВЧЕГ 3.0</span>
        </a>

        <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Разделы утилиты">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                className={`py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#050505] dark:focus-visible:ring-[#00ff41] ${
                  isActive
                    ? 'text-[#050505] dark:text-[#00ff41] border-[#050505] dark:border-[#00ff41] font-bold'
                    : 'text-[#696969] dark:text-[#6b9e78] border-transparent hover:text-[#050505] dark:hover:text-[#00ff41] hover:border-[#c9c9c9] dark:hover:border-[#1a3d24]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            title="Переключить тему (Светлая / Чёрная Матрица)"
            className="px-3 py-2 text-xs font-bold border border-[#050505] dark:border-[#00ff41] bg-white dark:bg-[#050505] text-[#050505] dark:text-[#00ff41] hover:bg-[#050505] hover:text-white dark:hover:bg-[#00ff41] dark:hover:text-[#050505] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? '◐ Светлая' : '◑ Матрица'}
          </button>

          <button
            type="button"
            onClick={onDownloadBundle}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold border border-[#050505] dark:border-[#00ff41] bg-[#050505] text-white hover:bg-white hover:text-[#050505] dark:bg-[#00ff41] dark:text-[#050505] dark:hover:bg-[#050505] dark:hover:text-[#00ff41] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#050505] dark:focus-visible:ring-[#00ff41] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#050505]"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Скачать набор 3.0</span>
          </button>
        </div>
      </div>
    </header>
  );
};
