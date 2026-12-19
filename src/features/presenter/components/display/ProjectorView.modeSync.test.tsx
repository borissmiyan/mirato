import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import ProjectorView from './ProjectorView';
import { PresenterService } from '../../services/presenterService';

let capturedCommandHandler: ((command: string, payload: unknown) => void) | null = null;
let lastSlideDisplayProps: Record<string, unknown> | null = null;

vi.mock('../../services/presenterService', () => ({
    PresenterService: {
        subscribeToCommands: vi.fn((cb: (command: string, payload: unknown) => void) => {
            capturedCommandHandler = cb;
            return vi.fn();
        }),
    },
}));

vi.mock('./SlideDisplay', () => ({
    default: (props: Record<string, unknown>) => {
        lastSlideDisplayProps = props;
        return (
            <div
                data-testid="projector-slide-display"
                data-app-mode={String(props.appMode)}
                data-slide-id={props.selectedSlide ? String((props.selectedSlide as { id: string }).id) : 'none'}
                data-verse-text={props.activeVerse ? String((props.activeVerse as { text: string }).text) : 'none'}
            />
        );
    },
}));

vi.mock('./SlideBackground', () => ({
    SlideBackground: () => <div />,
}));

vi.mock('@/core/hooks/useLogoUrl', () => ({
    useLogoUrl: () => null,
}));

vi.mock('@/core/services/ipcService', () => ({
    IpcService: {
        isElectron: () => false,
        send: vi.fn(),
        invoke: vi.fn(),
        on: vi.fn(() => vi.fn()),
    },
}));

describe('ProjectorView command mode synchronization', () => {
    beforeEach(() => {
        capturedCommandHandler = null;
        lastSlideDisplayProps = null;
        vi.clearAllMocks();
    });

    it('switches appMode to presentation automatically on show-slide even without a prior set-app-mode command', () => {
        const { getByTestId } = render(<ProjectorView />);
        expect(PresenterService.subscribeToCommands).toHaveBeenCalledTimes(1);
        expect(getByTestId('projector-slide-display').getAttribute('data-app-mode')).toBe('scripture');

        act(() => {
            capturedCommandHandler?.('show-slide', {
                slide: {
                    id: 'slide-bible-1',
                    type: 'normal',
                    order: 0,
                    blockId: 'bible',
                    templateId: 'default',
                    content: { variables: { content: 'В начале сотворил Бог' }, canvasItems: [] },
                },
                presentationId: 'pres-1',
                rootPresentationId: 'pres-1',
                navigationParentSlideId: null,
            });
        });

        const display = getByTestId('projector-slide-display');
        expect(display.getAttribute('data-app-mode')).toBe('presentation');
        expect(display.getAttribute('data-slide-id')).toBe('slide-bible-1');
        expect(lastSlideDisplayProps?.isProjector).toBe(true);
    });

    it('switches appMode to scripture automatically on show-verse and clears active slide', () => {
        const { getByTestId } = render(<ProjectorView />);

        act(() => {
            capturedCommandHandler?.('show-slide', {
                slide: { id: 'slide-1', type: 'normal', order: 0, blockId: 'default', templateId: 'default', content: { variables: {}, canvasItems: [] } },
            });
        });
        expect(getByTestId('projector-slide-display').getAttribute('data-app-mode')).toBe('presentation');

        act(() => {
            capturedCommandHandler?.('show-verse', {
                verse: { id: 1, bookId: 'GEN', chapter: 1, verseNumber: 1, text: 'In the beginning', translationId: 'KJV' },
                secondTranslationId: null,
            });
        });

        const display = getByTestId('projector-slide-display');
        expect(display.getAttribute('data-app-mode')).toBe('scripture');
        expect(display.getAttribute('data-slide-id')).toBe('none');
        expect(display.getAttribute('data-verse-text')).toBe('In the beginning');
    });
});
