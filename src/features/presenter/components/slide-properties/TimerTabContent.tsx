// @harness-ignore: silent-catch-ui (non-blocking background/best-effort fallback logged to console)
import React, { useState } from 'react';
import { Type, Clock, Plus, Palette, Zap } from 'lucide-react';
import { cn } from '@/core/utils/cn';
import { ISlide, ITimerSettings, ITimerSlide, ICanvasSlide } from '@/core/types';
import { ModalType } from '@/core/store/modalStore';
import type { TFunction } from 'i18next';
import { MediaPersistenceService } from '../../services/MediaPersistenceService';
import { usePresentationStore } from '../../store/presentationStore';
import IconButton from '@/shared/ui/IconButton';
import {
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { TimerTriggerItem } from './TimerTriggerItem';
import { TimerPaletteSection, TimerPlaylistSection } from './TimerTabSections';

interface ITimerTabContentProps {
    selectedSlide: ISlide;
    updateTimerSettings: (id: string, updates: Partial<ITimerSettings>) => void;
    openModal: (type: ModalType, props?: Record<string, unknown>) => void;
    t: TFunction;
}

const EMPTY_SLIDES: ISlide[] = [];
const TIMER_STYLES = [
    'minimal_ring', 'modern_bold', 'serene', 'brutalist', 'neon_cyber',
    'aurora', 'old_digital', 'flip_clock', 'neo_brutalist', 'vhs_crt',
] as const;

export const TimerTabContent: React.FC<ITimerTabContentProps> = ({
    selectedSlide, updateTimerSettings, openModal, t,
}) => {
    const slides = usePresentationStore(state => state.activePresentation?.slides ?? EMPTY_SLIDES);

    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const [localMins, setLocalMins] = useState<string | null>(null);
    const [localSecs, setLocalSecs] = useState<string | null>(null);

    if (selectedSlide.type !== 'normal' && selectedSlide.type !== 'timer') return null;

    const ts = selectedSlide.type === 'normal'
        ? (selectedSlide as ICanvasSlide).timerSettings
        : selectedSlide.type === 'timer'
            ? (selectedSlide as ITimerSlide)
            : undefined;

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            const playlist = ts?.playlist || [];
            const oldIndex = playlist.findIndex((_, i) => `${playlist[i]}-${i}` === active.id);
            const newIndex = playlist.findIndex((_, i) => `${playlist[i]}-${i}` === over.id);
            if (oldIndex !== -1 && newIndex !== -1) {
                updateTimerSettings(selectedSlide.id, { playlist: arrayMove(playlist, oldIndex, newIndex) });
            }
        }
    };

    const handleDropFromMediaPool = async (e: React.DragEvent) => {
        e.preventDefault();
        try {
            const dataStr = e.dataTransfer.getData('application/json');
            if (dataStr) {
                const data = JSON.parse(dataStr);
                if (data.source === 'media-pool' && data.media?.type === 'audio') {
                    const current = ts?.playlist || [];
                    updateTimerSettings(selectedSlide.id, { playlist: [...current, data.media.id] });
                    return;
                }
            }

            const files = e.dataTransfer.files;
            if (files && files.length > 0) {
                const audioFiles = Array.from(files).filter(f => f.type.startsWith('audio/'));
                if (audioFiles.length === 0) return;

                const batchItems = audioFiles.map(file => ({
                    file,
                    path: (file as File & { path?: string }).path || undefined,
                    type: 'audio' as const
                }));
                const newIds = (await MediaPersistenceService.importMediaBatch(batchItems)).filter((id): id is string => Boolean(id));
                if (newIds.length > 0) {
                    updateTimerSettings(selectedSlide.id, { playlist: [...(ts?.playlist || []), ...newIds] });
                }
            }
        } catch (err) {
            console.error('Failed to drop audio:', err);
        }
    };

    const handleReplaceAudio = (index: number) => {
        openModal(ModalType.AUDIO_PICKER, {
            type: 'audio',
            multi: false,
            onSelect: (ids: string[]) => {
                if (ids.length > 0) {
                    const current = [...(ts?.playlist || [])];
                    current[index] = ids[0];
                    updateTimerSettings(selectedSlide.id, { playlist: current });
                }
            }
        });
    };

    return (
        <div className="pb-4 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="space-y-4">
                <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-stone-400" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-stone-500">{t('duration', 'Duration')}</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div className="bg-black/20 p-4 rounded-2xl border border-white/5 space-y-2 group hover:border-white/10 transition-colors">
                        <span className="text-[9px] font-bold uppercase tracking-widest text-stone-600 block group-hover:text-stone-400 transition-colors">{t('minutes', 'Minutes')}</span>
                        <input
                            type="text"
                            inputMode="numeric"
                            value={localMins !== null ? localMins : Math.floor((ts?.duration || 0) / 60)}
                            placeholder="0"
                            onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9]/g, '');
                                setLocalMins(val);
                                const mins = parseInt(val) || 0;
                                const secs = (ts?.duration || 0) % 60;
                                updateTimerSettings(selectedSlide.id, { duration: mins * 60 + secs });
                            }}
                            onBlur={() => setLocalMins(null)}
                            className="w-full bg-transparent text-sm font-mono font-bold text-white focus:outline-none placeholder:text-white/10"
                        />
                    </div>
                    <div className="bg-black/20 p-4 rounded-2xl border border-white/5 space-y-2 group hover:border-white/10 transition-colors">
                        <span className="text-[9px] font-bold uppercase tracking-widest text-stone-600 block group-hover:text-stone-400 transition-colors">{t('seconds', 'Seconds')}</span>
                        <input
                            type="text"
                            inputMode="numeric"
                            value={localSecs !== null ? localSecs : (ts?.duration || 0) % 60}
                            placeholder="0"
                            onChange={(e) => {
                                const val = e.target.value.replace(/[^0-9]/g, '');
                                setLocalSecs(val);
                                let secs = parseInt(val) || 0;
                                if (secs > 59) secs = 59;
                                const mins = Math.floor((ts?.duration || 0) / 60);
                                updateTimerSettings(selectedSlide.id, { duration: mins * 60 + secs });
                            }}
                            onBlur={() => setLocalSecs(null)}
                            className="w-full bg-transparent text-sm font-mono font-bold text-white focus:outline-none placeholder:text-white/10"
                        />
                    </div>
                </div>
            </div>

            <div className="space-y-4">
                <div className="flex items-center gap-2">
                    <Palette className="w-3.5 h-3.5 text-stone-400" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-stone-500">{t('style', 'Visual Style')}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                    {TIMER_STYLES.map((style) => (
                        <button
                            key={style}
                            type="button"
                            onClick={() => updateTimerSettings(selectedSlide.id, { style: style as ITimerSettings['style'] })}
                            className={cn(
                                "px-3 py-3 rounded-xl border text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer apple-press",
                                ts?.style === style ? "bg-orange-500/20 border-orange-500/40 text-orange-400 shadow-lg shadow-orange-500/10" : "bg-white/3 border-white/5 text-stone-500 hover:border-white/10 hover:text-stone-300"
                            )}
                        >
                            {style.replace('_', ' ')}
                        </button>
                    ))}
                </div>
            </div>

            <div className="space-y-4">
                <div className="flex items-center gap-2">
                    <Type className="w-3.5 h-3.5 text-stone-400" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-stone-500">{t('text_content', 'Text Content')}</span>
                </div>
                <div className="space-y-3">
                    <div className="bg-black/20 p-4 rounded-2xl border border-white/5 hover:border-white/10 transition-colors">
                        <span className="text-[9px] font-bold uppercase tracking-widest text-stone-600 block mb-2">{t('prefix', 'Title')}</span>
                        <input
                            type="text"
                            placeholder={t('prefix_placeholder', 'e.g. Starting in...')}
                            value={ts?.prefix || ''}
                            onChange={(e) => updateTimerSettings(selectedSlide.id, { prefix: e.target.value })}
                            className="w-full bg-transparent text-sm font-bold text-white focus:outline-none placeholder:text-stone-700"
                        />
                    </div>
                    {(ts?.style === 'serene' || ts?.style === 'neo_brutalist') && (
                        <div className="bg-black/20 p-4 rounded-2xl border border-white/5 hover:border-white/10 transition-colors">
                            <span className="text-[9px] font-bold uppercase tracking-widest text-stone-600 block mb-2">{t('subtitle', 'Subtitle')}</span>
                            <input
                                type="text"
                                placeholder={t('subtitle_placeholder', 'e.g. Please take your seats')}
                                value={ts?.subtitle || ''}
                                onChange={(e) => updateTimerSettings(selectedSlide.id, { subtitle: e.target.value })}
                                className="w-full bg-transparent text-sm font-bold text-white focus:outline-none placeholder:text-stone-700"
                            />
                        </div>
                    )}
                </div>
            </div>

            <TimerPaletteSection ts={ts} slideId={selectedSlide.id} updateTimerSettings={updateTimerSettings} t={t} />

            <TimerPlaylistSection
                playlist={ts?.playlist || []}
                slideId={selectedSlide.id}
                sensors={sensors}
                onDragEnd={handleDragEnd}
                onDropFromMediaPool={handleDropFromMediaPool}
                onReplaceAudio={handleReplaceAudio}
                updateTimerSettings={updateTimerSettings}
                openModal={openModal}
                t={t}
            />

            <div className="space-y-4 border-t border-white/5 pt-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Zap className="w-3.5 h-3.5 text-stone-400" />
                        <span className="text-[10px] font-black uppercase tracking-widest text-stone-500">{t('triggers_actions', 'Triggers & Actions')}</span>
                    </div>
                    <IconButton
                        icon={<Plus className="w-4 h-4" />}
                        onClick={() => {
                            const current = ts?.triggers || [];
                            updateTimerSettings(selectedSlide.id, {
                                triggers: [...current, {
                                    id: crypto.randomUUID(),
                                    type: 'on_end',
                                    actions: [{ id: crypto.randomUUID(), type: 'next_slide' }]
                                }]
                            });
                        }}
                        variant="ghost"
                        size="xs"
                        label={t('add_trigger', 'Add Trigger')}
                    />
                </div>
                {(ts?.triggers || []).map((trigger, idx) => (
                    <TimerTriggerItem
                        key={trigger.id || idx}
                        trigger={trigger}
                        idx={idx}
                        ts={ts}
                        selectedSlideId={selectedSlide.id}
                        updateTimerSettings={updateTimerSettings}
                        sensors={sensors}
                        openModal={openModal}
                        t={t}
                        slides={slides}
                    />
                ))}
            </div>
        </div>
    );
};
