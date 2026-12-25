import React from 'react';
import { PresenterSettings } from '@/core/types';
import { cn } from '@/core/utils/cn';
import { SlideBackground } from './SlideBackground';

export type ProjectorOverrideType = 'blackout' | 'whiteout' | 'logo';

export interface ProjectorOverrideLayersProps {
  activeOverride: ProjectorOverrideType | null;
  mountedOverrides: Record<ProjectorOverrideType, boolean>;
  settings: PresenterSettings;
  logoUrl: string | null;
}

export const ProjectorOverrideLayers: React.FC<ProjectorOverrideLayersProps> = ({
  activeOverride,
  mountedOverrides,
  settings,
  logoUrl,
}) => (
  <>
    {/* Blackout Overlay */}
    <div
      data-override-layer="blackout"
      className={cn(
        'absolute inset-0 z-100 transition-opacity duration-700 pointer-events-none',
        activeOverride === 'blackout' ? 'opacity-100' : 'opacity-0'
      )}
    >
      {(activeOverride === 'blackout' || mountedOverrides.blackout) && (
        <SlideBackground background={settings.overrides.blackout.background} />
      )}
    </div>

    {/* Whiteout Overlay */}
    <div
      data-override-layer="whiteout"
      className={cn(
        'absolute inset-0 z-101 transition-opacity duration-700 pointer-events-none',
        activeOverride === 'whiteout' ? 'opacity-100' : 'opacity-0'
      )}
    >
      {(activeOverride === 'whiteout' || mountedOverrides.whiteout) && (
        <SlideBackground background={settings.overrides.whiteout.background} />
      )}
    </div>

    {/* Logo Overlay */}
    <div
      data-override-layer="logo"
      className={cn(
        'absolute inset-0 z-102 transition-opacity duration-700 pointer-events-none',
        activeOverride === 'logo' ? 'opacity-100' : 'opacity-0'
      )}
    >
      {(activeOverride === 'logo' || mountedOverrides.logo) && (
        <>
          <SlideBackground background={settings.overrides.logo.background} />
          <div className="absolute inset-0 flex items-center justify-center p-24">
            <div className="relative z-10 w-full h-full flex items-center justify-center font-serif">
              {logoUrl ? (
                <img src={logoUrl} alt="Church Logo" className="max-w-[70%] max-h-[70%] object-contain" />
              ) : (
                <div className="text-stone-700 flex flex-col items-center gap-6">
                  <div className="w-32 h-32 rounded-full border-4 border-stone-800 flex items-center justify-center opacity-20">
                    <span className="text-4xl font-black">D</span>
                  </div>
                  <h1 className="text-2xl font-black uppercase tracking-[0.3em] opacity-20">Mirato</h1>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  </>
);
