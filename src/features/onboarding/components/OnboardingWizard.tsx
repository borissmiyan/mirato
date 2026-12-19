import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import {
    BookOpen, PackagePlus, WifiOff, Check, ArrowRight, ArrowLeft, RefreshCw, HardDrive,
} from 'lucide-react';
import {
    Button, CustomHymnalIcon, CustomHymnStackIcon, CustomVinylMinusIcon, CustomVinylPlusIcon, MiratoSpinner, Tooltip,
} from '@/shared/ui';
import { cn } from '@/core/utils/cn';
import { formatBytesMb, getHymnalAudioTrackCounts } from '@/features/hymns/services/hymnalAudioCatalog';
import { onboardingOpenAtom } from '../store/onboardingAtom';
import { useOnboardingFlow } from '../hooks/useOnboardingFlow';
import { OnboardingVisualPane } from './OnboardingVisualPane';
import { OnboardingInstallStep } from './OnboardingInstallStep';
import { OnboardingLanguageStep } from './OnboardingLanguageStep';
import { OnboardingCompleteStep } from './OnboardingCompleteStep';
import './onboardingMotion.css';

/** Strips redundant parenthetical codes like "(РСТ)" or "(KJV)" from Bible titles. */
const stripParenCode = (name: string): string => name.replace(/\s*\([^)]*\)\s*/g, '').trim();

/**
 * Full-screen split Onboarding Wizard:
 *  - Left 1/3: Solid opaque Mirato studio panel with calm neutral cards & left checkboxes (zero gold borders, zero monospace, zero middle dots)
 *  - Right 2/3: Live 16:9 Bible/Hymnal preview on steps 2-3, atmospheric Scripture canvas on steps 1 & 4
 */
