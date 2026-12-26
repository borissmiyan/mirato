import React from 'react';
import { useTranslation } from 'react-i18next';
import { Verse, ISlide, ICanvasSlide, PresenterSettings } from '@/core/types';
import SlideDisplay from './SlideDisplay';

export interface StageLayoutCardConfig {
  id: string;
  w: number;
  h: number;
  visible: boolean;
}

export interface StageLayoutCardProps {
  card: StageLayoutCardConfig;
  cornerRadius: number;
  settings: PresenterSettings;
  appMode: 'scripture' | 'presentation';
  slide: ISlide | null;
  prevSlide: ISlide | null;
  nextSlide: ISlide | null;
  verse: Verse | null;
  parallelVerse: Verse | null | undefined;
  multiVerses: Verse[] | null;
  isMultiVerseMode: boolean;
  relayStream: MediaStream | null;
  stageVideoRef: React.RefObject<HTMLVideoElement | null>;
}

const MiniSlidePreview: React.FC<{
  targetSlide: ISlide | null;
  label: string;
  settings: PresenterSettings;
  appMode: 'scripture' | 'presentation';
}> = ({ targetSlide, label, settings, appMode }) => {
  if (!targetSlide) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-stone-500 opacity-50 p-4">
        <span className="text-sm font-bold uppercase tracking-widest">{label}</span>
        <span className="text-xs mt-2">No Slide</span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col">
      <div className="absolute top-0 left-0 bg-stone-900/80 text-white text-[10px] font-bold uppercase tracking-widest px-3 py-1 z-10 rounded-br-xl shadow-lg border-b border-r border-white/10">
        {label}
      </div>
      <div className="flex-1 w-full h-full relative isolate pointer-events-none transform origin-top-left scale-[1]">
        <SlideDisplay
          isProjector={true}
          selectedSlide={targetSlide}
          settings={settings}
          appMode={appMode}
          isPreloading={true}
        />
      </div>
    </div>
  );
};

export const StageLayoutCard: React.FC<StageLayoutCardProps> = React.memo(({
  card,
  cornerRadius,
  settings,
  appMode,
  slide,
  prevSlide,
  nextSlide,
  verse,
  parallelVerse,
  multiVerses,
  isMultiVerseMode,
  relayStream,
  stageVideoRef,
}) => {
  const { t } = useTranslation();

  if (!card.visible) return null;

  const content = (() => {
    switch (card.id) {
      case 'current':
        return (
          <div className="relative w-full h-full overflow-hidden flex flex-col">
            <div className="absolute top-0 left-0 bg-accent/80 text-white text-[10px] font-bold uppercase tracking-widest px-3 py-1 z-10 rounded-br-xl shadow-lg">
              {t('stage_current_slide', 'Current Slide')}
            </div>
            <div className="flex-1 w-full h-full relative isolate pointer-events-none">
              {/* @harness-ignore: card-video-autoplay (live WebRTC relayStream output on Stage Monitor) */}
              {relayStream ? (
                <video
                  ref={stageVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <SlideDisplay
                  isProjector={true}
                  activeVerse={verse}
                  selectedSlide={slide}
                  parallelVerse={parallelVerse}
                  multiVerses={multiVerses}
                  isMultiVerseMode={isMultiVerseMode}
                  appMode={appMode}
                  settings={settings}
                  isMuted={true}
                />
              )}
            </div>
          </div>
        );
      case 'next':
        return (
          <MiniSlidePreview
            targetSlide={nextSlide}
            label={t('stage_next_slide', 'Next Slide')}
            settings={settings}
            appMode={appMode}
          />
        );
      case 'prev':
        return (
          <MiniSlidePreview
            targetSlide={prevSlide}
            label={t('stage_prev_slide', 'Previous Slide')}
            settings={settings}
            appMode={appMode}
          />
        );
      case 'sound': {
        const audioSettings = slide?.type === 'normal' ? (slide as ICanvasSlide).audio : null;
        return (
          <div className="w-full h-full flex flex-col items-center justify-center text-stone-300 p-6 bg-stone-900/50">
            <span className="text-sm font-bold uppercase tracking-widest text-stone-500 mb-2">
              {t('stage_sound_card', 'Sound Card')}
            </span>
            {audioSettings?.path || audioSettings?.filename ? (
              <div className="text-center">
                <p className="text-xs text-accent uppercase tracking-widest">{t('audio_playing', 'Audio Attached')}</p>
              </div>
            ) : (
              <span className="text-xs opacity-50">No Audio</span>
            )}
          </div>
        );
      }
      default:
        return null;
    }
  })();

  return (
    <div
      className="bg-black border border-white/10 overflow-hidden shadow-2xl flex relative"
      style={{
        gridColumn: `span ${card.w}`,
        gridRow: `span ${card.h}`,
        borderRadius: `${cornerRadius}px`,
      }}
    >
      {content}
    </div>
  );
});

StageLayoutCard.displayName = 'StageLayoutCard';
