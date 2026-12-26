import { useState, useEffect, useRef, useCallback } from 'react';
import { ITimerSettings, ITimerAction } from '@/core/types/timer';
import { audioService } from '@/features/presenter/services/AudioService';
import { LiveSyncService } from '@/core/services/liveSyncService';
import { IpcService } from '@/core/services/ipcService';
import { playSynthesizedTone } from '../utils/timerAudioSynthesizer';

function abortableWait(ms: number, signal?: AbortSignal): Promise<boolean> {
    if (ms <= 0) return Promise.resolve(!signal?.aborted);
    if (signal?.aborted) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
        const onAbort = () => {
            clearTimeout(timer);
            resolve(false);
        };
        const timer = setTimeout(() => {
            signal?.removeEventListener('abort', onAbort);
            resolve(true);
        }, ms);
        signal?.addEventListener('abort', onAbort, { once: true });
    });
}

export const useTimerCore = (
    id: string,
    settings: ITimerSettings,
    isLive: boolean,
    isProjector: boolean = false,
    isPreloading: boolean = false
) => {
    const [timeLeft, setTimeLeft] = useState(settings.duration);
    const [isPaused, setIsPaused] = useState(false);
    const [showFlash, setShowFlash] = useState(false);
    const timeLeftRef = useRef(settings.duration);
    const keyResolvers = useRef<Map<string, (key: string) => void>>(new Map());
    const firedTriggers = useRef<Set<string>>(new Set());
    const settingsRef = useRef(settings);
    const lifecycleAbortRef = useRef<AbortController | null>(null);

    useEffect(() => {
        settingsRef.current = settings;
    }, [settings]);

    useEffect(() => {
        const controller = new AbortController();
        lifecycleAbortRef.current = controller;
        const resolvers = keyResolvers.current;
        return () => {
            controller.abort();
            resolvers.clear();
        };
    }, [id, isLive, isPreloading]);

    useEffect(() => {
        timeLeftRef.current = settings.duration;
        setTimeLeft(settings.duration);
        setIsPaused(false);
        firedTriggers.current.clear();
    }, [id, settings.duration]);

    useEffect(() => {
        if (!isLive) {
            timeLeftRef.current = settings.duration;
            setTimeLeft(settings.duration);
            setIsPaused(false);
            firedTriggers.current.clear();
        }
    }, [settings.duration, isLive]);

    useEffect(() => {
        if (!isLive) return;
        const unsub = LiveSyncService.onTimerCommand(({ slideId, command }) => {
            if (slideId !== id) return;
            if (command === 'pause') setIsPaused(true);
            else if (command === 'resume') setIsPaused(false);
            else if (command === 'toggle') setIsPaused(prev => !prev);
        });
        return unsub;
    }, [id, isLive]);

    const runSequence = useCallback(async (actions: ITimerAction[]) => {
        const isMaster = isProjector || !IpcService.isElectron();
        if (!isLive || !isMaster || isPreloading) return;

        const signal = lifecycleAbortRef.current?.signal;

        for (const action of actions) {
            if (signal?.aborted) return;

            if (action.type === 'wait') {
                const duration = (action.payload.duration || 0) * 1000;
                const completed = await abortableWait(duration, signal);
                if (!completed) return;
                continue;
            }

            if (action.type === 'key_halt') {
                const targetKey = action.payload.key || 'Enter';
                const resumed = await new Promise<boolean>((resolve) => {
                    if (signal?.aborted) {
                        resolve(false);
                        return;
                    }
                    const resolverId = crypto.randomUUID();
                    const onAbort = () => {
                        keyResolvers.current.delete(resolverId);
                        resolve(false);
                    };
                    signal?.addEventListener('abort', onAbort, { once: true });
                    keyResolvers.current.set(resolverId, (pressedKey) => {
                        if (pressedKey.toLowerCase() === targetKey.toLowerCase()) {
                            keyResolvers.current.delete(resolverId);
                            signal?.removeEventListener('abort', onAbort);
                            resolve(true);
                        }
                    });
                });
                if (!resumed || signal?.aborted) return;
                continue;
            }

            if (action.type === 'next_slide') {
                LiveSyncService.sendTimerAction('next_slide');
                if (!(await abortableWait(100, signal))) return;
            } else if (action.type === 'prev_slide') {
                LiveSyncService.sendTimerAction('prev_slide');
                if (!(await abortableWait(100, signal))) return;
            } else if (action.type === 'navigate_to' && action.payload?.slideId) {
                LiveSyncService.sendTimerAction('navigate_to', { slideId: action.payload.slideId });
                if (!(await abortableWait(100, signal))) return;
            }

            if (signal?.aborted) return;

            switch (action.type) {
                case 'apply_override':
                    LiveSyncService.sendTimerAction('override', action.payload?.override || 'blackout');
                    break;
                case 'close_override':
                    LiveSyncService.sendTimerAction('override', null);
                    break;
                case 'blackout':
                    LiveSyncService.sendTimerAction('override', 'blackout');
                    break;
                case 'play_sound': {
                    const soundId = action.payload.soundId || 'ring_default';
                    const mediaId = action.payload.mediaId;
                    if (mediaId) {
                        void audioService.playScope({
                            id: `timer-audio-${id}-${action.id}`,
                            presentationId: '',
                            startSlideId: id,
                            endSlideId: id,
                            fileId: mediaId,
                            volume: action.payload?.volume ?? 1,
                            loop: false
                        });
                    } else {
                        playSynthesizedTone(soundId);
                    }
                    break;
                }
                case 'flash':
                    setShowFlash(true);
                    void abortableWait(500, signal).then((ok) => {
                        if (ok) setShowFlash(false);
                    });
                    break;
                case 'change_bg':
                    if (action.payload?.background) {
                        LiveSyncService.sendTimerAction('change_bg', {
                            slideId: id,
                            background: action.payload.background,
                        });
                    }
                    break;
                case 'volume_fade':
                    audioService.stopAll(action.payload.duration ?? 0.5);
                    break;
            }
        }
    }, [id, isLive, isProjector, isPreloading]);

    const handleEndAction = useCallback(() => {
        const isMaster = isProjector || !IpcService.isElectron();
        if (!isLive || !isMaster || isPreloading) return;
        if (settingsRef.current.endAction === 'loop') {
            timeLeftRef.current = settingsRef.current.duration;
            setTimeLeft(settingsRef.current.duration);
            firedTriggers.current.clear();
        } else if (settingsRef.current.endAction === 'next') {
            LiveSyncService.sendTimerAction('next_slide');
        }
    }, [isLive, isProjector, isPreloading]);

    useEffect(() => {
        if (!isLive || isPreloading) return;

        const interval = setInterval(() => {
            if (isPaused) return;

            const currentSettings = settingsRef.current;
            const remaining = Math.max(0, timeLeftRef.current - 1);
            timeLeftRef.current = remaining;
            setTimeLeft(remaining);

            if (currentSettings.triggers) {
                const elapsedFromStart = currentSettings.duration - remaining;
                for (const trigger of currentSettings.triggers) {
                    let shouldFire = false;
                    switch (trigger.type) {
                        case 'on_start':
                        case 'start' as string:
                            if (elapsedFromStart <= 1) shouldFire = true;
                            break;
                        case 'on_end':
                        case 'finish' as string:
                            if (remaining === 0) shouldFire = true;
                            break;
                        case 'remaining':
                            if ('value' in trigger && remaining === trigger.value) shouldFire = true;
                            break;
                        case 'elapsed':
                            if ('value' in trigger && elapsedFromStart === trigger.value) shouldFire = true;
                            break;
                        case 'percentage':
                            if ('value' in trigger && currentSettings.duration > 0) {
                                shouldFire = ((elapsedFromStart / currentSettings.duration) * 100) >= trigger.value;
                            }
                            break;
                    }

                    if (shouldFire && !firedTriggers.current.has(trigger.id)) {
                        firedTriggers.current.add(trigger.id);
                        void runSequence(trigger.actions);
                    }
                }
            }

            if (remaining === 0) {
                clearInterval(interval);
                const signal = lifecycleAbortRef.current?.signal;
                void abortableWait(50, signal).then((ok) => {
                    if (ok) handleEndAction();
                });
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [isLive, id, isPreloading, isPaused, runSequence, handleEndAction]);

    useEffect(() => {
        const isMaster = isProjector || !IpcService.isElectron();
        if (!isLive || !isMaster || isPreloading) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            keyResolvers.current.forEach(resolve => resolve(e.key));
            if (settingsRef.current.triggers) {
                settingsRef.current.triggers
                    .filter(t => t.type === 'on_keypress' && t.triggerValue === e.key)
                    .forEach(trigger => {
                        void runSequence(trigger.actions);
                    });
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isLive, isProjector, isPreloading, runSequence]);

    const formatTime = useCallback((seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }, []);

    return {
        timeLeft,
        isPaused,
        showFlash,
        formatTime,
    };
};
