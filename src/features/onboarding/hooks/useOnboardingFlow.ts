import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useSetAtom } from 'jotai';
import { db } from '@/core/db';
import { toast } from '@/core/utils/toast';
import { IpcService } from '@/core/services/ipcService';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { RemoteBibleCatalogEntry, RemoteHymnalCatalog, RemoteHymnalCatalogEntry, fetchRemoteHymnalCatalog } from '@/features/hymns/services/hymnalRemoteCatalog';
import { buildInstallPipelineTasks, executeBrowserBibleImport, executeOfflineArchiveInstall, executeOnlineInstallPipeline } from '../services/onboardingInstallRunner';
import { ensureWelcomeService } from '../services/welcomeServiceSeeder';
import { markOnboardingCompleted, onboardingOpenAtom, tourActiveAtom, tourStepIndexAtom } from '../store/onboardingAtom';
import type { InstallQueueItem, OnboardingStep } from '../types';

export type { InstallQueueItem, OnboardingStep };

export function useOnboardingFlow(isOpen: boolean) {
    const { t, i18n } = useTranslation();
    const setOnboardingOpen = useSetAtom(onboardingOpenAtom);
    const setTourActive = useSetAtom(tourActiveAtom);
    const setTourStepIndex = useSetAtom(tourStepIndexAtom);
    const setCurrentTranslationId = useBibleStore(s => s.setTranslation);

    const [step, setStep] = useState<OnboardingStep>('language');
    const [selectedLang, setSelectedLang] = useState<string>(() =>
        (i18n.language || 'ru').toLowerCase().slice(0, 2)
    );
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

    // Subscribe to real Electron download progress events when running in desktop app
    useEffect(() => {
        if (!isOpen || !packsApi) return;
        const unsub = packsApi.onProgress((ev) => {
            const id = ev.packId.startsWith('lyrics:') ? ev.packId.slice('lyrics:'.length) : ev.packId;
            if (ev.phase === 'downloading') {
                setInstallQueue(prev => prev.map(item =>
                    item.id === id ? { ...item, status: 'downloading', percent: Math.round(ev.percent * 0.55) } : item
                ));
            } else if (ev.phase === 'verifying' || ev.phase === 'extracting') {
                setInstallQueue(prev => prev.map(item =>
                    item.id === id ? { ...item, status: 'importing', percent: Math.max(item.percent, 60) } : item
                ));
            }
        });
        return () => unsub();
    }, [isOpen, packsApi]);

    const visibleBibles: RemoteBibleCatalogEntry[] = useMemo(() => {
        const all = catalog?.bibles ?? [];
        if (showOtherLanguages) return all;
        const matched = all.filter(b => b.language === selectedLang);
        return matched.length > 0 ? matched : all;
    }, [catalog, selectedLang, showOtherLanguages]);

    const visibleHymnals: RemoteHymnalCatalogEntry[] = useMemo(() => {
        const all = (catalog?.hymnals ?? []).filter(h => Boolean(h.lyricsPack));
        if (showOtherLanguages) return all;
        const matched = all.filter(h => h.language === selectedLang);
        return matched.length > 0 ? matched : all;
    }, [catalog, selectedLang, showOtherLanguages]);

    // Pre-select default Bible ONCE per language switch (never overrides manual uncheck)
    useEffect(() => {
        if (visibleBibles.length === 0) return;
        if (preselectedLangRef.current === selectedLang) return;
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

    const toggleBible = useCallback((id: string) => {
        setSelectedBibleIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    }, []);

    const toggleHymnal = useCallback((id: string) => {
        setSelectedHymnalIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    }, []);

    const toggleAllVisibleBibles = useCallback(() => {
        const visibleIds = visibleBibles.map(b => b.id);
        setSelectedBibleIds(prev => {
            const allSelected = visibleIds.length > 0 && visibleIds.every(id => prev.includes(id));
            return allSelected
                ? prev.filter(id => !visibleIds.includes(id))
                : Array.from(new Set([...prev, ...visibleIds]));
        });
    }, [visibleBibles]);

    const toggleAllVisibleHymnals = useCallback(() => {
        const visibleIds = visibleHymnals.map(h => h.id);
        setSelectedHymnalIds(prev => {
            const allSelected = visibleIds.length > 0 && visibleIds.every(id => prev.includes(id));
            return allSelected
                ? prev.filter(id => !visibleIds.includes(id))
                : Array.from(new Set([...prev, ...visibleIds]));
        });
    }, [visibleHymnals]);

    const updateQueueItem = useCallback((id: string, patch: Partial<InstallQueueItem>) => {
        setInstallQueue(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)));
    }, []);

    const finishAndStartTour = useCallback(async (startTour: boolean) => {
        await ensureWelcomeService(selectedLang === 'ru' ? 'ru' : 'en', true);
        const firstTrans = await db.translations.toCollection().first();
        if (firstTrans) {
            setCurrentTranslationId(firstTrans.id);
        }
        markOnboardingCompleted();
        setOnboardingOpen(false);
        if (startTour) {
            setTourStepIndex(0);
            setTourActive(true);
        }
    }, [selectedLang, setCurrentTranslationId, setOnboardingOpen, setTourActive, setTourStepIndex]);

    const handleInstallOfflineArchive = useCallback(async () => {
        if (!packsApi || isInstalling) return;
        const returnStep = step;
        setIsInstalling(true);
        setStep('installing');
        const itemId = 'offline-archive';
        setInstallQueue([{
            id: itemId, kind: 'hymnal', name: t('onboarding_offline_title', 'Офлайн-архив (.mrta)'),
            sizeBytes: 0, status: 'importing', percent: 20,
        }]);
        try {
            const outcome = await executeOfflineArchiveInstall(packsApi, itemId, updateQueueItem);
            if (outcome === 'canceled') setStep(returnStep);
            else if (outcome === 'done') setStep('complete');
        } finally {
            setIsInstalling(false);
        }
    }, [packsApi, isInstalling, step, t, updateQueueItem]);

    const handleImportBrowserFiles = useCallback(async (files: FileList | null) => {
        if (!files || files.length === 0 || isInstalling) return;
        const sqliteFiles = Array.from(files).filter(f => /\.sqlite3$/i.test(f.name));
        if (sqliteFiles.length === 0) {
            toast.info(t('onboarding_offline_title', 'Установка из файла'), '.SQLite3');
            return;
        }
        setIsInstalling(true);
        setStep('installing');
        setInstallQueue(sqliteFiles.map(f => ({ id: f.name, kind: 'bible', name: f.name, sizeBytes: f.size, status: 'pending', percent: 0 })));
        try {
            await executeBrowserBibleImport(sqliteFiles, updateQueueItem);
            setStep('complete');
        } catch (err) {
            toast.error(t('hymnal_audio_install_error', 'Не удалось установить файл'), err instanceof Error ? err.message : String(err));
        } finally {
            setIsInstalling(false);
        }
    }, [isInstalling, t, updateQueueItem]);

    const handleRunOnlineInstall = useCallback(async () => {
        const rawTasks = buildInstallPipelineTasks(catalog, selectedBibleIds, selectedHymnalIds);

        if (rawTasks.length === 0) {
            await finishAndStartTour(true);
            return;
        }

        setIsInstalling(true);
        setStep('installing');
        setInstallQueue(rawTasks.map(item => ({
            id: item.id,
            kind: item.kind,
            name: item.name,
            sizeBytes: item.sizeBytes,
            status: 'pending',
            percent: 0,
        })));

        try {
            const { hadError } = await executeOnlineInstallPipeline({
                rawTasks,
                packsApi,
                updateQueueItem,
            });
            if (!hadError) {
                await new Promise(r => setTimeout(r, 350));
                setStep('complete');
            }
        } finally {
            setIsInstalling(false);
        }
    }, [catalog, selectedBibleIds, selectedHymnalIds, packsApi, updateQueueItem, finishAndStartTour]);

    const overallPercent = useMemo(() => {
        if (installQueue.length === 0) return 0;
        const sum = installQueue.reduce((acc, item) => acc + item.percent, 0);
        return Math.round(sum / installQueue.length);
    }, [installQueue]);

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
