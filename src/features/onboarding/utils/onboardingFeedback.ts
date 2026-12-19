/**
 * Synthesizes a clean, warm studio "blink / chime" sound via Web Audio API
 * (C6 + G6 soft harmonic bell) with zero external audio assets.
 */
export function playCompletionChime(): void {
    try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
            void ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;

        // Primary crystalline bell tone (C6 = 1046.5 Hz)
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(1046.5, now);
        gain1.gain.setValueAtTime(0.0001, now);
        gain1.gain.linearRampToValueAtTime(0.14, now + 0.012);
        gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.48);

        // Warm fifth overtone (G6 = 1567.98 Hz, slight 45ms shimmer offset)
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(1567.98, now + 0.045);
        gain2.gain.setValueAtTime(0.0001, now + 0.045);
        gain2.gain.linearRampToValueAtTime(0.075, now + 0.06);
        gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now + 0.045);
        osc2.stop(now + 0.54);

        setTimeout(() => {
            void ctx.close().catch(() => {});
        }, 700);
    } catch {
        // Ignore audio errors in restricted/headless contexts
    }
}

/**
 * Triggers tactile haptic feedback (Electron macOS Force Touch trackpad if available,
 * falling back gracefully to Web Vibration API).
 */
export function triggerHapticFeedback(): void {
    try {
        const ipc = (window.electron?.ipcRenderer as unknown as {
            invoke?: (channel: string, ...args: unknown[]) => Promise<unknown>;
        })?.invoke;
        if (typeof ipc === 'function') {
            void ipc('system:haptic-feedback').catch(() => {});
        }
    } catch { /* ignore */ }

    try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(18);
        }
    } catch { /* ignore */ }
}
