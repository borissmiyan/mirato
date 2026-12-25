import React from 'react';
import { cn } from '@/core/utils/cn';

interface LoadingLogoStackProps {
  isClicking: boolean;
  isRevealing: boolean;
  showCursor: boolean;
  floatPlayState: React.CSSProperties;
}

export const LoadingLogoStack: React.FC<LoadingLogoStackProps> = React.memo(({
  isClicking,
  isRevealing,
  showCursor,
  floatPlayState,
}) => {
  return (
    <div
      className="relative z-10 w-[220px] h-[164px] flex items-center justify-center"
      style={{ perspective: '900px' }}
    >
      {/* Card 3 — Back / Top Card (#FFD94D, 140x79) -> flies solidly past top-left */}
      <div className="absolute top-0 left-1/2 -ml-[70px] w-[140px] h-[79px] will-change-transform mirato-card-enter-back">
        <div className="w-full h-full will-change-transform mirato-card-float-back" style={floatPlayState}>
          <div
            className={cn(
              'w-full h-full rounded-[12px] border border-amber-200/35 will-change-transform transition-transform',
              isRevealing
                ? 'duration-[1250ms] ease-[cubic-bezier(0.22,0.61,0.36,1)]'
                : 'duration-200 ease-[cubic-bezier(0.34,1.4,0.64,1)]'
            )}
            style={{
              background: 'linear-gradient(145deg, #FFD94D 0%, #EAB308 100%)',
              boxShadow: '0 10px 28px rgba(237, 185, 0, 0.22)',
              transform: isRevealing
                ? 'translate3d(-88vw, -82vh, 0) rotate(-26deg) scale(0.84)'
                : isClicking
                  ? 'translate3d(0, 4px, 0) scale(0.94)'
                  : 'translate3d(0, 0, 0) scale(1)',
            }}
          />
        </div>
      </div>

      {/* Card 2 — Middle Card (#FEDF6E, 183x103) -> flies solidly past top-right */}
      <div className="absolute top-[16px] left-1/2 -ml-[91.5px] w-[183px] h-[103px] will-change-transform mirato-card-enter-mid">
        <div className="w-full h-full will-change-transform mirato-card-float-mid" style={floatPlayState}>
          <div
            className={cn(
              'w-full h-full rounded-[15px] border border-amber-100/45 will-change-transform transition-transform',
              isRevealing
                ? 'duration-[1250ms] ease-[cubic-bezier(0.22,0.61,0.36,1)]'
                : 'duration-[190ms] ease-[cubic-bezier(0.34,1.4,0.64,1)]'
            )}
            style={{
              background: 'linear-gradient(145deg, #FEDF6E 0%, #F5C000 100%)',
              boxShadow: '0 14px 36px rgba(0, 0, 0, 0.38), 0 0 22px rgba(245, 192, 0, 0.18)',
              transform: isRevealing
                ? 'translate3d(88vw, -80vh, 0) rotate(24deg) scale(0.84)'
                : isClicking
                  ? 'translate3d(0, 5px, 0) scale(0.93)'
                  : 'translate3d(0, 0, 0) scale(1)',
            }}
          />
        </div>
      </div>

      {/* Card 1 — Front Card (#FFE897, 220x124) with Red LIVE Dot -> flies solidly past bottom-left */}
      <div className="absolute top-[40px] left-1/2 -ml-[110px] w-[220px] h-[124px] will-change-transform mirato-card-enter-front">
        <div className="w-full h-full will-change-transform mirato-card-float-front" style={floatPlayState}>
          <div
            className={cn(
              'relative w-full h-full rounded-[18px] border border-amber-50/55 will-change-transform transition-transform',
              isRevealing
                ? 'duration-[1250ms] ease-[cubic-bezier(0.22,0.61,0.36,1)]'
                : 'duration-[180ms] ease-[cubic-bezier(0.34,1.4,0.64,1)]'
            )}
            style={{
              background: 'linear-gradient(150deg, #FFF3C7 0%, #FFE897 48%, #FAD45B 100%)',
              boxShadow: '0 22px 48px rgba(0, 0, 0, 0.52), 0 0 32px rgba(255, 232, 151, 0.22)',
              transform: isRevealing
                ? 'translate3d(-86vw, 82vh, 0) rotate(-20deg) scale(0.86)'
                : isClicking
                  ? 'translate3d(0, 6px, 0) scale(0.91)'
                  : 'translate3d(0, 0, 0) scale(1)',
            }}
          >
            {/* Subtle top specular rim */}
            <div
              className="absolute inset-x-3 top-1.5 h-[1px] rounded-full opacity-70"
              style={{
                background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.85), transparent)',
              }}
            />

            {/* Signature Mirato Red LIVE Dot */}
            <div className="absolute top-[15px] right-[15px] w-[14px] h-[14px] rounded-full bg-red-600 shadow-[0_0_12px_rgba(225,3,7,0.75)]">
              <span className="absolute inset-0 rounded-full bg-red-600 animate-ping opacity-40" />
            </div>
          </div>
        </div>
      </div>

      {/* Animated macOS-style Pointer Cursor -> single smooth curved arc straight to center, presses, flies past bottom-right */}
      {showCursor && (
        <div className="absolute left-1/2 top-[62%] z-30 pointer-events-none will-change-transform mirato-cursor-enter-x">
          <div className="will-change-transform mirato-cursor-enter-y">
            <div
              className={cn(
                'will-change-transform transition-transform',
                isRevealing
                  ? 'duration-[1250ms] ease-[cubic-bezier(0.22,0.61,0.36,1)]'
                  : 'duration-[180ms] ease-[cubic-bezier(0.34,1.4,0.64,1)]'
              )}
              style={{
                transform: isRevealing
                  ? 'translate3d(85vw, 80vh, 0) rotate(24deg) scale(0.88)'
                  : isClicking
                    ? 'translate3d(-2px, 4px, 0) rotate(-6deg) scale(0.85)'
                    : 'translate3d(0, 0, 0) rotate(0deg) scale(1)',
              }}
            >
              <svg
                width="30"
                height="34"
                viewBox="0 0 28 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
              >
                <path
                  d="M3.2 2.2L24.2 15.8C25.2 16.45 24.9 18 23.7 18.2L15.1 19.6L11.4 27.6C10.9 28.7 9.3 28.5 9.1 27.3L2.2 3.5C2 2.5 2.4 1.7 3.2 2.2Z"
                  fill="#FFFFFF"
                  stroke="#0C0A09"
                  strokeWidth="2.1"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
LoadingLogoStack.displayName = 'LoadingLogoStack';
