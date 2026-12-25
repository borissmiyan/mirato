import React, { useRef, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { BibleService } from '@/core/services/bibleService';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { useShallow } from 'zustand/react/shallow';
import { Trash2, CheckCircle, AlertCircle, Loader2, BookOpen, Plus, Search, ChevronDown, ChevronRight, X } from 'lucide-react';
import { Translation } from '@/core/types';
import ContextMenu, { ContextMenuItem } from '@/shared/ui/ContextMenu';
import { SearchInput } from '@/shared/ui/SearchInput';
import { Button } from '@/shared/ui/Button';
import { EmptyState } from '@/shared/ui/EmptyState';
import { BibleManagerRow } from './BibleManagerRow';
import { importBibleFile } from './bibleImportHelpers';

const BibleManager: React.FC = () => {
  const { t } = useTranslation();
  const { currentTranslationId, secondTranslationId, setTranslation, setSecondTranslation } = useBibleStore(useShallow(state => ({
    currentTranslationId: state.currentTranslationId,
    secondTranslationId: state.secondTranslationId,
    setTranslation: state.setTranslation,
    setSecondTranslation: state.setSecondTranslation
  })));
  const liveTranslations = useLiveQuery(() => BibleService.getAllTranslations());
  const translations = useMemo(() => liveTranslations || [], [liveTranslations]);

  const [searchQuery, setSearchQuery] = useState('');
  const [openLangs, setOpenLangs] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; filename: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; translation: Translation } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const groupedData = useMemo(() => {
    const filtered = translations.filter(tr =>
      tr.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (tr.version && tr.version.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    const groups: Record<string, typeof translations> = {};
    filtered.forEach(tr => {
      const lang = tr.language || t('unknown_lang');
      if (!groups[lang]) groups[lang] = [];
      groups[lang].push(tr);
    });

    const sortedLangs = Object.keys(groups).sort();
    return { groups, sortedLangs, totalFound: filtered.length };
  }, [translations, searchQuery, t]);

  const toggleLang = (lang: string) => {
    setOpenLangs(prev => prev.includes(lang) ? prev.filter(l => l !== lang) : [...prev, lang]);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setImporting(true);
    setError(null);
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgress({ current: i + 1, total: files.length, filename: file.name });
        const importedTranslationId = await importBibleFile(file, t('unsupported_format', 'Unsupported format'));
        if (importedTranslationId) {
          db.reindexTranslationVerses(importedTranslationId);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('import_failed', 'Import failed'));
    } finally {
      setImporting(false);
      setProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (tId: string) => {
    await BibleService.deleteTranslation(tId);
    if (currentTranslationId === tId) {
      const others = await BibleService.getAllTranslations();
      if (others.length > 0) setTranslation(others[0].id);
    }
    if (secondTranslationId === tId) {
      setSecondTranslation(null);
    }
  };

  const handleContextMenu = (e: React.MouseEvent, translation: Translation) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, translation });
  };

  return (
    <div className="space-y-6">
      {/* Header / Search / Import Row */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <SearchInput
            size="md"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onClear={() => setSearchQuery('')}
            placeholder={t('search_bibles_placeholder')}
            className="flex-1"
          />

          <Button
            variant="primary"
            size="md"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="shrink-0 shadow-none"
          >
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {importing ? t('importing') : t('import_bibles')}
            <input type="file" ref={fileInputRef} className="hidden" onChange={handleImport} multiple accept=".xml,.sqlite,.sqlite3" />
          </Button>
        </div>

        {importing && progress && (
          <div className="bg-accent/10 border border-accent/20 rounded-2xl p-3.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-accent animate-pulse">
            <span>{t('importing_filename', { filename: progress.filename })}</span>
            <span>{progress.current} / {progress.total}</span>
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 bg-red-950/20 border border-red-900/30 rounded-2xl flex items-center gap-3 text-red-400 text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Bible List Accordions */}
      <div className="space-y-4">
        {groupedData.sortedLangs.map(lang => (
          <div key={lang} className="space-y-2">
            <button
              type="button"
              onClick={() => toggleLang(lang)}
              className="w-full flex items-center justify-between px-2 py-1.5 group/header cursor-pointer apple-press"
            >
              <div className="flex items-center gap-2">
                {openLangs.includes(lang) ? <ChevronDown className="w-4 h-4 text-stone-400" /> : <ChevronRight className="w-4 h-4 text-stone-400" />}
                <span className="text-[10px] font-bold text-stone-400 uppercase tracking-[0.2em] group-hover/header:text-stone-200 transition-colors">
                  {lang}
                  <span className="ml-2 opacity-50 font-mono">({groupedData.groups[lang].length})</span>
                </span>
              </div>
              <div className="h-px flex-1 bg-white/5 ml-4" />
            </button>

            {(openLangs.includes(lang) || searchQuery) && (
              <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
                {groupedData.groups[lang].map(tr => (
                  <BibleManagerRow
                    key={tr.id}
                    translation={tr}
                    isSelected={currentTranslationId === tr.id}
                    isSecondary={secondTranslationId === tr.id}
                    searchQuery={searchQuery}
                    onSelect={() => setTranslation(tr.id)}
                    onSelectSecondary={() => setSecondTranslation(tr.id)}
                    onDelete={handleDelete}
                    onContextMenu={handleContextMenu}
                  />
                ))}
              </div>
            )}
          </div>
        ))}

        {translations.length > 0 && groupedData.totalFound === 0 && (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-stone-600 italic">
            <Search className="w-8 h-8 opacity-20" />
            <p className="text-sm font-medium">{t('no_versions_found', { query: searchQuery })}</p>
          </div>
        )}

        {translations.length === 0 && (
          <EmptyState icon={BookOpen} title={t('no_bibles')} size="md" />
        )}
      </div>

      {searchQuery && groupedData.totalFound > 0 && (
        <div className="text-[10px] font-bold text-accent/50 uppercase tracking-widest text-center">
          {t('search_results_found', { count: groupedData.totalFound })}
        </div>
      )}

      {contextMenu && (
        <ContextMenu x={contextMenu.x} y={contextMenu.y} onClose={() => setContextMenu(null)}>
          <ContextMenuItem
            icon={<CheckCircle className="w-3.5 h-3.5" />}
            label={t('set_as_primary', 'Set as Primary')}
            disabled={currentTranslationId === contextMenu.translation.id}
            onClick={() => { setTranslation(contextMenu.translation.id); setContextMenu(null); }}
          />
          <ContextMenuItem
            icon={<Plus className="w-3.5 h-3.5" />}
            label={t('set_as_secondary', 'Set as Secondary')}
            disabled={secondTranslationId === contextMenu.translation.id}
            onClick={() => { setSecondTranslation(contextMenu.translation.id); setContextMenu(null); }}
          />
          {secondTranslationId === contextMenu.translation.id && (
            <ContextMenuItem
              icon={<X className="w-3.5 h-3.5 text-red-400" />}
              label={t('remove_secondary', 'Remove Secondary')}
              onClick={() => { setSecondTranslation(null); setContextMenu(null); }}
            />
          )}
          <div className="h-px bg-white/5 my-1 mx-2" />
          <ContextMenuItem
            icon={<Trash2 className="w-3.5 h-3.5" />}
            label={t('delete')}
            danger
            onClick={() => { handleDelete(contextMenu.translation.id); setContextMenu(null); }}
          />
        </ContextMenu>
      )}
    </div>
  );
};

export default BibleManager;
