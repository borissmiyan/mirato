import React from 'react';
import { useTranslation } from 'react-i18next';
import { Film, Upload, FolderOpen, Scissors, Volume2, VolumeX } from 'lucide-react';
import { cn } from '@/core/utils/cn';
import { Slider } from '@/shared/ui/Slider';
import { Button } from '@/shared/ui/Button';
import { ScrubbableInput } from './ScrubbableInput';
import { IVideoSettings } from '@/core/types';

interface VideoEmptyStateProps {
  onImportFile: () => void;
  onSelectFromPool: () => void;
}

export const VideoEmptyState: React.FC<VideoEmptyStateProps> = ({ onImportFile, onSelectFromPool }) => {
  const { t } = useTranslation();

  return (
    <div className="pb-4 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div className="flex flex-col items-center justify-center text-center gap-5 py-10">
        <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center border border-white/10">
          <Film className="w-8 h-8 text-stone-600" strokeWidth={1.5} />
        </div>
        <div className="space-y-1.5">
          <p className="text-[11px] text-stone-400 font-black uppercase tracking-[0.2em]">
            {t('no_video_selected', 'No Video Selected')}
          </p>
          <p className="text-[10px] text-stone-500 max-w-[200px] leading-relaxed">
            {t('video_source_hint', 'Import a video file or select one from the media pool')}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 w-full px-4">
          <Button variant="primary" size="md" className="w-full justify-center gap-2" onClick={onImportFile}>
            <Upload className="w-4 h-4" />
            {t('import_video', 'Import Video File')}
          </Button>
          <Button variant="secondary" size="md" className="w-full justify-center gap-2" onClick={onSelectFromPool}>
            <FolderOpen className="w-4 h-4" />
            {t('select_from_pool', 'Select from Media Pool')}
          </Button>
        </div>
      </div>
    </div>
  );
};

interface VideoAudioAndTrimSectionProps {
  settings: IVideoSettings;
  onUpdate: (updates: Partial<IVideoSettings>) => void;
  onApplyTrim: () => void;
  isTrimming: boolean;
}

export const VideoAudioAndTrimSection: React.FC<VideoAudioAndTrimSectionProps> = ({
  settings, onUpdate, onApplyTrim, isTrimming,
}) => {
  const { t } = useTranslation();

  return (
    <>
      <div className="space-y-3 px-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-1 h-3 bg-accent/60 rounded-full" />
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-stone-400">
              {t('volume', 'Volume')}
            </span>
          </div>
          <Button
            variant="ghost"
            size="xs"
            square
            onClick={() => onUpdate({ muted: !settings.muted })}
            className={settings.muted ? "bg-red-500/10 text-red-400 hover:text-red-300" : "text-stone-400"}
            aria-label={settings.muted ? t('unmute', 'Unmute') : t('mute', 'Mute')}
          >
            {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </Button>
        </div>
        <div className={cn(
          "bg-black/40 p-4 rounded-2xl border border-white/5 transition-opacity",
          settings.muted && "opacity-50 pointer-events-none"
        )}>
          <Slider
            mode="block"
            label={t('volume', 'Volume')}
            min={0} max={1} step={0.01}
            value={settings.volume ?? 1}
            onChange={(v) => onUpdate({ volume: v })}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />
        </div>
      </div>

      <div className="space-y-3 px-1">
        <div className="flex items-center gap-2">
          <div className="w-1 h-3 bg-accent/60 rounded-full" />
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-stone-400">
            {t('audio_transitions', 'Audio Transitions')}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-black/40 p-3.5 rounded-2xl border border-white/5 space-y-2.5 hover:border-white/10 transition-colors">
            <span className="text-[9px] font-bold uppercase tracking-widest text-stone-500 block px-0.5">
              {t('fade_in', 'Fade In')}
            </span>
            <ScrubbableInput
              value={settings.fadeInSeconds ?? 0}
              onChange={(v) => onUpdate({ fadeInSeconds: v })}
              min={0} max={10} step={0.1}
              className="bg-stone-900/50 rounded-xl px-3 py-2 border border-white/5"
            />
          </div>
          <div className="bg-black/40 p-3.5 rounded-2xl border border-white/5 space-y-2.5 hover:border-white/10 transition-colors">
            <span className="text-[9px] font-bold uppercase tracking-widest text-stone-500 block px-0.5">
              {t('fade_out', 'Fade Out')}
            </span>
            <ScrubbableInput
              value={settings.fadeOutSeconds ?? 0}
              onChange={(v) => onUpdate({ fadeOutSeconds: v })}
              min={0} max={10} step={0.1}
              className="bg-stone-900/50 rounded-xl px-3 py-2 border border-white/5"
            />
          </div>
        </div>
      </div>

      <div className="space-y-3 px-1">
        <div className="flex items-center gap-2">
          <div className="w-1 h-3 bg-accent/60 rounded-full" />
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-stone-400">
            <Scissors className="w-3 h-3 inline mr-1.5" />
            {t('trimming', 'Trimming')}
          </span>
        </div>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-black/40 p-3.5 rounded-2xl border border-white/5 space-y-2.5 hover:border-white/10 transition-colors">
              <span className="text-[9px] font-bold uppercase tracking-widest text-stone-500 block px-0.5">
                {t('trim_start', 'Start')}
              </span>
              <ScrubbableInput
                value={settings.trimStart ?? 0}
                onChange={(v) => onUpdate({ trimStart: v })}
                min={0} step={0.1}
                className="bg-stone-900/50 rounded-xl px-3 py-2 border border-white/5"
              />
            </div>
            <div className="bg-black/40 p-3.5 rounded-2xl border border-white/5 space-y-2.5 hover:border-white/10 transition-colors">
              <span className="text-[9px] font-bold uppercase tracking-widest text-stone-500 block px-0.5">
                {t('trim_end', 'End')}
              </span>
              <ScrubbableInput
                value={settings.trimEnd ?? 0}
                onChange={(v) => onUpdate({ trimEnd: v })}
                min={0} step={0.1}
                className="bg-stone-900/50 rounded-xl px-3 py-2 border border-white/5"
              />
            </div>
          </div>

          {(Boolean(settings.trimStart && settings.trimStart > 0) || Boolean(settings.trimEnd && settings.trimEnd > 0)) && (
            <Button variant="primary" size="md" onClick={onApplyTrim} disabled={isTrimming} className="w-full justify-center gap-2">
              <Scissors className={cn("w-4 h-4", isTrimming && "animate-pulse")} />
              {isTrimming ? t('trimming_wait', 'Applying Trim...') : t('apply_physical_trim', 'Apply Physical Trim')}
            </Button>
          )}
        </div>
      </div>
    </>
  );
};
