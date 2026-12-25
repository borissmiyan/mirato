// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw, AlertCircle, Wifi } from 'lucide-react';
import { PinInput } from '@/shared/ui/PinInput';
import { Button } from '@/shared/ui/Button';
import { cn } from '@/core/utils/cn';

export interface DeckCastConnectPanelProps {
  discoveryState: 'idle' | 'searching' | 'found' | 'not_found';
  onRefreshDiscovery?: () => void;
  enteredPin: string;
  onPinChange: (pin: string) => void;
  isConnecting: boolean;
  authError?: string;
  onConnect: () => void;
}

export const DeckCastConnectPanel: React.FC<DeckCastConnectPanelProps> = ({
  discoveryState,
  onRefreshDiscovery,
  enteredPin,
  onPinChange,
  isConnecting,
  authError,
  onConnect,
}) => {
  const { t } = useTranslation();

  return (
    <div className="p-6 rounded-2xl bg-stone-900 border border-white/5 space-y-6">
      <div className="flex items-center justify-between p-3.5 rounded-xl bg-stone-900/60 border border-white/5 text-xs">
        <div className="flex items-center gap-2.5">
          <Wifi
            className={cn(
              'w-4 h-4 shrink-0',
              discoveryState === 'found' ? 'text-emerald-400' : 'text-stone-400'
            )}
          />
          <span className="text-stone-300 font-medium">
            {discoveryState === 'searching' && t('searching_projector', 'Поиск проектора в сети...')}
            {discoveryState === 'found' && t('projector_ready', 'Проектор обнаружен и готов к подключению')}
            {(discoveryState === 'not_found' || discoveryState === 'idle') &&
              t('projector_local_network', 'Проектор в локальной сети')}
          </span>
        </div>

        {onRefreshDiscovery && (
          <button
            type="button"
            onClick={onRefreshDiscovery}
            disabled={discoveryState === 'searching'}
            title={t('refresh_discovery', 'Обновить поиск')}
            className="p-1.5 rounded-xl text-stone-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', discoveryState === 'searching' && 'animate-spin')} />
          </button>
        )}
      </div>

      <div className="space-y-3 flex flex-col items-center py-2">
        <label className="text-xs font-bold text-stone-300 uppercase tracking-wider">
          {t('enter_pin_from_projector', 'Введите PIN-код с экрана проектора')}:
        </label>
        <PinInput value={enteredPin} onChange={onPinChange} disabled={isConnecting} />
      </div>

      {authError && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{authError}</span>
        </div>
      )}

      <Button
        variant="primary"
        size="md"
        disabled={enteredPin.length !== 4 || isConnecting}
        onClick={onConnect}
        className="w-full py-3.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-xl"
      >
        {isConnecting ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>{t('connecting_to_projector', 'Подключение к проектору...')}</span>
          </>
        ) : (
          <>
            <Wifi className="w-4 h-4" />
            <span>{t('connect_to_projector', 'Подключиться к проектору')}</span>
          </>
        )}
      </Button>
    </div>
  );
};
