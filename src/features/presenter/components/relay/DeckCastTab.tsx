// @harness-ignore: touch-target (desktop-only compact toolbar/panel control)
import React, { useState, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { Tv, Lock, Play, CheckCircle2, WifiOff, ArrowRight } from 'lucide-react';
import { CustomSlideStackIcon } from '@/shared/ui/SlideIcons';
import { Switch } from '@/shared/ui/Switch';
import { Button } from '@/shared/ui/Button';
import { cn } from '@/core/utils/cn';
import type { DesktopCaptureSource } from '@/core/services/ScreenCaptureService';
import { ScreenShareSourceSelector } from './ScreenShareSourceSelector';
import { DeckCastConnectPanel } from './DeckCastConnectPanel';
import { DeckCastLivePanel } from './DeckCastLivePanel';

export interface DeckCastTabProps {
  isConnected: boolean;
  isConnecting: boolean;
  authError?: string;
  enteredPin: string;
  onPinChange: (pin: string) => void;
  receiverHost?: string;
  onHostChange?: (host: string) => void;
  discoveryState?: 'idle' | 'searching' | 'found' | 'not_found';
  onRefreshDiscovery?: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onCloseModal?: () => void;
  isPrivacyActive: boolean;
  onTogglePrivacy: () => void;
  sendCommand: (command: string, payload?: unknown) => void;
  isScreenSharing?: boolean;
  onToggleScreenShare?: () => void;
  sources?: DesktopCaptureSource[];
  selectedSourceId?: string | null;
  onSelectSourceId?: (id: string) => void;
  onRefreshSources?: () => void;
  isLoadingSources?: boolean;
}

export const DeckCastTab: React.FC<DeckCastTabProps> = React.memo(({
  isConnected,
  isConnecting,
  authError,
  enteredPin,
  onPinChange,
  discoveryState = 'idle',
  onRefreshDiscovery,
  onConnect,
  onDisconnect,
  onCloseModal,
  isPrivacyActive,
  onTogglePrivacy,
  sendCommand,
  isScreenSharing = false,
  onToggleScreenShare,
  sources = [],
  selectedSourceId,
  onSelectSourceId,
  onRefreshSources,
  isLoadingSources = false,
}) => {
  const { t } = useTranslation();

  const livePresentations = useLiveQuery(
    async () => {
      const { getUserPresentations } = await import('@/core/db/presentationQueries');
      const userPres = await getUserPresentations();
      return userPres.filter((p) => !p.isMaster).reverse();
    },
    []
  );
  const presentations = useMemo(() => livePresentations || [], [livePresentations]);

  const [selectedPresId, setSelectedPresId] = useState<string | null>(null);
  const [isCastingLive, setIsCastingLive] = useState(false);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  const activePresentation = useMemo(() => {
    if (!selectedPresId && presentations.length > 0) return presentations[0];
    return presentations.find((p) => p.id === selectedPresId) || presentations[0] || null;
  }, [selectedPresId, presentations]);

  const handleLaunchCast = useCallback(() => {
    if (!activePresentation || !activePresentation.slides || activePresentation.slides.length === 0) return;
    setIsCastingLive(true);
    setActiveSlideIndex(0);
    sendCommand('CAST_PRESENTATION', {
      presentation: activePresentation,
      startSlideIndex: 0,
      isPrivacy: isPrivacyActive,
      speakerName: 'Спикер на сцене',
    });
  }, [activePresentation, isPrivacyActive, sendCommand]);

  const handleStopCast = useCallback(() => {
    setIsCastingLive(false);
    setActiveSlideIndex(0);
    sendCommand('CAST_STOP');
  }, [sendCommand]);

  const handleSelectSlide = useCallback((index: number) => {
    if (!activePresentation || !activePresentation.slides[index]) return;
    setActiveSlideIndex(index);
    const slide = activePresentation.slides[index];
    sendCommand('CAST_NAVIGATE_SLIDE', {
      slideId: slide.id,
      index,
      presentationId: activePresentation.id,
    });
  }, [activePresentation, sendCommand]);

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* Header info banner */}
      <div className="flex items-center justify-between p-4 rounded-2xl bg-stone-900 border border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/20 flex items-center justify-center text-accent">
            <Tv className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white tracking-wide">
              {t('tab_deck_cast', 'Кастинг презентации')}
            </h4>
            <p className="text-xs text-stone-400">
              {isConnected
                ? t('deck_cast_active_info', 'Сетевой видеовыход MiraShare активен')
                : t('deck_cast_connect_prompt', 'Подключение к церковному проектору по Wi-Fi')}
            </p>
          </div>
        </div>

        {isConnected && (
          <div className="flex items-center gap-3">
            {onCloseModal && (
              <Button
                variant="primary"
                size="sm"
                onClick={onCloseModal}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md"
              >
                <span>{t('open_service_workspace', 'Открыть служение')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
            <Button
              variant="surface"
              size="sm"
              onClick={onDisconnect}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-red-400 hover:text-red-300 hover:bg-red-500/10 border-red-500/20 flex items-center gap-1.5"
            >
              <WifiOff className="w-3.5 h-3.5" />
              <span>{t('disconnect', 'Отключиться')}</span>
            </Button>
          </div>
        )}
      </div>

      {!isConnected ? (
        <DeckCastConnectPanel
          discoveryState={discoveryState}
          onRefreshDiscovery={onRefreshDiscovery}
          enteredPin={enteredPin}
          onPinChange={onPinChange}
          isConnecting={isConnecting}
          authError={authError}
          onConnect={onConnect}
        />
      ) : isCastingLive && activePresentation ? (
        <DeckCastLivePanel
          presentationName={activePresentation.name}
          activeSlideIndex={activeSlideIndex}
          slidesCount={activePresentation.slides.length}
          onStopCast={handleStopCast}
          onSelectSlide={handleSelectSlide}
        />
      ) : (
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-950/30 to-stone-900/60 border border-emerald-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white">
                  {t('connected_to_projector', 'Подключено к проектору')}
                </h4>
                <p className="text-xs text-emerald-300/80 font-medium">
                  {t('airdeck_ready_hint', 'Трансляция активна — экраны синхронизированы')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-stone-900/60 border border-white/5 shrink-0">
              <span className="text-xs font-medium text-stone-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                {t('privacy_mode', 'Конфиденциальный режим')}
              </span>
              <Switch
                checked={isPrivacyActive}
                onChange={onTogglePrivacy}
                aria-label={t('privacy_mode', 'Конфиденциальный режим')}
              />
            </div>
          </div>

          <ScreenShareSourceSelector
            isScreenSharing={isScreenSharing}
            onToggleScreenShare={onToggleScreenShare}
            sources={sources}
            selectedSourceId={selectedSourceId}
            onSelectSourceId={onSelectSourceId}
            onRefreshSources={onRefreshSources}
            isLoadingSources={isLoadingSources}
          />

          <div className="space-y-4">
            <label className="text-xs font-bold text-stone-300 uppercase tracking-wider block">
              {t('select_presentation_to_cast', 'Выберите презентацию из библиотеки')}:
            </label>

            {presentations.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-48 overflow-y-auto pr-1">
                {presentations.map((p) => {
                  const isSelected = activePresentation?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPresId(p.id)}
                      className={cn(
                        'p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3',
                        isSelected
                          ? 'bg-accent/15 border-accent text-white shadow-sm ring-1 ring-accent/30'
                          : 'bg-stone-900/50 border-white/5 hover:border-white/15 text-stone-400 hover:text-stone-200'
                      )}
                    >
                      <div
                        className={cn(
                          'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors',
                          isSelected ? 'bg-accent text-accent-foreground font-bold' : 'bg-stone-800 text-stone-400'
                        )}
                      >
                        <CustomSlideStackIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h5 className="text-xs font-bold truncate text-white">{p.name}</h5>
                        <span className="text-[10px] text-stone-500 block mt-0.5">
                          {p.slides?.length || 0} слайдов
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 rounded-xl bg-stone-900/40 border border-white/5 text-center text-xs text-stone-400 space-y-2">
                <CustomSlideStackIcon className="w-6 h-6 text-stone-600 mx-auto" />
                <p>{t('no_local_presentations', 'В библиотеке нет созданных презентаций')}</p>
              </div>
            )}

            <Button
              variant="primary"
              size="md"
              disabled={!activePresentation || !activePresentation.slides || activePresentation.slides.length === 0}
              onClick={handleLaunchCast}
              className="w-full py-3.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 mt-2"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t('launch_presentation_on_projector', 'Запустить презентацию на проекторе')}</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
});

DeckCastTab.displayName = 'DeckCastTab';