export const OnboardingWizard: React.FC = () => {
    const { t, i18n } = useTranslation();
    const isRu = (i18n.language || 'ru').toLowerCase().startsWith('ru');
    const isOpen = useAtomValue(onboardingOpenAtom);
    const flow = useOnboardingFlow(isOpen);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [previewBibleId, setPreviewBibleId] = useState<string | null>(null);
    const [previewHymnalId, setPreviewHymnalId] = useState<string | null>(null);
    const [stepDir, setStepDir] = useState<'forward' | 'backward'>('forward');
    const prevStepRef = useRef(flow.step);

    useEffect(() => {
        const order = ['language', 'bibles', 'hymnals', 'installing', 'complete'];
        const prevIdx = order.indexOf(prevStepRef.current);
        const nextIdx = order.indexOf(flow.step);
        if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
            setStepDir(nextIdx > prevIdx ? 'forward' : 'backward');
        }
        prevStepRef.current = flow.step;
    }, [flow.step]);

    // Auto-focus first visible Bible/Hymnal so right 2/3 preview immediately comes alive
    useEffect(() => {
        if (flow.step === 'bibles' && flow.visibleBibles.length > 0) {
            if (!previewBibleId || !flow.visibleBibles.some(b => b.id === previewBibleId)) {
                setPreviewBibleId(flow.visibleBibles[0].id);
            }
        }
    }, [flow.step, flow.visibleBibles, previewBibleId]);

    useEffect(() => {
        if (flow.step === 'hymnals' && flow.visibleHymnals.length > 0) {
            if (!previewHymnalId || !flow.visibleHymnals.some(h => h.id === previewHymnalId)) {
                setPreviewHymnalId(flow.visibleHymnals[0].id);
            }
        }
    }, [flow.step, flow.visibleHymnals, previewHymnalId]);

    const activePreviewBible = useMemo(() => flow.visibleBibles.find(b => b.id === previewBibleId) ?? null, [flow.visibleBibles, previewBibleId]);
    const activePreviewHymnal = useMemo(() => flow.visibleHymnals.find(h => h.id === previewHymnalId) ?? null, [flow.visibleHymnals, previewHymnalId]);

    const totalSelectedBytes = useMemo(() => {
        let total = 0;
        for (const b of flow.visibleBibles) if (flow.selectedBibleIds.includes(b.id)) total += b.sizeBytes || 0;
        for (const h of flow.visibleHymnals) if (flow.selectedHymnalIds.includes(h.id)) total += h.lyricsPack?.sizeBytes || 0;
        return total;
    }, [flow.visibleBibles, flow.visibleHymnals, flow.selectedBibleIds, flow.selectedHymnalIds]);

    if (!isOpen) return null;

    const stepOrder = ['language', 'bibles', 'hymnals', 'installing'] as const;
    const stepIdx = flow.step === 'complete' ? 3 : stepOrder.indexOf(flow.step);
    const selectedCount = flow.selectedBibleIds.length + flow.selectedHymnalIds.length;
    const triggerFileImport = () => (flow.hasElectronPacks ? flow.handleInstallOfflineArchive() : fileInputRef.current?.click());

    return createPortal(
        <div className="fixed inset-0 z-[9990] bg-stone-950 flex select-none">
            <input
                ref={fileInputRef}
                type="file"
                accept=".sqlite3,.SQLite3,.mrta,.zip"
                multiple
                className="hidden"
                onChange={(e) => {
                    flow.handleImportBrowserFiles(e.target.files);
                    e.target.value = '';
                }}
            />

            {/* LEFT 1/3 — Solid opaque studio control column (theme-tinted) */}
            <aside className="w-full md:w-[36%] md:min-w-[420px] md:max-w-[520px] h-full bg-[var(--surface-panel)] border-r border-stone-800 flex flex-col shrink-0">
                {/* Minimal Modern Header (no Skip button — first-run setup is required; tour can be skipped after) */}
                <div className="px-6 pt-5 pb-3 flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <img src="/logo-alpha.svg" alt="Mirato" className="w-8 h-8 object-contain shrink-0" />
                        <div className="min-w-0 flex flex-col justify-center">
                            <span className="text-[15px] font-bold text-stone-100 tracking-tight leading-tight truncate">
                                Mirato
                            </span>
                            <span className="text-[11px] font-semibold text-stone-400 tracking-wide leading-tight truncate">
                                Church Edition
                            </span>
                        </div>
                    </div>
                    <span className="p-2 rounded-lg bg-[var(--surface-card)] text-xs font-bold leading-none text-stone-300 tabular-nums shrink-0">
                        {stepIdx + 1} / 4
                    </span>
                </div>

                {/* Solid step progress bar */}
                <div className="px-6 pt-1 pb-2 flex items-center gap-2 shrink-0">
                    {stepOrder.map((s, i) => (
                        <div
                            key={s}
                            className={cn(
                                'h-1 flex-1 rounded-full transition-colors duration-300',
                                i <= stepIdx ? 'bg-accent' : 'bg-[var(--surface-card-hover)]'
                            )}
                        />
                    ))}
                </div>

                {/* Scrollable Step Body with directional push-in transition */}
                <div className="px-6 py-6 overflow-y-auto overflow-x-hidden flex-1 min-h-0">
                    <div
                        key={flow.step}
                        className={cn(
                            'h-full space-y-5',
                            flow.step !== 'complete' && (stepDir === 'forward' ? 'mirato-step-forward' : 'mirato-step-backward')
                        )}
                    >
                    {flow.step === 'language' && (
                        <OnboardingLanguageStep
                            selectedLang={flow.selectedLang}
                            onSelectLanguage={flow.handleSelectLanguage}
                            onTriggerFileImport={triggerFileImport}
                        />
                    )}

                    {flow.step === 'bibles' && (
                        <div className="space-y-5">
                            <div className="space-y-2.5">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-[#1e1b18] flex items-center justify-center text-accent shrink-0">
                                        <BookOpen className="w-5 h-5" />
                                    </div>
                                    <h3 className="text-lg font-bold text-white tracking-tight">
                                        {t('onboarding_choose_bibles')}
                                    </h3>
                                </div>
                                <p className="text-[13px] text-stone-400 leading-relaxed">
                                    {t('onboarding_choose_bibles_desc')}
                                </p>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                                <Button size="md" variant="secondary" onClick={triggerFileImport} leftIcon={<PackagePlus className="w-4 h-4" />} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]">
                                    {t('onboarding_from_file_btn')}
                                </Button>
                                <Button size="md" variant="secondary" onClick={() => flow.setShowOtherLanguages(v => !v)} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]">
                                    {flow.showOtherLanguages ? t('onboarding_only_my_lang') : t('onboarding_all_langs')}
                                </Button>
                                {flow.visibleBibles.length > 0 && (
                                    <Button size="md" variant="secondary" onClick={flow.toggleAllVisibleBibles} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]">
                                        {flow.visibleBibles.every(b => flow.selectedBibleIds.includes(b.id))
                                            ? (isRu ? 'Снять все' : 'Clear all')
                                            : (isRu ? 'Выбрать все' : 'Select all')}
                                    </Button>
                                )}
                            </div>

                            {flow.isCatalogLoading ? (
                                <div className="py-10 flex items-center justify-center gap-2.5 text-xs text-stone-400">
                                    <MiratoSpinner size="md" />
                                    {t('onboarding_loading_catalog')}
                                </div>
                            ) : flow.visibleBibles.length === 0 ? (
                                <div className="p-5 rounded-xl bg-[#1e1b18] space-y-3 text-center">
                                    <WifiOff className="w-5 h-5 text-stone-500 mx-auto" />
                                    <p className="text-xs text-stone-400 leading-relaxed">
                                        {t('onboarding_no_online_bibles')}
                                    </p>
                                    <Button size="md" variant="secondary" onClick={() => flow.loadCatalog(true)} leftIcon={<RefreshCw className="w-4 h-4" />} className="h-12 px-4 border-0 bg-[#2a2622] hover:bg-[#342f2a]">
                                        {t('retry', 'Retry')}
                                    </Button>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {flow.visibleBibles.map((bible, idx) => {
                                        const checked = flow.selectedBibleIds.includes(bible.id);
                                        const isFocused = previewBibleId === bible.id;
                                        const cleanName = stripParenCode(bible.name);
                                        const code = (bible.shortName || bible.id.split('-')[0] || '').toUpperCase();

                                        return (
                                            <div
                                                key={bible.id}
                                                onClick={() => setPreviewBibleId(bible.id)}
                                                role="button"
                                                tabIndex={0}
                                                style={{ animationDelay: `${Math.min(idx, 10) * 68}ms` }}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                        e.preventDefault();
                                                        setPreviewBibleId(bible.id);
                                                    }
                                                }}
                                                className={cn(
                                                    'w-full h-16 p-2 pr-4 rounded-xl transition-colors flex items-center gap-3 cursor-pointer mirato-stagger-item',
                                                    isFocused
                                                        ? 'bg-[var(--surface-card-active)] text-white'
                                                        : checked
                                                            ? 'bg-[var(--surface-card-selected)] text-stone-100 hover:bg-[var(--surface-card-hover)]'
                                                            : 'bg-[var(--surface-card)] text-stone-300 hover:bg-[var(--surface-card-hover)]'
                                                )}
                                            >
                                                <button
                                                    type="button"
                                                    role="checkbox"
                                                    aria-checked={checked}
                                                    aria-label={cleanName}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        flow.toggleBible(bible.id);
                                                    }}
                                                    className={cn(
                                                        'w-12 h-12 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer',
                                                        checked
                                                            ? 'bg-accent text-accent-foreground'
                                                            : 'bg-[var(--surface-well)] hover:bg-[var(--surface-card-hover)]'
                                                    )}
                                                >
                                                    {checked && <Check className="w-5 h-5 stroke-[2.75]" />}
                                                </button>

                                                <div className="min-w-0 flex-1 flex flex-col justify-center gap-1">
                                                    <span className="text-sm font-semibold leading-tight truncate">
                                                        {cleanName}
                                                    </span>
                                                    <div className="flex items-center gap-1.5">
                                                        <span className={cn(
                                                            'p-1.5 rounded text-[10px] font-bold uppercase leading-none transition-colors',
                                                            isFocused
                                                                ? 'bg-[var(--surface-well)] text-stone-200'
                                                                : 'bg-[var(--surface-card-hover)] text-stone-300'
                                                        )}>
                                                            {bible.language.toUpperCase()}
                                                        </span>
                                                        {code && (
                                                            <span className={cn(
                                                                'p-1.5 rounded text-[10px] font-bold uppercase leading-none transition-colors',
                                                                isFocused
                                                                    ? 'bg-[var(--surface-well)] text-stone-200'
                                                                    : 'bg-[var(--surface-card-hover)] text-stone-300'
                                                            )}>
                                                                {code}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {flow.step === 'hymnals' && (
                        <div className="space-y-5">
                            <div className="space-y-2.5">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-[#1e1b18] flex items-center justify-center text-accent shrink-0">
                                        <CustomHymnalIcon className="w-5 h-5" />
                                    </div>
                                    <h3 className="text-lg font-bold text-white tracking-tight">
                                        {t('onboarding_choose_hymnals')}
                                    </h3>
                                </div>
                                <p className="text-[13px] text-stone-400 leading-relaxed">
                                    {t('onboarding_choose_hymnals_desc')}
                                </p>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                                <Button size="md" variant="secondary" onClick={triggerFileImport} leftIcon={<PackagePlus className="w-4 h-4" />} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]">
                                    {t('onboarding_from_file_btn')}
                                </Button>
                                {flow.visibleHymnals.length > 0 && (
                                    <Button size="md" variant="secondary" onClick={flow.toggleAllVisibleHymnals} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]">
                                        {flow.visibleHymnals.every(h => flow.selectedHymnalIds.includes(h.id))
                                            ? (isRu ? 'Снять все' : 'Clear all')
                                            : (isRu ? 'Выбрать все' : 'Select all')}
                                    </Button>
                                )}
                            </div>

                            {flow.visibleHymnals.length === 0 ? (
                                <div className="p-5 rounded-xl bg-[#1e1b18] text-center space-y-3">
                                    <p className="text-xs text-stone-400 leading-relaxed">
                                        {t('onboarding_no_online_hymnals')}
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {flow.visibleHymnals.map((h, idx) => {
                                        const checked = flow.selectedHymnalIds.includes(h.id);
                                        const isFocused = previewHymnalId === h.id;
                                        const { minusCount, plusCount } = getHymnalAudioTrackCounts(h.id, h.audioPacks);

                                        return (
                                            <div
                                                key={h.id}
                                                onClick={() => setPreviewHymnalId(h.id)}
                                                role="button"
                                                tabIndex={0}
                                                style={{ animationDelay: `${Math.min(idx, 10) * 68}ms` }}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                        e.preventDefault();
                                                        setPreviewHymnalId(h.id);
                                                    }
                                                }}
                                                className={cn(
                                                    'w-full h-16 p-2 pr-4 rounded-xl transition-colors flex items-center gap-3 cursor-pointer mirato-stagger-item',
                                                    isFocused
                                                        ? 'bg-[var(--surface-card-active)] text-white'
                                                        : checked
                                                            ? 'bg-[var(--surface-card-selected)] text-stone-100 hover:bg-[var(--surface-card-hover)]'
                                                            : 'bg-[var(--surface-card)] text-stone-300 hover:bg-[var(--surface-card-hover)]'
                                                )}
                                            >
                                                <button
                                                    type="button"
                                                    role="checkbox"
                                                    aria-checked={checked}
                                                    aria-label={h.name}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        flow.toggleHymnal(h.id);
                                                    }}
                                                    className={cn(
                                                        'w-12 h-12 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer',
                                                        checked
                                                            ? 'bg-accent text-accent-foreground'
                                                            : 'bg-[var(--surface-well)] hover:bg-[var(--surface-card-hover)]'
                                                    )}
                                                >
                                                    {checked && <Check className="w-5 h-5 stroke-[2.75]" />}
                                                </button>

                                                <div className="min-w-0 flex-1 flex flex-col justify-center gap-1">
                                                    <span className="text-sm font-semibold leading-tight truncate">
                                                        {h.name}
                                                    </span>
                                                    <div className="flex items-center gap-1.5">
                                                        <span className={cn(
                                                            'p-1.5 rounded text-[10px] font-bold uppercase leading-none transition-colors',
                                                            isFocused
                                                                ? 'bg-[#1c1916] text-stone-200'
                                                                : 'bg-[#2b2723] text-stone-300'
                                                        )}>
                                                            {h.language.toUpperCase()}
                                                        </span>
                                                        <span className={cn(
                                                            'inline-flex items-center gap-1 p-1.5 rounded text-[10px] font-bold leading-none tabular-nums transition-colors',
                                                            isFocused
                                                                ? 'bg-[#1c1916] text-stone-200'
                                                                : 'bg-[#2b2723] text-stone-300'
                                                        )}>
                                                            <CustomHymnStackIcon className="w-2.5 h-2.5 opacity-80" />
                                                            {h.hymnCount}
                                                        </span>
                                                        {minusCount > 0 && (
                                                            <Tooltip
                                                                content={isRu ? `Минусовки: ${minusCount} (доступны в Настройках)` : `Instrumental tracks: ${minusCount} (available in Settings)`}
                                                                position="top"
                                                            >
                                                                <span className={cn(
                                                                    'inline-flex items-center gap-1 p-1.5 rounded text-[10px] font-bold leading-none tabular-nums transition-colors',
                                                                    isFocused
                                                                        ? 'bg-[#1c1916] text-stone-200'
                                                                        : 'bg-[#2b2723] text-stone-300'
                                                                )}>
                                                                    <CustomVinylMinusIcon className="w-3 h-3 opacity-85" />
                                                                    {minusCount}
                                                                </span>
                                                            </Tooltip>
                                                        )}
                                                        {plusCount > 0 && (
                                                            <Tooltip
                                                                content={isRu ? `Плюсовки: ${plusCount} (доступны в Настройках)` : `Vocal tracks: ${plusCount} (available in Settings)`}
                                                                position="top"
                                                            >
                                                                <span className={cn(
                                                                    'inline-flex items-center gap-1 p-1.5 rounded text-[10px] font-bold leading-none tabular-nums transition-colors',
                                                                    isFocused
                                                                        ? 'bg-[#1c1916] text-stone-200'
                                                                        : 'bg-[#2b2723] text-stone-300'
                                                                )}>
                                                                    <CustomVinylPlusIcon className="w-3 h-3 opacity-85" />
                                                                    {plusCount}
                                                                </span>
                                                            </Tooltip>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {flow.step === 'installing' && (
                        <OnboardingInstallStep
                            isInstalling={flow.isInstalling}
                            installQueue={flow.installQueue}
                            overallPercent={flow.overallPercent}
                            onBack={() => flow.setStep('bibles')}
                            onContinueToTour={() => flow.setStep('complete')}
                        />
                    )}

                    {flow.step === 'complete' && (
                        <OnboardingCompleteStep
                            installQueue={flow.installQueue}
                            onStartTour={() => flow.finishAndStartTour(true)}
                            onOpenApp={() => flow.finishAndStartTour(false)}
                        />
                    )}
                    </div>
                </div>

                {/* Solid Footer (exact 48px height across all buttons and chips, 8px gaps, zero borders) */}
                {flow.step !== 'installing' && flow.step !== 'complete' && (
                    <div className="p-4 bg-[#0f0d0c] flex items-center justify-between gap-2 shrink-0">
                        <div>
                            {flow.step === 'bibles' && (
                                <Button size="md" variant="secondary" onClick={() => flow.setStep('language')} leftIcon={<ArrowLeft className="w-4 h-4" />} className="h-12 px-4 border-0 bg-[#1e1b18] hover:bg-[#2a2622]">
                                    {t('onboarding_back', 'Back')}
                                </Button>
                            )}
                            {flow.step === 'hymnals' && (
                                <Button size="md" variant="secondary" onClick={() => flow.setStep('bibles')} leftIcon={<ArrowLeft className="w-4 h-4" />} className="h-12 px-4 border-0 bg-[#1e1b18] hover:bg-[#2a2622]">
                                    {t('onboarding_back', 'Back')}
                                </Button>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            {(flow.step === 'bibles' || flow.step === 'hymnals') && selectedCount > 0 && totalSelectedBytes > 0 && (
                                <span className="inline-flex items-center gap-2 h-12 px-4 rounded-xl bg-[#1e1b18] text-xs font-semibold text-stone-300 tabular-nums">
                                    <HardDrive className="w-4 h-4 text-stone-400" />
                                    {formatBytesMb(totalSelectedBytes)}
                                </span>
                            )}
                            {flow.step === 'language' && (
                                <Button size="md" variant="primary" onClick={() => flow.setStep('bibles')} rightIcon={<ArrowRight className="w-4 h-4" />} className="h-12 px-5 border-0">
                                    {t('next', 'Next')}
                                </Button>
                            )}
                            {flow.step === 'bibles' && (
                                <Button size="md" variant="primary" onClick={() => flow.setStep('hymnals')} rightIcon={<ArrowRight className="w-4 h-4" />} className="h-12 px-5 border-0">
                                    {t('next', 'Next')}
                                </Button>
                            )}
                            {flow.step === 'hymnals' && (
                                <Button size="md" variant="primary" onClick={flow.handleRunOnlineInstall} rightIcon={<ArrowRight className="w-4 h-4" />} className="h-12 px-5 border-0">
                                    {selectedCount > 0
                                        ? t('onboarding_install_and_start')
                                        : t('onboarding_start_tour')}
                                </Button>
                            )}
                        </div>
                    </div>
                )}
            </aside>

            {/* RIGHT 2/3 — Live Bible/Hymnal Preview or Atmospheric Scripture Canvas */}
            <OnboardingVisualPane
                step={flow.step}
                previewBible={activePreviewBible}
                previewHymnal={activePreviewHymnal}
            />
        </div>,
        document.body
    );
};
