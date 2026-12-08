import React, { useState } from 'react';
import { Laptop } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return (
      <div className="text-xs text-emerald-700 font-medium">
        Сохранено локально на этом устройстве
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors"
      >
        <Laptop className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Сохранить утилиту на диск</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors"
        >
          <Laptop className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Сохранить на устройство</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl space-y-4">
              <h3 className="text-base font-semibold text-slate-900">
                Локальное сохранение
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                1. Нажмите кнопку «Поделиться» в панели Safari.
                <br />
                2. Выберите «На экран Домой» для локального запуска без сети.
              </p>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full rounded-lg bg-slate-100 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200"
              >
                Закрыть
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
