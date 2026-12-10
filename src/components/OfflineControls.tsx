import React, { useState } from 'react';
import { Laptop } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return (
      <div className="text-xs text-[#050505] dark:text-[#00ff41] font-semibold">
        Установлено локально на этом устройстве
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#050505] dark:text-[#00ff41] bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] hover:bg-[#050505] hover:text-white dark:hover:bg-[#00ff41] dark:hover:text-[#050505] transition-colors cursor-pointer"
      >
        <Laptop className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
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
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#050505] dark:text-[#00ff41] bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] hover:bg-[#050505] hover:text-white dark:hover:bg-[#00ff41] dark:hover:text-[#050505] transition-colors cursor-pointer"
        >
          <Laptop className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Сохранить на устройство</span>
        </button>

        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] p-6 space-y-4">
              <h3 className="text-sm font-bold text-[#050505] dark:text-[#00ff41]">
                Локальное сохранение
              </h3>
              <p className="text-xs text-[#171717] dark:text-[#e5f5e9] leading-relaxed">
                1. Нажмите кнопку «Поделиться» в панели Safari.
                <br />
                2. Выберите «На экран Домой» для локального запуска без сети.
              </p>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2 text-xs font-bold border border-[#050505] dark:border-[#00ff41] bg-[#050505] text-white hover:bg-white hover:text-[#050505] dark:bg-[#00ff41] dark:text-[#050505] dark:hover:bg-[#050505] dark:hover:text-[#00ff41] transition-colors cursor-pointer"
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
