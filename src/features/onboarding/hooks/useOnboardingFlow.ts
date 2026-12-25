import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useSetAtom } from 'jotai';
import { db } from '@/core/db';
import { IpcService } from '@/core/services/ipcService';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { RemoteHymnalCatalog, fetchRemoteHymnalCatalog } from '@/features/hymns/services/hymnalRemoteCatalog';
import { ensureWelcomeService } from '../services/welcomeServiceSeeder';
import { markOnboardingCompleted, onboardingOpenAtom, tourActiveAtom, tourStepIndexAtom } from '../store/onboardingAtom';
import type { InstallQueueItem, OnboardingStep } from '../types';
import {
    applyPackProgressToQueue,
    computeOverallPercent,
    filterVisibleBibles,
    filterVisibleHymnals,
    runBrowserFilesImportFlow,
    runOfflineArchiveFlow,
    runOnlineInstallFlow,
    toggleAllIdsInList,
    toggleIdInList,
} from './onboardingFlowHelpers';

export type { InstallQueueItem, OnboardingStep };

export function useOnboardingFlow(isOpen: boolean) {
    const { t, i18n } = useTranslation();
    const setOnboardingOpen = useSetAtom(onboardingOpenAtom);
    const setTourActive = useSetAtom(tourActiveAtom);
    const setTourStepIndex = useSetAtom(tourStepIndexAtom);
    const setCurrentTranslationId = useBibleStore(s => s.setTranslation);

    const [step, setStep] = useState<OnboardingStep>('language');
    const [selectedLang, setSelectedLang] = useState<string>(() => (i18n.language || 'ru').toLowerCase().slice(0, 2));
    const [catalog, setCatalog] = useState<RemoteHymnalCatalog | null>(null);
    const [isCatalogLoading, setIsCatalogLoading] = useState(false);
    const [isOffline, setIsOffline] = useState(false);
    const [showOtherLanguages, setShowOtherLanguages] = useState(false);
    const [selectedBibleIds, setSelectedBibleIds] = useState<string[]>([]);
    const [selectedHymnalIds, setSelectedHymnalIds] = useState<string[]>([]);
    const [installQueue, setInstallQueue] = useState<InstallQueueItem[]>([]);
    const [isInstalling, setIsInstalling] = useState(false);

    const preselectedLangRef = useRef<string | null>(null);
    const packsApi = IpcService.isElectron() ? window.electron?.ipcRenderer?.hymnalPacks : undefined;

    const loadCatalog = useCallback(async (force = false) => {
        setIsCatalogLoading(true);
        try {
            const res = await fetchRemoteHymnalCatalog({ force });
            setCatalog(res.catalog);
            setIsOffline(!res.catalog);
        } finally {
            setIsCatalogLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        setStep('language');
        setInstallQueue([]);
        loadCatalog(false);
    }, [isOpen, loadCatalog]);

    useEffect(() => {
        if (!isOpen || !packsApi) return;
        const unsub = packsApi.onProgress((ev) => {
            setInstallQueue(prev => applyPackProgressToQueue(prev, ev));
        });
        return () => unsub();
    }, [isOpen, packsApi]);

    const visibleBibles = useMemo(() => filterVisibleBibles(catalog, selectedLang, showOtherLanguages), [catalog, selectedLang, showOtherLanguages]);
    const visibleHymnals = useMemo(() => filterVisibleHymnals(catalog, selectedLang, showOtherLanguages), [catalog, selectedLang, showOtherLanguages]);

    useEffect(() => {
        if (visibleBibles.length === 0 || preselectedLangRef.current === selectedLang) return;
        preselectedLangRef.current = selectedLang;
        const defaults = visibleBibles.filter(b => b.isDefault).map(b => b.id);
        setSelectedBibleIds(defaults.length > 0 ? defaults : [visibleBibles[0].id]);
    }, [visibleBibles, selectedLang]);

    const handleSelectLanguage = useCallback((lang: string) => {
        preselectedLangRef.current = null;
        setSelectedLang(lang);
        i18n.changeLanguage(lang);
        setSelectedBibleIds([]);
        setSelectedHymnalIds([]);
    }, [i18n]);

    const toggleBible = useCallback((id: string) => setSelectedBibleIds(prev => toggleIdInList(prev, id)), []);
    const toggleHymnal = useCallback((id: string) => setSelectedHymnalIds(prev => toggleIdInList(prev, id)), []);
    const toggleAllVisibleBibles = useCallback(() => setSelectedBibleIds(prev => toggleAllIdsInList(prev, visibleBibles.map(b => b.id))), [visibleBibles]);
    const toggleAllVisibleHymnals = useCallback(() => setSelectedHymnalIds(prev => toggleAllIdsInList(prev, visibleHymnals.map(h => h.id))), [visibleHymnals]);
    const updateQueueItem = useCallback((id: string, patch: Partial<InstallQueueItem>) => {
        setInstallQueue(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)));
    }, []);

    const finishAndStartTour = useCallback(async (startTour: boolean) => {
        await ensureWelcomeService(selectedLang === 'ru' ? 'ru' : 'en', true);
        const firstTrans = await db.translations.toCollection().first();
        if (firstTrans) setCurrentTranslationId(firstTrans.id);
        markOnboardingCompleted();
        setOnboardingOpen(false);
        if (startTour) {
            setTourStepIndex(0);
            setTourActive(true);
        }
    }, [selectedLang, setCurrentTranslationId, setOnboardingOpen, setTourActive, setTourStepIndex]);

    const installCallbacks = useMemo(
        () => ({ setIsInstalling, setStep, setInstallQueue, updateQueueItem }),
        [updateQueueItem]
    );

    const handleInstallOfflineArchive = useCallback(async () => {
        if (!packsApi || isInstalling) return;
        await runOfflineArchiveFlow(packsApi, step, t, installCallbacks);
    }, [packsApi, isInstalling, step, t, installCallbacks]);

    const handleImportBrowserFiles = useCallback(async (files: FileList | null) => {
        if (!files || files.length === 0 || isInstalling) return;
        await runBrowserFilesImportFlow(files, t, installCallbacks);
    }, [isInstalling, t, installCallbacks]);

    const handleRunOnlineInstall = useCallback(async () => {
        await runOnlineInstallFlow({
            catalog,
            selectedBibleIds,
            selectedHymnalIds,
            packsApi,
            onEmpty: () => finishAndStartTour(true),
        }, installCallbacks);
    }, [catalog, selectedBibleIds, selectedHymnalIds, packsApi, finishAndStartTour, installCallbacks]);

    const overallPercent = useMemo(() => computeOverallPercent(installQueue), [installQueue]);

    return {
        step, setStep, selectedLang, handleSelectLanguage,
        isCatalogLoading, isOffline, showOtherLanguages, setShowOtherLanguages,
        visibleBibles, visibleHymnals, selectedBibleIds, selectedHymnalIds,
        toggleBible, toggleHymnal, toggleAllVisibleBibles, toggleAllVisibleHymnals,
        installQueue, overallPercent, isInstalling, hasElectronPacks: Boolean(packsApi),
        loadCatalog, handleInstallOfflineArchive, handleImportBrowserFiles,
        handleRunOnlineInstall, finishAndStartTour,
    };
}
