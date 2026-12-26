import React from 'react';
import { Music, Palette, Import } from 'lucide-react';
import type { TFunction } from 'i18next';
import { ITimerSettings, ITimerSlide } from '@/core/types';
import { ModalType } from '@/core/store/modalStore';
import { PlaylistItemRow } from './PlaylistItemRow';
import IconButton from '@/shared/ui/IconButton';
import {
    DndContext,
    closestCenter,
    DragEndEvent,
    SensorDescriptor,
    SensorOptions,
} from '@dnd-kit/core';
import {
    SortableContext,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { TimerFillPicker } from './TimerFillPicker';

export const TIMER_STYLE_COLORS: Record<string, Record<string, string>> = {
    minimal_ring: { ring: '#f97316', timerText: '#1c1917', title: '#78716c' },
    modern_bold: { accent: '#f97316', timerText: '#ffffff', title: '#ffffffb3', subtitle: '#ffffff80' },
    serene: { accent: '#f97316', timerText: '#1c1917', title: '#44403c', subtitle: '#78716c' },
    brutalist: { rightPanel: '#ffea00', badge: '#ff4b4b', border: '#111111', timerText: '#111111', title: '#ffffff', subtitle: '#111111' },
    neon_cyber: { accent: '#2563eb', timerText: '#d946ef', title: '#d946ef', subtitle: '#d946ef' },
    aurora: { accent: '#9333ea', accent2: '#14b8a6', timerText: '#ffffff', title: '#ffffff99', subtitle: '#ffffff80' },
    old_digital: { panel: '#0a0202', border: '#1a1a1a', timerText: '#ef4444', title: '#ef4444', subtitle: '#ef4444' },
    flip_clock: { panel: '#27272a', timerText: '#e4e4e7', title: '#ffffff', subtitle: '#ffffff' },
    neo_brutalist: { badge: '#fbbf24', border: '#000000', cardBackground: '#ffffff', shadow: '#000000', timerText: '#000000', title: '#000000', subtitle: '#000000' },
    vhs_crt: { accent: '#00ff00', timerText: '#ffffff', title: '#ffffff', subtitle: '#ffffff' },
};

interface TimerPaletteSectionProps {
    ts: ITimerSettings | ITimerSlide | undefined;
    slideId: string;
    updateTimerSettings: (id: string, updates: Partial<ITimerSettings>) => void;
    t: TFunction;
}

export const TimerPaletteSection: React.FC<TimerPaletteSectionProps> = ({
    ts, slideId, updateTimerSettings, t,
}) => {
    const currentStyle = ts?.style || '';
    const styleConfig = TIMER_STYLE_COLORS[currentStyle] || {};
    const activeColors = Object.keys(styleConfig);
    if (activeColors.length === 0) return null;

    return (
        <div className="space-y-4 pt-4 border-t border-white/5">
            <div className="flex items-center gap-2">
                <Palette className="w-3.5 h-3.5 text-stone-400" />
                <span className="text-[10px] font-black uppercase tracking-widest text-stone-500">
                    {t('custom_colors', 'Style Palette')}
                </span>
            </div>
            <div className="grid grid-cols-1 gap-3">
                {activeColors.map((colorKey) => {
                    const propKey = `${currentStyle}_${colorKey}`;
                    return (
                        <TimerFillPicker
                            key={propKey}
                            label={colorKey.replace(/([A-Z])/g, ' $1')}
                            fill={ts?.customFills?.[propKey]}
                            defaultColor={styleConfig[colorKey]}
                            onChange={(fill) => {
                                const newFills = { ...(ts?.customFills || {}), [propKey]: fill };
                                updateTimerSettings(slideId, { customFills: newFills });
                            }}
                        />
                    );
                })}
            </div>
        </div>
    );
};

interface TimerPlaylistSectionProps {
    playlist: string[];
    slideId: string;
    sensors: SensorDescriptor<SensorOptions>[];
    onDragEnd: (event: DragEndEvent) => void;
    onDropFromMediaPool: (e: React.DragEvent) => void;
    onReplaceAudio: (index: number) => void;
    updateTimerSettings: (id: string, updates: Partial<ITimerSettings>) => void;
    openModal: (type: ModalType, props?: Record<string, unknown>) => void;
    t: TFunction;
}

export const TimerPlaylistSection: React.FC<TimerPlaylistSectionProps> = ({
    playlist, slideId, sensors, onDragEnd, onDropFromMediaPool,
    onReplaceAudio, updateTimerSettings, openModal, t,
}) => (
    <div className="space-y-4 pt-4 border-t border-white/5">
        <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
                <Music className="w-3.5 h-3.5 text-stone-400" />
                <span className="text-[10px] font-black uppercase tracking-widest text-stone-500">
                    {t('playlist', 'Playlist')}
                </span>
            </div>
            <IconButton
                icon={<Import className="w-4 h-4" />}
                onClick={() => openModal(ModalType.AUDIO_PICKER, {
                    type: 'audio',
                    multi: true,
                    onSelect: (ids: string[]) => {
                        updateTimerSettings(slideId, { playlist: Array.from(new Set([...playlist, ...ids])) });
                    }
                })}
                variant="primary"
                size="xs"
                label={t('import_file', 'Import File')}
            />
        </div>
        <div
            onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={onDropFromMediaPool}
            className="bg-black/40 border border-white/5 rounded-3xl overflow-hidden shadow-inner min-h-[100px]"
        >
            {playlist.length > 0 ? (
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                    <SortableContext items={playlist.map((id, index) => `${id}-${index}`)} strategy={verticalListSortingStrategy}>
                        <div className="divide-y divide-white/5">
                            {playlist.map((id, index) => (
                                <PlaylistItemRow
                                    key={`${id}-${index}`}
                                    id={id}
                                    index={index}
                                    onRemove={(idx) => {
                                        const p = [...playlist];
                                        p.splice(idx, 1);
                                        updateTimerSettings(slideId, { playlist: p });
                                    }}
                                    onReplace={onReplaceAudio}
                                    t={(key, fallback) => (fallback !== undefined ? t(key, fallback) : t(key)) as string}
                                />
                            ))}
                        </div>
                    </SortableContext>
                </DndContext>
            ) : (
                <div className="p-8 text-center">
                    <Music className="w-8 h-8 text-stone-800 mx-auto mb-3 opacity-50" strokeWidth={1.5} />
                    <p className="text-[10px] text-stone-600 font-bold uppercase tracking-widest">
                        {t('playlist_empty', 'Playlist Empty')}
                    </p>
                    <p className="text-[9px] text-stone-700 mt-1 uppercase tracking-tighter">
                        {t('dnd_audio_hint', 'Drop audio from Media Pool or System')}
                    </p>
                </div>
            )}
        </div>
    </div>
);
