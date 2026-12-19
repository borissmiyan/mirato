import React from 'react';
import { cn } from '@/core/utils/cn';
import './miratoSpinner.css';

export interface MiratoSpinnerProps {
    size?: 'xs' | 'sm' | 'md' | 'lg';
    /**
     * - `brand`: Official Mirato warm gold slide stack + live red indicator dot.
     * - `current`: Inherits `currentColor` with stepped opacities (for accent buttons / chips).
     */
    tone?: 'brand' | 'current';
    className?: string;
    label?: string;
}

const SIZE_CLASSES: Record<NonNullable<MiratoSpinnerProps['size']>, string> = {
    xs: 'w-3.5 h-3.5',
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
};

/**
 * Custom Mirato brand loading spinner ("Slide-Stack Pulse").
 * Mirrors the 3-card stacked silhouette of the Mirato logo with a smooth staggered lift.
 */
export const MiratoSpinner: React.FC<MiratoSpinnerProps> = React.memo(({
    size = 'sm',
    tone = 'brand',
    className,
    label = 'Loading',
}) => {
    const isBrand = tone === 'brand';

    return (
        <span
            role="status"
            aria-label={label}
            className={cn('inline-flex items-center justify-center shrink-0', SIZE_CLASSES[size], className)}
        >
            <svg
                viewBox="0 0 28 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-full h-full overflow-visible"
                aria-hidden="true"
            >
                {/* Back slide card */}
                <rect
                    x="6"
                    y="3"
                    width="16"
                    height="9"
                    rx="2.6"
                    fill={isBrand ? '#D99B00' : 'currentColor'}
                    fillOpacity={isBrand ? 1 : 0.4}
                    className="mirato-spinner-back"
                />
                {/* Middle slide card */}
                <rect
                    x="3.5"
                    y="5.8"
                    width="21"
                    height="11.2"
                    rx="3"
                    fill={isBrand ? '#F7C948' : 'currentColor'}
                    fillOpacity={isBrand ? 1 : 0.68}
                    className="mirato-spinner-mid"
                />
                {/* Front slide card */}
                <g className="mirato-spinner-front">
                    <rect
                        x="1"
                        y="9"
                        width="26"
                        height="13.5"
                        rx="3.6"
                        fill={isBrand ? '#FFE897' : 'currentColor'}
                    />
                    <circle
                        cx="23.2"
                        cy="12.6"
                        r="1.45"
                        fill={isBrand ? '#E10307' : 'currentColor'}
                        fillOpacity={isBrand ? 1 : 0.35}
                        className="mirato-spinner-dot"
                    />
                </g>
            </svg>
        </span>
    );
});

MiratoSpinner.displayName = 'MiratoSpinner';
