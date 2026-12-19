import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { DropdownSelector } from './DropdownSelector';

describe('DropdownSelector', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    const options = [
        { value: 'a', label: 'Option Alpha' },
        { value: 'b', label: 'Option Beta' },
    ];

    it('opens on first click and closes cleanly on second click of the trigger button', () => {
        const onChange = vi.fn();
        render(<DropdownSelector value="a" options={options} onChange={onChange} />);

        const trigger = screen.getByRole('button', { name: /Option Alpha/i });

        // First click opens dropdown
        fireEvent.mouseDown(trigger);
        fireEvent.click(trigger);
        act(() => {
            vi.runAllTimers();
        });
        expect(screen.getByText('Option Beta')).toBeTruthy();

        // Second click on trigger must close dropdown (not close on mousedown and reopen on click)
        fireEvent.mouseDown(trigger);
        fireEvent.click(trigger);
        act(() => {
            vi.runAllTimers();
        });
        expect(screen.queryByText('Option Beta')).toBeNull();
    });

    it('closes when clicking outside and selects option on item click', () => {
        const onChange = vi.fn();
        render(<DropdownSelector value="a" options={options} onChange={onChange} />);

        const trigger = screen.getByRole('button', { name: /Option Alpha/i });

        // Open
        fireEvent.mouseDown(trigger);
        fireEvent.click(trigger);
        act(() => {
            vi.runAllTimers();
        });
        expect(screen.getByText('Option Beta')).toBeTruthy();

        // Click outside closes
        fireEvent.mouseDown(document.body);
        expect(screen.queryByText('Option Beta')).toBeNull();

        // Open again and select Option Beta
        fireEvent.mouseDown(trigger);
        fireEvent.click(trigger);
        act(() => {
            vi.runAllTimers();
        });
        fireEvent.click(screen.getByText('Option Beta'));
        expect(onChange).toHaveBeenCalledWith('b');
        expect(screen.queryByText('Option Beta')).toBeNull();
    });
});
