import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/core/utils/cn';

interface ContextMenuProps {
    x: number;
    y: number;
    onClose: () => void;
    children: React.ReactNode;
    /** Optional trigger element ref excluded from outside-click auto-close so toggle buttons can close cleanly */
    ignoreOutsideRef?: React.RefObject<HTMLElement | null>;
}

const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, onClose, children, ignoreOutsideRef }) => {
    const menuRef = useRef<HTMLDivElement>(null);
    const [pos, setPos] = React.useState({ top: y, left: x });
    const [isVisible, setIsVisible] = React.useState(false);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            if (ignoreOutsideRef?.current?.contains(target)) {
                return;
            }
            if (menuRef.current && !menuRef.current.contains(target)) {
                onClose();
            }
        };

        // Slight delay to avoid immediate close from the triggering click
        const timerId = window.setTimeout(() => {
            document.addEventListener('mousedown', handleClickOutside);
        }, 0);

        return () => {
            window.clearTimeout(timerId);
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [onClose, ignoreOutsideRef]);

    React.useLayoutEffect(() => {
        if (menuRef.current) {
            const rect = menuRef.current.getBoundingClientRect();
            const screenWidth = window.innerWidth;
            const screenHeight = window.innerHeight;
            const margin = 16;

            let left = x;
            let top = y;

            // Adjust horizontal
            if (left + rect.width > screenWidth - margin) {
                left = Math.max(margin, screenWidth - rect.width - margin);
            } else if (left < margin) {
                left = margin;
            }

            // Adjust vertical
            if (top + rect.height > screenHeight - margin) {
                top = Math.max(margin, screenHeight - rect.height - margin);
            } else if (top < margin) {
                top = margin;
            }

            setPos({ top, left });
            setIsVisible(true);
        }
    }, [x, y]);

    return createPortal(
        <div
            ref={menuRef}
            className={cn(
                "fixed z-[1000000] min-w-[230px] bg-[var(--surface-panel)] border border-stone-800 rounded-2xl p-2 overflow-hidden transition-opacity duration-150",
                isVisible ? "opacity-100" : "opacity-0",
                "animate-in fade-in zoom-in-95 slide-in-from-top-1 duration-150"
            )}
            style={{ top: pos.top, left: pos.left }}
            onContextMenu={(e) => e.preventDefault()}
        >
            <div className="relative z-10 flex flex-col gap-1">
                {children}
            </div>
        </div>,
        document.body
    );
};

export const ContextMenuItem: React.FC<{
    icon?: React.ReactNode;
    label: string;
    onClick: () => void;
    shortcut?: string;
    danger?: boolean;
    disabled?: boolean;
    active?: boolean;
    className?: string;
}> = ({ icon, label, onClick, shortcut, danger, disabled, active, className }) => (
    <button
        type="button"
        onClick={(e) => {
            e.stopPropagation();
            if (!disabled) onClick();
        }}
        disabled={disabled}
        className={cn(
            "group w-full text-left p-3 h-12 min-h-[48px] text-xs font-semibold rounded-xl transition-colors duration-150 flex items-center gap-3 relative overflow-hidden select-none cursor-pointer",
            disabled
                ? "opacity-40 cursor-not-allowed text-stone-500"
                : active
                    ? "bg-[var(--surface-card-active)] text-stone-100 pointer-events-auto"
                    : danger
                        ? "text-red-400 hover:bg-red-500/15 hover:text-red-300 pointer-events-auto"
                        : "text-stone-300 hover:bg-[var(--surface-card-hover)] hover:text-stone-100 pointer-events-auto",
            className
        )}
    >
        {icon && (
            <span className={cn(
                "w-5 h-5 flex items-center justify-center shrink-0 [&>svg]:w-4 [&>svg]:h-4",
                disabled ? "text-stone-600" : danger ? "text-red-400" : active ? "text-accent" : "text-stone-400 group-hover:text-stone-200"
            )}>
                {icon}
            </span>
        )}
        <span className="flex-1 truncate min-w-0">{label}</span>
        {shortcut && (
            <span className={cn(
                "text-[10px] font-mono tracking-tight px-1.5 py-0.5 rounded-lg transition-colors",
                disabled
                    ? "text-stone-700 bg-[var(--surface-well)]"
                    : "text-stone-400 bg-[var(--surface-well)] group-hover:text-stone-200"
            )}>
                {shortcut}
            </span>
        )}
    </button>
);

export default ContextMenu;
