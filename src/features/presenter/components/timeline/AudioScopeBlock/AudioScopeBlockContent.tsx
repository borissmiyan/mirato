import React from 'react';
import { TFunction } from 'i18next';
import { cn } from '@/core/utils/cn';
import { IAudioScope, HymnalAudioVariant } from '@/core/types';
import { Music, Mic, Repeat, ArrowRightLeft, AlertCircle } from 'lucide-react';
import { gainToDb, dbToGain } from '@/core/utils/audioUtils';
import { AudioWaveform } from './AudioWaveform';
import { AudioVolumeBadge, AudioFadeHandles } from './AudioControls';

export interface AudioScopeBlockContentProps {
    scope: IAudioScope;
    updateAudioScope: (id: string, updates: Partial<IAudioScope>) => void;
    onFadeInToggle: (e: React.PointerEvent) => void;
    onFadeOutToggle: (e: React.PointerEvent) => void;
    onLeftHandleDown: (e: React.PointerEvent) => void;
    onRightHandleDown: (e: React.PointerEvent) => void;
    t: TFunction;
    isEditingVolume: boolean;
    volumeInputValue: string;
    onVolumeBadgeDown: (e: React.PointerEvent) => void;
    setVolumeInputValue: (val: string) => void;
    setIsEditingVolume: (val: boolean) => void;
    hasNextScope: boolean;
    displayName: string;
    isMissing?: boolean;
    hymnAudioVariant?: HymnalAudioVariant | null;
}

export const AudioScopeBlockContent = React.memo(({
    scope,
    updateAudioScope,
    onFadeInToggle,
    onFadeOutToggle,
    onLeftHandleDown,
    onRightHandleDown,
    t,
    isEditingVolume,
    volumeInputValue,
    onVolumeBadgeDown,
    setVolumeInputValue,
    setIsEditingVolume,
    hasNextScope,
    displayName,
    isMissing,
    hymnAudioVariant,
}: AudioScopeBlockContentProps) => (
    <>
        {!isMissing && <AudioWaveform scope={scope} updateAudioScope={updateAudioScope} />}

        <AudioFadeHandles
            onFadeInDown={onFadeInToggle}
            onFadeOutDown={onFadeOutToggle}
            onLeftHandleDown={onLeftHandleDown}
            onRightHandleDown={onRightHandleDown}
            fadeInActive={(scope.crossfadeSettings?.fadeInDuration || 0) > 0}
            fadeOutActive={(scope.crossfadeSettings?.fadeOutDuration || 0) > 0}
            fadeInTitle={`${t('fade_in')}: ${scope.crossfadeSettings?.fadeInDuration?.toFixed(1) || 0}s`}
            fadeOutTitle={`${t('fade_out')}: ${scope.crossfadeSettings?.fadeOutDuration?.toFixed(1) || 0}s`}
        />

        <div className="absolute top-1 right-1 flex items-center gap-1 z-20">
            {scope.loop && (
                <div className="bg-stone-900 p-1 rounded-xl border border-white/5 shadow-lg">
                    <Repeat className="w-3 h-3 text-purple-300" />
                </div>
            )}
            <AudioVolumeBadge
                scope={scope}
                isEditingVolume={isEditingVolume}
                volumeInputValue={volumeInputValue}
                onVolumeBadgeDown={onVolumeBadgeDown}
                onToggleMute={(e) => {
                    e.stopPropagation();
                    updateAudioScope(scope.id, { isMuted: !scope.isMuted });
                }}
                onVolumeClick={(e) => {
                    e.stopPropagation();
                    setVolumeInputValue(gainToDb(scope.volume ?? 1.0));
                    setIsEditingVolume(true);
                }}
                onVolumeInputChange={(e) => setVolumeInputValue(e.target.value)}
                onVolumeBlur={() => {
                    if (!isNaN(parseFloat(volumeInputValue))) {
                        updateAudioScope(scope.id, { volume: dbToGain(parseFloat(volumeInputValue)) });
                    }
                    setIsEditingVolume(false);
                }}
                onVolumeKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        if (!isNaN(parseFloat(volumeInputValue))) {
                            updateAudioScope(scope.id, { volume: dbToGain(parseFloat(volumeInputValue)) });
                        }
                        setIsEditingVolume(false);
                    }
                    if (e.key === 'Escape') setIsEditingVolume(false);
                }}
            />
        </div>

        <div className="absolute top-1 left-9 z-20 opacity-0 group-hover/scope:opacity-100 transition-opacity flex items-center gap-1">
            {hasNextScope && (
                <div className="p-1 bg-amber-500/80 text-black border border-amber-500/30 rounded-xl shadow-lg animate-pulse">
                    <ArrowRightLeft className="w-3 h-3" />
                </div>
            )}
        </div>

        <div className="absolute bottom-1.5 left-2.5 right-2.5 z-10 flex items-center gap-1.5 pointer-events-none transition-opacity min-w-0 opacity-60 group-hover/scope:opacity-90">
            {isMissing ? (
                <AlertCircle className="w-2.5 h-2.5 shrink-0 text-red-400" />
            ) : hymnAudioVariant === 'plus' ? (
                <Mic className="w-2.5 h-2.5 shrink-0 text-amber-300" />
            ) : (
                <Music className="w-2.5 h-2.5 shrink-0 text-purple-300" />
            )}
            <span className={cn(
                "text-[10px] font-medium tracking-tight min-w-0 overflow-hidden text-ellipsis whitespace-nowrap",
                isMissing ? "text-red-400" : "text-white"
            )}>
                {displayName} {isMissing && `(${t('file_missing', 'Missing')})`}
            </span>
            {hymnAudioVariant && (
                <span className={cn(
                    "shrink-0 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider border",
                    hymnAudioVariant === 'plus'
                        ? "bg-amber-500/20 text-amber-300 border-amber-500/35"
                        : "bg-purple-500/20 text-purple-200 border-purple-400/25"
                )}>
                    {hymnAudioVariant === 'plus' ? t('audio_variant_plus', 'Плюс') : t('audio_variant_minus', 'Минус')}
                </span>
            )}
        </div>
    </>
));

AudioScopeBlockContent.displayName = 'AudioScopeBlockContent';
