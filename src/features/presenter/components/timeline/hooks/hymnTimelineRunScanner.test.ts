import { describe, it, expect } from 'vitest';
import { collectPendingHymnRuns, TimelineVisualItem } from './hymnTimelineRunScanner';
import type { IPresentationFile, ISlide } from '@/core/types';

const makeSlide = (id: string, extra: Record<string, unknown> = {}): ISlide => ({
    id,
    type: 'normal',
    order: 0,
    blockId: 'default',
    templateId: 'blank',
    content: { variables: {} },
    ...extra,
} as unknown as ISlide);

describe('collectPendingHymnRuns', () => {
    it('merges expanded nested hymn slides separated by spacer items into ONE continuous audio run', () => {
        const parentSlide = makeSlide('parent-1', {
            blockId: 'master-presentation',
            masterPresentationId: 'hymn-55',
            isExpanded: true,
        });
        const hymnSlides = [makeSlide('h1'), makeSlide('h2'), makeSlide('h3')];
        const hymnPres: IPresentationFile = {
            id: 'hymn-55',
            name: '55. Я умер за тебя',
            hymnalId: 'psalmy-siona-ru',
            metadata: { hymnOrder: 55 },
            slides: hymnSlides,
            createdAt: new Date(),
            updatedAt: new Date(),
        };
        const activePres: IPresentationFile = {
            id: 'service-1',
            name: 'Богослужение',
            slides: [parentSlide],
            createdAt: new Date(),
            updatedAt: new Date(),
        };

        // Mirrors exact output of useTimelineLayout for an expanded nested hymn
        const visualTimeline: TimelineVisualItem[] = [
            { id: 'parent-1', x: 0, width: 128, type: 'slide', slide: parentSlide, presentationId: 'service-1' },
            { id: 'spacer-start-parent-1', x: 140, width: 21, type: 'spacer', parentSlideId: 'parent-1' },
            { id: 'h1', x: 161, width: 96, type: 'nested', slide: hymnSlides[0], presentationId: 'hymn-55', parentSlideId: 'parent-1' },
            { id: 'spacer-ns-h1', x: 257, width: 10, type: 'spacer', parentSlideId: 'parent-1' },
            { id: 'h2', x: 267, width: 96, type: 'nested', slide: hymnSlides[1], presentationId: 'hymn-55', parentSlideId: 'parent-1' },
            { id: 'spacer-ns-h2', x: 363, width: 10, type: 'spacer', parentSlideId: 'parent-1' },
            { id: 'h3', x: 373, width: 96, type: 'nested', slide: hymnSlides[2], presentationId: 'hymn-55', parentSlideId: 'parent-1' },
            { id: 'spacer-end-parent-1', x: 469, width: 21, type: 'spacer', parentSlideId: 'parent-1' },
        ];

        const runs = collectPendingHymnRuns(activePres, [hymnPres], visualTimeline, [], {});
        expect(runs).toHaveLength(1);
        expect(runs[0]).toMatchObject({
            kind: 'nested-hymn',
            startIdx: 2,
            endIdx: 6,
            startSlideId: 'h1',
            endSlideId: 'h3',
            parentSlideId: 'parent-1',
        });
    });

    it('emits a single clip on the parent tile when the nested hymn is collapsed', () => {
        const parentSlide = makeSlide('parent-1', {
            blockId: 'master-presentation',
            masterPresentationId: 'hymn-55',
            isExpanded: false,
        });
        const hymnPres: IPresentationFile = {
            id: 'hymn-55',
            name: '55. Я умер за тебя',
            hymnalId: 'psalmy-siona-ru',
            metadata: { hymnOrder: 55 },
            slides: [makeSlide('h1'), makeSlide('h2')],
            createdAt: new Date(),
            updatedAt: new Date(),
        };
        const activePres: IPresentationFile = {
            id: 'service-1',
            name: 'Богослужение',
            slides: [parentSlide],
            createdAt: new Date(),
            updatedAt: new Date(),
        };

        const visualTimeline: TimelineVisualItem[] = [
            { id: 'parent-1', x: 0, width: 128, type: 'slide', slide: parentSlide, presentationId: 'service-1' },
        ];

        const runs = collectPendingHymnRuns(activePres, [hymnPres], visualTimeline, [], {});
        expect(runs).toHaveLength(1);
        expect(runs[0]).toMatchObject({
            kind: 'nested-hymn',
            startIdx: 0,
            endIdx: 0,
            startSlideId: 'parent-1',
            endSlideId: 'parent-1',
        });
    });
});
