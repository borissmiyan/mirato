import React, { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Moon, Sun, Image as ImageIcon, Lock, Plus, FolderOpen, ChevronDown, ChevronRight, AlertCircle, Library } from 'lucide-react';
import { usePresenterStore } from '@/features/presenter/store/presenterStore';
import { cn } from '@/core/utils/cn';
import { BackgroundPicker } from '@/features/presenter/components/slide-properties/BackgroundPicker';
import { SlideBackground } from '@/features/presenter/components/display/SlideBackground';
import { PRELOADED_LOGOS } from '@/core/data/logoData';
import { useLogoUrl } from '@/core/hooks/useLogoUrl';
import { useLogoSettings } from './logo/useLogoSettings';
import { LogoGrid } from './logo/LogoGrid';
import { CreateGroupDialog } from './logo/CreateGroupDialog';
import { LogoCard } from './logo/LogoCard';
import { IpcService } from '@/core/services/ipcService';
import { SegmentedControl, IconButton, EmptyState } from '@/shared/ui';
import type { ILogo, ILogoGroup } from '@/core/types/media';
import type { PresenterSettings } from '@/core/types/settings';

type OverrideTab = 'blackout' | 'whiteout' | 'logo';

interface OverrideTabDefinition {
    id: OverrideTab;
    label: string;
    desc: string;
    locked?: boolean;
    icon: React.ComponentType<{ className?: string }> | React.ElementType;
}

