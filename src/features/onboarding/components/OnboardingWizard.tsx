import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAtomValue } from 'jotai';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ArrowLeft, HardDrive } from 'lucide-react';
import { Button } from '@/shared/ui';
import { cn } from '@/core/utils/cn';
import { formatBytesMb } from '@/features/hymns/services/hymnalAudioCatalog';
import { onboardingOpenAtom } from '../store/onboardingAtom';
import { useOnboardingFlow } from '../hooks/useOnboardingFlow';
import { OnboardingVisualPane } from './OnboardingVisualPane';
import { OnboardingInstallStep } from './OnboardingInstallStep';
import { OnboardingLanguageStep } from './OnboardingLanguageStep';
import { OnboardingCompleteStep } from './OnboardingCompleteStep';
import { OnboardingBiblesStep } from './OnboardingBiblesStep';
import { OnboardingHymnalsStep } from './OnboardingHymnalsStep';
import './onboardingMotion.css';

/**
 * Full-screen split Onboarding Wizard:
 *  - Left 1/3: Solid opaque Mirato studio panel with calm neutral cards & left checkboxes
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

    const triggerFileImport = useCallback(() => {
        if (flow.hasElectronPacks) {
            flow.handleInstallOfflineArchive();
        } else {
            fileInputRef.current?.click();
        }
    }, [flow]);

    const handleToggleOtherLangs = useCallback(() => {
        flow.setShowOtherLanguages(v => !v);
    }, [flow]);

    const handleRetryCatalog = useCallback(() => {
        flow.loadCatalog(true);
    }, [flow]);

    if (!isOpen) return null;

    const stepOrder = ['language', 'bibles', 'hymnals', 'installing'] as const;
    const stepIdx = flow.step === 'complete' ? 3 : stepOrder.indexOf(flow.step);
    const selectedCount = flow.selectedBibleIds.length + flow.selectedHymnalIds.length;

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
                            <OnboardingBiblesStep
                                isRu={isRu}
                                visibleBibles={flow.visibleBibles}
                                selectedBibleIds={flow.selectedBibleIds}
                                previewBibleId={previewBibleId}
                                isCatalogLoading={flow.isCatalogLoading}
                                showOtherLanguages={flow.showOtherLanguages}
                                onTriggerFileImport={triggerFileImport}
                                onToggleShowOtherLanguages={handleToggleOtherLangs}
                                onToggleAllVisibleBibles={flow.toggleAllVisibleBibles}
                                onRetryCatalog={handleRetryCatalog}
                                onPreviewBible={setPreviewBibleId}
                                onToggleBible={flow.toggleBible}
                            />
                        )}

                        {flow.step === 'hymnals' && (
                            <OnboardingHymnalsStep
                                isRu={isRu}
                                visibleHymnals={flow.visibleHymnals}
                                selectedHymnalIds={flow.selectedHymnalIds}
                                previewHymnalId={previewHymnalId}
                                onTriggerFileImport={triggerFileImport}
                                onToggleAllVisibleHymnals={flow.toggleAllVisibleHymnals}
                                onPreviewHymnal={setPreviewHymnalId}
                                onToggleHymnal={flow.toggleHymnal}
                            />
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

                {/* Solid Footer */}
                {flow.step !== 'installing' && flow.step !== 'complete' && (
                    <div className="p-4 bg-[var(--surface-well)] flex items-center justify-between gap-2 shrink-0">
                        <div>
                            {flow.step === 'bibles' && (
                                <Button size="md" variant="secondary" onClick={() => flow.setStep('language')} leftIcon={<ArrowLeft className="w-4 h-4" />} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-selected)]">
                                    {t('onboarding_back', 'Back')}
                                </Button>
                            )}
                            {flow.step === 'hymnals' && (
                                <Button size="md" variant="secondary" onClick={() => flow.setStep('bibles')} leftIcon={<ArrowLeft className="w-4 h-4" />} className="h-12 px-4 border-0 bg-[var(--surface-card)] hover:bg-[var(--surface-card-selected)]">
                                    {t('onboarding_back', 'Back')}
                                </Button>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            {(flow.step === 'bibles' || flow.step === 'hymnals') && selectedCount > 0 && totalSelectedBytes > 0 && (
                                <span className="inline-flex items-center gap-2 h-12 px-4 rounded-xl bg-[var(--surface-card)] text-xs font-semibold text-stone-300 tabular-nums">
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
