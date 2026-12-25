import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLoadingStore } from '../store/loadingStore';
import { cn } from '@/core/utils/cn';
import { SplashStage, WITTY_LINES_EN, WITTY_LINES_RU } from './loadingScreenConstants';
import { LoadingLogoStack } from './LoadingLogoStack';
import './loadingScreen.css';

/**
 * Mirato Studio Loading Screen.
 * Zero-snap 3-layer transform architecture:
 * - Outer layer: silky bottom-to-center solid rise (runs once, never removed -> zero snap)
 * - Middle layer: continuous organic levitation starting from exact rest pose (paused in-place on reveal)
 * - Inner layer: click press & solid corner scatter past viewport edges (opacity remains 1)
 * Soft feathered SVG radial-gradient circular portal expands past all screen boundaries without hard borders.
 */
export const LoadingScreen: React.FC = () => {
  const { i18n } = useTranslation();
  const isLoaded = useLoadingStore((s) => s.isLoaded);
  const progress = useLoadingStore((s) => s.progress);
  const [shouldRender, setShouldRender] = useState(true);
  const [hasEntered, setHasEntered] = useState(false);
  const [stage, setStage] = useState<SplashStage>('enter');

  const isEnglish = Boolean(i18n?.language?.toLowerCase().startsWith('en'));
  const lines = isEnglish ? WITTY_LINES_EN : WITTY_LINES_RU;
  const [lineIndex, setLineIndex] = useState(() => Math.floor(Math.random() * WITTY_LINES_RU.length));

  // Remove initial HTML preloader immediately once React mounts
  useEffect(() => {
    const preloader = document.getElementById('splash-preloader');
    if (preloader) {
      preloader.remove();
    }
  }, []);

  // Mark entrance complete once all 3 cards have gently settled into place
  useEffect(() => {
    const enterTimer = setTimeout(() => {
      setHasEntered(true);
      setStage((prev) => (prev === 'enter' ? 'float' : prev));
    }, 1240);
    return () => clearTimeout(enterTimer);
  }, []);

  // Gently cycle witty phrases if initialization takes a few seconds
  useEffect(() => {
    if (stage === 'reveal') return;
    const cycleTimer = setInterval(() => {
      setLineIndex((prev) => (prev + 1) % lines.length);
    }, 2400);
    return () => clearInterval(cycleTimer);
  }, [stage, lines.length]);

  // Measured, unhurried exit choreography once both entrance and app init finish
  useEffect(() => {
    if (!isLoaded || !hasEntered) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    if (prefersReducedMotion) {
      const quickTimer = setTimeout(() => setShouldRender(false), 120);
      return () => clearTimeout(quickTimer);
    }

    const tApproach = setTimeout(() => setStage('approach'), 120);
    const tClick = setTimeout(() => setStage('click'), 900);
    const tReveal = setTimeout(() => setStage('reveal'), 1160);
    const tDone = setTimeout(() => setShouldRender(false), 2460);

    return () => {
      clearTimeout(tApproach);
      clearTimeout(tClick);
      clearTimeout(tReveal);
      clearTimeout(tDone);
    };
  }, [isLoaded, hasEntered]);

  if (!shouldRender) return null;

  const isClicking = stage === 'click';
  const isRevealing = stage === 'reveal';
  const showCursor = stage === 'approach' || stage === 'click' || stage === 'reveal';
  const displayProgress = isLoaded ? 100 : Math.min(100, Math.max(12, progress));
  const currentLine = lines[lineIndex % lines.length];

  const floatPlayState: React.CSSProperties = {
    animationPlayState: isRevealing ? 'paused' : 'running',
  };

  return (
    <div
      className={cn(
        'fixed inset-0 z-[10000] flex flex-col items-center justify-center select-none overflow-hidden',
        isRevealing && 'pointer-events-none'
      )}
    >
      {/* Solid studio backdrop with a soft, borderless expanding circular portal cutout */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="mirato-portal-soft-edge">
            <stop offset="0%" stopColor="black" stopOpacity="1" />
            <stop offset="68%" stopColor="black" stopOpacity="1" />
            <stop offset="86%" stopColor="black" stopOpacity="0.52" />
            <stop offset="100%" stopColor="black" stopOpacity="0" />
          </radialGradient>
          <mask id="mirato-splash-portal-mask">
            <rect width="100%" height="100%" fill="white" />
            <circle
              cx="50%"
              cy="50%"
              r="0"
              fill="url(#mirato-portal-soft-edge)"
              className={isRevealing ? 'mirato-portal-circle' : undefined}
            />
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill="#0c0a09"
          mask="url(#mirato-splash-portal-mask)"
        />
      </svg>

      {/* Subtle Warm Studio Ambient Glow */}
      <div
        className={cn(
          'fixed w-[540px] h-[540px] rounded-full pointer-events-none transition-opacity duration-700',
          isRevealing ? 'opacity-0' : 'opacity-100'
        )}
        style={{
          background:
            'radial-gradient(circle, rgba(237, 185, 0, 0.11) 0%, rgba(237, 185, 0, 0.03) 42%, rgba(12, 10, 9, 0) 72%)',
        }}
      />

      {/* Center Stage: 1-to-1 Mirato 3-Card Logo Stack */}
      <LoadingLogoStack
        isClicking={isClicking}
        isRevealing={isRevealing}
        showCursor={showCursor}
        floatPlayState={floatPlayState}
      />

      {/* Sculpted Warm-Gold Capsule Loading Indicator + Lighthearted Companion Text */}
      <div className="relative z-10 mt-9 flex flex-col items-center gap-3.5 will-change-transform mirato-loader-enter">
        <div
          className="flex flex-col items-center gap-3.5 will-change-transform transition-transform duration-[1150ms] ease-[cubic-bezier(0.22,0.61,0.36,1)]"
          style={{
            transform: isRevealing ? 'translate3d(0, 62vh, 0) scale(0.92)' : 'translate3d(0, 0, 0) scale(1)',
          }}
        >
          <div
            className="w-[200px] h-[12px] rounded-full p-[2.5px] bg-[var(--surface-track)]"
            style={{
              boxShadow:
                'inset 0 2px 5px rgba(0, 0, 0, 0.72), 0 1px 0 rgba(255, 255, 255, 0.06), 0 10px 28px rgba(0, 0, 0, 0.45)',
            }}
          >
            <div
              className="relative h-full w-full rounded-full overflow-hidden bg-accent origin-left transition-transform duration-300 ease-out will-change-transform"
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, displayProgress / 100))})`,
                boxShadow: '0 0 14px var(--accent-glow)',
              }}
            >
              {/* Top specular highlight for sculpted depth */}
              <div
                className="absolute inset-x-1 top-[1px] h-[2px] rounded-full opacity-60"
                style={{
                  background: 'linear-gradient(90deg, rgba(255,255,255,0.2), rgba(255,255,255,0.75), rgba(255,255,255,0.2))',
                }}
              />
              {/* Travelling sheen */}
              <div
                className="absolute inset-y-0 w-1/2 pointer-events-none mirato-loader-shimmer"
                style={{
                  background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)',
                }}
              />
            </div>
          </div>

          {/* Warm lighthearted companion text */}
          <p className="text-[13px] font-medium text-stone-400/90 tracking-normal text-center px-4">
            {currentLine}
          </p>
        </div>
      </div>
    </div>
  );
};