const OverrideTabButton: React.FC<{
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

const OverrideGroupItem: React.FC<{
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

const OverridePreloadedLogoItem: React.FC<{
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

const OverrideSettings: React.FC = () => {
    const { t } = useTranslation();
    const updateOverrideBackground = usePresenterStore(state => state.updateOverrideBackground);
    const [activeTab, setActiveTab] = useState<OverrideTab>('logo');
    const [logoSubTab, setLogoSubTab] = useState<'library' | 'background'>('library');

    const {
        settings,
        activeLogoId,
        customGroups,
        showCreateGroup,
        collapsedGroups,
        setShowCreateGroup,
        handleSelectFile,
        handleImportFolder,
        handleCreateGroup,
        toggleCollapse,
        handleRemoveFromGroup,
        removeCustomLogo,
        setActiveLogo,
        moveLogoToGroup,
    } = useLogoSettings();

    const handleCloseCreateGroup = useCallback(() => setShowCreateGroup(false), [setShowCreateGroup]);
    const handleSelectFileDirect = useCallback(() => handleSelectFile(), [handleSelectFile]);
    const handleImportFolderDirect = useCallback(() => handleImportFolder(), [handleImportFolder]);

    // Find active logo object
    const activeLogo = React.useMemo(() => {
        let resultLogo = null;
        if (activeLogoId) {
            for (const group of PRELOADED_LOGOS) {
                const found = group.logos.find(l => l.id === activeLogoId);
                if (found) { resultLogo = found; break; }
            }

            if (!resultLogo) {
                resultLogo = settings.logo.customLogos.find(l => l.id === activeLogoId) || null;
            }

            if (!resultLogo) {
                for (const group of settings.logo.customGroups || []) {
                    const found = group.logos.find(l => l.id === activeLogoId);
                    if (found) { resultLogo = found; break; }
                }
            }
        }
        return resultLogo;
    }, [activeLogoId, settings.logo]);

    const logoUrl = useLogoUrl(activeLogo);

    const tabs: { id: OverrideTab; icon: React.ElementType; label: string; desc: string; locked: boolean }[] = [
        { id: 'blackout', icon: Moon, label: t('blackout', 'Blackout'), desc: t('blackout_bg_desc', 'Always solid black'), locked: true },
        { id: 'whiteout', icon: Sun, label: t('whiteout', 'Whiteout'), desc: t('whiteout_bg_desc', 'Always solid white'), locked: true },
        { id: 'logo', icon: ImageIcon, label: t('logo_mode', 'Logo'), desc: t('logo_bg_desc', 'Customizable background'), locked: false },
    ];

    return (
        <div className="space-y-5">
            {/* Override Tabs */}
            <div className="grid grid-cols-3 gap-3">
                {tabs.map((tab) => (
                    <OverrideTabButton
                        key={tab.id}
                        tab={tab}
                        isSelected={activeTab === tab.id}
                        onSelect={setActiveTab}
                        settings={settings}
                        logoUrl={logoUrl}
                    />
                ))}
            </div>

            {/* Content Area */}
            <section className="bg-[var(--surface-card)] rounded-xl p-5 flex flex-col min-h-[380px]">
                {activeTab === 'logo' ? (
                    <div className="flex flex-col h-full gap-5">
                        {/* Logo Sub-Tabs */}
                        <div className="flex items-center justify-between gap-3">
                            <SegmentedControl
                                value={logoSubTab}
                                onChange={(val) => setLogoSubTab(val as 'library' | 'background')}
                                options={[
                                    { value: 'library', label: t('logo_library', 'Library'), icon: <Library className="w-3.5 h-3.5" /> },
                                    { value: 'background', label: t('background', 'Background'), icon: <ImageIcon className="w-3.5 h-3.5" /> },
                                ]}
                                size="sm"
                            />

                            {logoSubTab === 'library' && (
                                <div className="flex gap-1.5">
                                    <IconButton
                                        icon={<Plus className="w-4 h-4" />}
                                        label={t('add_logo', 'Add Logo')}
                                        variant="ghost"
                                        size="xs"
                                        className="bg-[var(--surface-well)] text-stone-300 hover:bg-[var(--surface-card-hover)] hover:text-stone-100"
                                        onClick={handleSelectFileDirect}
                                    />
                                    <IconButton
                                        icon={<FolderOpen className="w-4 h-4" />}
                                        label={t('import_folder', 'Import Folder')}
                                        variant="ghost"
                                        size="xs"
                                        className="bg-[var(--surface-well)] text-stone-300 hover:bg-[var(--surface-card-hover)] hover:text-stone-100"
                                        onClick={handleImportFolderDirect}
                                    />
                                </div>
                            )}
                        </div>

                        {logoSubTab === 'background' ? (
                            <div className="space-y-4">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                                        <ImageIcon className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-bold text-stone-100">
                                            {t('logo_mode', 'Logo')} {t('background', 'Background')}
                                        </h3>
                                        <p className="text-xs text-stone-500">
                                            {t('override_bg_customize', 'Customize what appears on the projector')}
                                        </p>
                                    </div>
                                </div>
                                <BackgroundPicker
                                    background={settings.overrides.logo.background}
                                    onChange={(bg) => updateOverrideBackground('logo', bg)}
                                />
                            </div>
                        ) : (
                            <div className="space-y-6 overflow-y-auto max-h-[450px] pr-1 scrollbar-thin scrollbar-thumb-stone-800">
                                {!IpcService.isElectron() && (
                                    <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-red-500/10 rounded-lg text-red-400 text-xs">
                                        <AlertCircle className="w-4 h-4 shrink-0" />
                                        <span>{t('electron_required_warning', 'System features require Desktop application.')}</span>
                                    </div>
                                )}

                                {showCreateGroup && (
                                    <CreateGroupDialog onSubmit={handleCreateGroup} onCancel={handleCloseCreateGroup} />
                                )}

                                {/* Library Content */}
                                <div className="space-y-6">
                                    {(settings.logo.customLogos.length > 0 || customGroups.length > 0) ? (
                                        <>
                                            {settings.logo.customLogos.length > 0 && (
                                                <div className="space-y-3">
                                                    <h4 className="text-xs font-semibold text-stone-400">
                                                        {t('your_logos', 'Your Logos')}
                                                    </h4>
                                                    <LogoGrid
                                                        logos={settings.logo.customLogos}
                                                        activeLogoId={activeLogoId}
                                                        onSelect={setActiveLogo}
                                                        onRemove={removeCustomLogo}
                                                        allGroups={customGroups}
                                                        onMove={moveLogoToGroup}
                                                    />
                                                </div>
                                            )}

                                            {customGroups.map(group => (
                                                <OverrideGroupItem
                                                    key={group.id}
                                                    group={group}
                                                    isCollapsed={collapsedGroups.has(group.id)}
                                                    onToggle={toggleCollapse}
                                                    activeLogoId={activeLogoId}
                                                    customGroups={customGroups}
                                                    onSelect={setActiveLogo}
                                                    onRemoveLogo={handleRemoveFromGroup}
                                                    onMove={moveLogoToGroup}
                                                />
                                            ))}
                                        </>
                                    ) : (
                                        <EmptyState
                                            icon={ImageIcon}
                                            title={t('no_logos_added', 'No custom logos added yet')}
                                            size="sm"
                                        />
                                    )}

                                    {/* Preloaded Section */}
                                    <div className="pt-4 border-t border-stone-800/70 space-y-4">
                                        <h4 className="text-xs font-semibold text-stone-400">
                                            {t('built_in_collections', 'Built-in Collections')}
                                        </h4>
                                        {PRELOADED_LOGOS.map((group) => (
                                            <div key={group.id} className="space-y-2.5">
                                                <p className="text-xs font-medium text-stone-500">{group.name}</p>
                                                <div className="grid grid-cols-3 gap-3">
                                                    {group.logos.map((logo) => (
                                                        <OverridePreloadedLogoItem
                                                            key={logo.id}
                                                            logo={logo}
                                                            isActive={activeLogoId === logo.id}
                                                            onSelect={setActiveLogo}
                                                            customGroups={customGroups}
                                                            onMove={moveLogoToGroup}
                                                        />
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-12 gap-4 flex-1">
                        <div className={cn(
                            'w-20 h-20 rounded-xl flex items-center justify-center',
                            activeTab === 'blackout'
                                ? 'bg-black border border-stone-800'
                                : 'bg-white'
                        )}>
                            <Lock className={cn(
                                'w-5 h-5',
                                activeTab === 'blackout' ? 'text-stone-600' : 'text-stone-400'
                            )} />
                        </div>
                        <div className="text-center">
                            <p className="text-sm font-bold text-stone-300">
                                {activeTab === 'blackout' ? t('blackout_fixed', 'Fixed Black') : t('whiteout_fixed', 'Fixed White')}
                            </p>
                            <p className="text-xs text-stone-500 mt-1">
                                {t('override_not_customizable', 'This override has a fixed color and cannot be customized')}
                            </p>
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
};

export default OverrideSettings;
