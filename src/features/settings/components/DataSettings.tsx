import React from 'react';
import { useTranslation } from 'react-i18next';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db';
import { useBibleStore } from '@/features/bible-browser/store/bibleStore';
import { useShallow } from 'zustand/react/shallow';
import BibleManager from './BibleManager';
import { BookOpen, Layers } from 'lucide-react';
import { DropdownSelector } from '@/shared/ui';

const DataSettings: React.FC = () => {
    const { t } = useTranslation();
    const { secondTranslationId, setSecondTranslation } = useBibleStore(useShallow((state) => ({
        secondTranslationId: state.secondTranslationId,
        setSecondTranslation: state.setSecondTranslation,
    })));
    const translations = useLiveQuery(() => db.translations.toArray()) || [];

    const reindexProgress = useLiveQuery(
        () => db.settings.get('reindex_progress').then((s) => s?.value as { indexed: number; total: number } | undefined),
        [],
    );

    const progressPercent = reindexProgress
        ? Math.round((reindexProgress.indexed / reindexProgress.total) * 100)
        : 0;

    return (
        <div className="space-y-4">
            {/* Reindexing Progress Banner */}
            {reindexProgress && reindexProgress.indexed < reindexProgress.total && (
                <div className="bg-[var(--surface-card)] rounded-xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-accent">
                        <span>{t('reindexing_bibles', 'Индексация Библий для быстрого поиска…')}</span>
                        <span className="tabular-nums">
                            {progressPercent}% ({reindexProgress.indexed} / {reindexProgress.total})
                        </span>
                    </div>
                    <div className="w-full bg-[var(--surface-well)] rounded-full h-2 overflow-hidden">
                        <div
                            className="bg-accent h-full transition-transform duration-300 origin-left"
                            style={{ transform: `scaleX(${Math.max(0.02, progressPercent / 100)})` }}
                        />
                    </div>
                </div>
            )}

            {/* Bible Translations Section */}
            <section className="bg-[var(--surface-card)] rounded-xl p-5 space-y-5">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <BookOpen className="w-4 h-4" />
                    </div>
                    <div>
                        <h3 className="text-sm font-bold text-stone-100 leading-tight">{t('bible_translations')}</h3>
                        <p className="text-xs text-stone-400 mt-0.5">{t('data_management_desc')}</p>
                    </div>
                </div>

                <BibleManager />
            </section>

            {/* Parallel / Secondary Translation Section */}
            <section className="bg-[var(--surface-card)] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <Layers className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-sm font-bold text-stone-100 leading-tight">{t('secondary_translation')}</h3>
                        <p className="text-xs text-stone-400 mt-0.5">{t('secondary_translation_desc')}</p>
                    </div>
                </div>

                <div className="w-full sm:w-64 shrink-0">
                    <DropdownSelector
                        size="md"
                        value={secondTranslationId || ''}
                        onChange={(val) => setSecondTranslation(val || null)}
                        options={[
                            { value: '', label: t('none') },
                            ...translations.map((tr) => ({
                                value: tr.id,
                                label: `${tr.name} (${tr.id})`,
                            })),
                        ]}
                    />
                </div>
            </section>
        </div>
    );
};

export default DataSettings;
