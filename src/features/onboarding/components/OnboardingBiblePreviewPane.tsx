import React from 'react';
import { VerseDisplay } from '@/features/presenter/components/bible/VerseDisplay';
import type { Verse } from '@/core/types';
import type { RemoteBibleCatalogEntry } from '@/features/hymns/services/hymnalRemoteCatalog';
import { BIBLE_PREVIEW_SETTINGS, resolveSampleVerse } from './onboardingPreviewPresets';

interface OnboardingBiblePreviewPaneProps {
    bible: RemoteBibleCatalogEntry;
    width: number;
    height: number;
    containerRef: React.RefObject<HTMLDivElement | null>;
}

export const OnboardingBiblePreviewPane: React.FC<OnboardingBiblePreviewPaneProps> = React.memo(({
    bible,
    width,
    height,
    containerRef,
}) => {
    const cleanName = bible.name.replace(/\s*\([^)]*\)\s*/g, '').trim();
    const code = (bible.shortName || bible.id.split('-')[0] || '').toUpperCase();
    const sample = resolveSampleVerse(bible);

    const previewVerse: Verse = {
        id: sample.chapter * 1000 + sample.verseNumber,
        bookId: sample.bookId,
        chapter: sample.chapter,
        verseNumber: sample.verseNumber,
        text: sample.text,
        translationId: code,
    };

    return (
        <div className="hidden md:flex flex-1 h-full bg-[var(--background)] flex-col overflow-hidden min-w-0">
            <div className="px-8 py-4 bg-[var(--surface-panel)] flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                    <span className="p-2 rounded-md bg-[var(--surface-card-hover)] text-xs font-bold uppercase leading-none text-stone-300 shrink-0">
                        {bible.language.toUpperCase()}
                    </span>
                    <h3 className="text-base font-bold text-white truncate">{cleanName}</h3>
                </div>
                {code && (
                    <span className="p-2 rounded-md bg-[var(--surface-card-hover)] text-xs font-bold leading-none text-stone-200 shrink-0">
                        {code}
                    </span>
                )}
            </div>

            <div ref={containerRef} className="flex-1 flex items-center justify-center min-h-0 p-6 overflow-hidden min-w-0">
                <div
                    className="relative rounded-2xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.75)] shrink-0"
                    style={{ width, height }}
                >
                    <VerseDisplay
                        key={`${bible.id}-isa-53-5-${width}`}
                        verse={previewVerse}
                        bookName={sample.bookName}
                        showReference={true}
                        autoFit={false}
                        fontSize={Math.max(22, Math.round(width * 0.038))}
                        settings={BIBLE_PREVIEW_SETTINGS}
                        className="w-full h-full"
                    />
                </div>
            </div>
        </div>
    );
});

OnboardingBiblePreviewPane.displayName = 'OnboardingBiblePreviewPane';
