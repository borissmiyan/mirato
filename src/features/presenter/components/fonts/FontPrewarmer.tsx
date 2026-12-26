// @harness-ignore: silent-catch-ui (non-blocking background font prewarm)
import React, { useEffect, useMemo, useState } from 'react';
import { db } from '@/core/db';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';
import { fontInstallerService } from '@/core/services/fontInstallerService';
import { resolveFontFamily } from '@/core/utils/fontResolver';
import { ICanvasSlide, ICanvasItem, IPresentationFile } from '@/core/types';

/**
 * Ensures that fonts used in the current presentation (and expanded children) are "active" in the browser.
 * Debounced to avoid Dexie queries and font scans on every keystroke during editing.
 */
export const FontPrewarmer: React.FC = () => {
    const activePresentationId = usePresentationStore(s => s.activePresentationId);
    const activePresentation = usePresentationStore(s => s.activePresentation);
    const slideCount = activePresentation?.slides?.length ?? 0;
    const expandedKey = useMemo(() => {
        if (!activePresentation?.slides) return '';
        return activePresentation.slides
            .filter(s => s.isExpanded)
            .map(s => {
                const ns = s as { presentationId?: string; masterPresentationId?: string };
                return ns.presentationId || ns.masterPresentationId || '';
            })
            .filter(Boolean)
            .join(',');
    }, [activePresentation?.slides]);

    const [presentations, setPresentations] = useState<IPresentationFile[]>([]);

    useEffect(() => {
        if (!activePresentationId) {
            setPresentations([]);
            return;
        }
        let cancelled = false;
        const timer = window.setTimeout(async () => {
            try {
                const current = usePresentationStore.getState().activePresentation;
                const rootPres = (current?.id === activePresentationId)
                    ? current
                    : await db.presentationFiles.get(activePresentationId);
                if (cancelled || !rootPres) return;

                const expandedIds = expandedKey ? expandedKey.split(',').filter(Boolean) : [];
                if (expandedIds.length === 0) {
                    setPresentations([rootPres]);
                    return;
                }
                const children = await db.presentationFiles.where('id').anyOf(expandedIds).toArray();
                if (!cancelled) {
                    setPresentations([rootPres, ...children]);
                }
            } catch (err) {
                console.warn('[FontPrewarmer] Failed to load presentations for prewarm:', err);
            }
        }, 1000);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [activePresentationId, slideCount, expandedKey]);

    const uniqueFonts = useMemo(() => {
        const fonts = new Set<string>();
        // Add default app fonts
        fonts.add('Inter');

        if (presentations && presentations.length > 0) {
            presentations.forEach(pres => {
                pres.slides.forEach(slide => {
                    if (slide.type === 'normal') {
                        (slide as ICanvasSlide).content.canvasItems?.forEach((item: ICanvasItem) => {
                            if (item.text?.fontFamily) {
                                fonts.add(item.text.fontFamily);
                            }
                        });
                    }
                });
            });
        }

        return Array.from(fonts);
    }, [presentations]);

    // Ensure all presentation fonts are registered in document.fonts and loaded
    React.useEffect(() => {
        if (presentations && presentations.length > 0) {
            presentations.forEach(pres => {
                fontInstallerService.ensurePresentationFonts(pres).catch(err => {
                    console.warn('[FontPrewarmer] Error ensuring fonts:', err);
                });
            });
        }
    }, [presentations]);

    if (uniqueFonts.length === 0) return null;

    return (
        <div
            aria-hidden="true"
            className="fixed opacity-0 pointer-events-none -z-50"
            style={{
                visibility: 'hidden',
                whiteSpace: 'nowrap',
                height: 0,
                width: 0,
                overflow: 'hidden'
            }}
        >
            {uniqueFonts.map(font => {
                const stack = resolveFontFamily(font).cssFontStack;
                return (
                    <span key={font} style={{ fontFamily: stack }}>
                        Font Prewarm {font}
                    </span>
                );
            })}
        </div>
    );
};
