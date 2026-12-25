import React, { useCallback } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { PRELOADED_LOGOS } from '@/core/data/logoData';
import type { ILogo, ILogoGroup } from '@/core/types/media';
import type { PresenterSettings } from '@/core/types/settings';
import { LogoGrid } from './logo/LogoGrid';
import { LogoCard } from './logo/LogoCard';

export function findActiveLogo(
    activeLogoId: string | null,
    logoSettings: PresenterSettings['logo']
): ILogo | null {
    if (!activeLogoId) return null;
    for (const group of PRELOADED_LOGOS) {
        const found = group.logos.find(l => l.id === activeLogoId);
        if (found) return found;
    }
    const customMatch = logoSettings.customLogos.find(l => l.id === activeLogoId);
    if (customMatch) return customMatch;
    for (const group of logoSettings.customGroups || []) {
        const found = group.logos.find(l => l.id === activeLogoId);
        if (found) return found;
    }
    return null;
}

export const OverrideGroupItem: React.FC<{
    group: ILogoGroup;
    isCollapsed: boolean;
    onToggle: (id: string) => void;
    activeLogoId: string | null;
    customGroups: ILogoGroup[];
    onSelect: (id: string) => void;
    onRemoveLogo: (groupId: string, logoId: string) => void;
    onMove: (logoId: string, targetGroupId: string | null) => void;
}> = React.memo(({ group, isCollapsed, onToggle, activeLogoId, customGroups, onSelect, onRemoveLogo, onMove }) => {
    const handleToggle = useCallback(() => onToggle(group.id), [onToggle, group.id]);
    const handleRemove = useCallback((logoId: string) => onRemoveLogo(group.id, logoId), [onRemoveLogo, group.id]);
    return (
        <div className="space-y-3">
            <div className="flex items-center gap-2">
                <button
                    type="button"
                    onClick={handleToggle}
                    className="p-1 hover:bg-[var(--surface-card-hover)] rounded-md cursor-pointer transition-colors"
                >
                    {isCollapsed ? <ChevronRight className="w-3.5 h-3.5 text-stone-500" /> : <ChevronDown className="w-3.5 h-3.5 text-stone-500" />}
                </button>
                <h4 className="text-xs font-semibold text-stone-300">{group.name}</h4>
                <span className="text-xs text-stone-500 tabular-nums">({group.logos.length})</span>
            </div>
            {!isCollapsed && (
                <LogoGrid
                    logos={group.logos}
                    activeLogoId={activeLogoId}
                    onSelect={onSelect}
                    onRemove={handleRemove}
                    allGroups={customGroups}
                    onMove={onMove}
                />
            )}
        </div>
    );
});
OverrideGroupItem.displayName = 'OverrideGroupItem';

export const OverridePreloadedLogoItem: React.FC<{
    logo: ILogo;
    isActive: boolean;
    onSelect: (id: string) => void;
    customGroups: ILogoGroup[];
    onMove: (logoId: string, targetGroupId: string | null) => void;
}> = React.memo(({ logo, isActive, onSelect, customGroups, onMove }) => {
    const handleSelect = useCallback(() => onSelect(logo.id), [onSelect, logo.id]);
    return (
        <LogoCard
            logo={logo}
            isActive={isActive}
            onSelect={handleSelect}
            allGroups={customGroups}
            onMove={onMove}
        />
    );
});
OverridePreloadedLogoItem.displayName = 'OverridePreloadedLogoItem';
