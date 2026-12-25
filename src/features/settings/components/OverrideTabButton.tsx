import React, { useCallback } from 'react';
import { Lock } from 'lucide-react';
import { cn } from '@/core/utils/cn';
import { SlideBackground } from '@/features/presenter/components/display/SlideBackground';
import type { PresenterSettings } from '@/core/types/settings';

export type OverrideTab = 'blackout' | 'whiteout' | 'logo';

export interface OverrideTabDefinition {
    id: OverrideTab;
    label: string;
    desc: string;
    locked?: boolean;
    icon: React.ComponentType<{ className?: string }> | React.ElementType;
}

export const OverrideTabButton: React.FC<{
    tab: OverrideTabDefinition;
    isSelected: boolean;
    onSelect: (id: OverrideTab) => void;
    settings: PresenterSettings;
    logoUrl: string | null;
}> = React.memo(({ tab, isSelected, onSelect, settings, logoUrl }) => {
    const Icon = tab.icon;
    const handleClick = useCallback(() => onSelect(tab.id), [onSelect, tab.id]);
    return (
        <button
            type="button"
            onClick={handleClick}
            className={cn(
                'flex-1 group relative flex flex-col items-center gap-3 p-3.5 rounded-xl transition-colors duration-150 cursor-pointer overflow-hidden select-none',
                isSelected
                    ? 'bg-[var(--surface-card-active)]'
                    : 'bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]'
            )}
        >
            <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-[var(--surface-well)]">
                <SlideBackground background={settings.overrides[tab.id].background} />
                {tab.id === 'logo' && (
                    <div className="relative z-10 w-full h-full flex items-center justify-center p-4">
                        {logoUrl ? (
                            <img src={logoUrl} alt="Logo" className="max-w-full max-h-full object-contain" />
                        ) : (
                            <div className="w-8 h-8 rounded-full border-2 border-white/20 flex items-center justify-center">
                                <span className="text-[10px] font-black text-white/30">M</span>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="text-center">
                <div className="flex items-center justify-center gap-1.5">
                    <Icon className={cn(
                        'w-3.5 h-3.5 transition-colors',
                        isSelected ? 'text-accent' : 'text-stone-500'
                    )} />
                    <span className={cn(
                        'text-sm font-bold transition-colors',
                        isSelected ? 'text-stone-100' : 'text-stone-300'
                    )}>
                        {tab.label}
                    </span>
                    {tab.locked && <Lock className="w-3 h-3 text-stone-600" />}
                </div>
                <p className="text-xs text-stone-500 mt-0.5">{tab.desc}</p>
            </div>
        </button>
    );
});
OverrideTabButton.displayName = 'OverrideTabButton';
