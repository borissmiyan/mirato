// @harness-ignore: silent-catch-ui (non-blocking background/best-effort fallback logged to console)
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { IAudioScope } from '@/core/types';
import { db } from '@/core/db';
import { audioService } from '@/features/presenter/services/AudioService';

interface AudioWaveformProps {
    scope: IAudioScope;
    updateAudioScope: (id: string, updates: Partial<IAudioScope>) => void;
}

const BAR_WIDTH_PX = 2;
const BAR_STEP_PX = 3.5;

/**
 * Resamples raw waveform peaks to an exact pixel-density bar count via linear interpolation
 * so collapsed (128px) and expanded (1000px+) audio scopes keep the exact same crisp bar width.
 */
function resampleWaveform(peaks: number[], targetCount: number): number[] {
    if (peaks.length === 0 || targetCount <= 0) return [];
    if (targetCount === 1) return [peaks[0]];
    const out = new Array<number>(targetCount);
    const maxIdx = peaks.length - 1;
    for (let i = 0; i < targetCount; i++) {
        const pos = (i / (targetCount - 1)) * maxIdx;
        const lo = Math.floor(pos);
        const hi = Math.min(maxIdx, lo + 1);
        const frac = pos - lo;
        out[i] = peaks[lo] * (1 - frac) + peaks[hi] * frac;
    }
    return out;
}

export const AudioWaveform: React.FC<AudioWaveformProps> = React.memo(({ scope, updateAudioScope }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [containerWidth, setContainerWidth] = useState<number>(140);
    const [waveform, setWaveform] = useState<number[]>([]);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        const updateWidth = () => {
            const next = Math.max(40, Math.round(el.clientWidth || 140));
            setContainerWidth((prev) => (Math.abs(prev - next) >= 4 ? next : prev));
        };

        updateWidth();
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateWidth) : null;
        ro?.observe(el);
        return () => {
            ro?.disconnect();
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        const fetchWaveform = async () => {
            try {
                // Fetch dense peaks (240 points) so even wide expanded blocks stay crisp and detailed
                const points = await audioService.getWaveform(scope.fileId, 240);

                if (!isMounted) return;

                if (points) {
                    setWaveform(points);
                } else {
                    let exists = await db.mediaPool.get(scope.fileId);
                    if (!exists) {
                        exists = await db.mediaPool.where('path').equals(scope.fileId).first();
                    }

                    if (!exists && scope.fileName) {
                        exists = await db.mediaPool.where('name').equals(scope.fileName).first();
                        if (!exists) {
                            exists = await db.mediaPool.where('name').equals(scope.fileName.normalize('NFC')).first();
                        }
                    }

                    if (!isMounted) return;

                    if (exists) {
                        setWaveform([]);
                    } else {
                        try {
                            const normalizedName = scope.fileName?.normalize('NFC');
                            let match = await db.mediaPool.where('name').equals(scope.fileName || '').first();
                            if (!match && normalizedName) {
                                match = await db.mediaPool.where('name').equals(normalizedName).first();
                            }

                            if (match && match.path !== scope.fileId) {
                                updateAudioScope(scope.id, { fileId: match.id || match.path });
                            }
                        } catch (e) {
                            console.warn('[AudioWaveform] Auto-repair lookup failed:', e);
                        }
                    }
                }
            } catch (err) {
                console.warn('[AudioWaveform] Failed to load waveform:', err);
            }
        };

        fetchWaveform();
        return () => { isMounted = false; };
    }, [scope.fileId, scope.fileName, scope.id, updateAudioScope]);

    const barCount = Math.max(16, Math.min(480, Math.floor(containerWidth / BAR_STEP_PX)));

    // Single SVG path for all waveform bars — zero per-bar DOM nodes & constant 2px bar thickness at any width
    const waveformPath = useMemo(() => {
        if (waveform.length === 0) return '';
        const samples = resampleWaveform(waveform, barCount);
        const step = containerWidth / Math.max(1, samples.length);
        const halfBar = BAR_WIDTH_PX / 2;
        const parts: string[] = [];
        for (let i = 0; i < samples.length; i++) {
            const val = samples[i];
            const h = Math.max(4, val * 64);
            const yTop = 50 - h / 2;
            const x = i * step + Math.max(0, (step - BAR_WIDTH_PX) / 2);
            parts.push(`M${x.toFixed(1)} ${yTop.toFixed(1)}h${(halfBar * 2).toFixed(1)}v${h.toFixed(1)}h-${(halfBar * 2).toFixed(1)}Z`);
        }
        return parts.join('');
    }, [waveform, barCount, containerWidth]);

    const fadeInPx = Math.min(containerWidth * 0.25, (scope.crossfadeSettings?.fadeInDuration || 0) * 16);
    const fadeOutPx = Math.min(containerWidth * 0.25, (scope.crossfadeSettings?.fadeOutDuration || 0) * 16);

    return (
        <div ref={containerRef} className="absolute inset-0 w-full h-full pointer-events-none">
            <svg
                className="w-full h-full opacity-35 text-purple-400"
                viewBox={`0 0 ${containerWidth} 100`}
                preserveAspectRatio="none"
            >
                {/* Fade In Region */}
                {fadeInPx > 0 && (
                    <path
                        d={`M 0 100 L ${fadeInPx.toFixed(1)} 100 L 0 0 Z`}
                        fill="currentColor"
                        className="text-amber-400 opacity-60"
                    />
                )}
                {/* Fade Out Region */}
                {fadeOutPx > 0 && (
                    <path
                        d={`M ${containerWidth} 100 L ${(containerWidth - fadeOutPx).toFixed(1)} 100 L ${containerWidth} 0 Z`}
                        fill="currentColor"
                        className="text-amber-400 opacity-60"
                    />
                )}
                {waveformPath ? (
                    <path d={waveformPath} fill="currentColor" className="text-purple-300 opacity-75" />
                ) : (
                    <line
                        x1="0"
                        y1="50"
                        x2={containerWidth}
                        y2="50"
                        stroke="currentColor"
                        strokeWidth="1"
                        opacity="0.3"
                        strokeDasharray="3 4"
                    />
                )}
            </svg>
        </div>
    );
});

AudioWaveform.displayName = 'AudioWaveform';
