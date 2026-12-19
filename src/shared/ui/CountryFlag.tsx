import React from 'react';

interface CountryFlagProps {
    code: string;
    className?: string;
}

/**
 * Lightweight inline SVG flags for supported UI languages.
 * Replaces the 3.7MB `react-world-flags` bundle dependency.
 */
export const CountryFlag: React.FC<CountryFlagProps> = React.memo(({ code, className }) => {
    const normalized = (code || '').toUpperCase();

    if (normalized === 'RU') {
        return (
            <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
                <rect width="24" height="5.33" y="0" fill="#ffffff" />
                <rect width="24" height="5.34" y="5.33" fill="#0039a6" />
                <rect width="24" height="5.33" y="10.67" fill="#d52b1e" />
            </svg>
        );
    }

    if (normalized === 'DE') {
        return (
            <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
                <rect width="24" height="5.33" y="0" fill="#000000" />
                <rect width="24" height="5.34" y="5.33" fill="#dd0000" />
                <rect width="24" height="5.33" y="10.67" fill="#ffce00" />
            </svg>
        );
    }

    if (normalized === 'UA' || normalized === 'UK') {
        return (
            <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
                <rect width="24" height="8" y="0" fill="#0057b7" />
                <rect width="24" height="8" y="8" fill="#ffd700" />
            </svg>
        );
    }

    if (normalized === 'GB' || normalized === 'EN' || normalized === 'US') {
        return (
            <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
                <rect width="24" height="16" fill="#012169" />
                <path d="M0 0 L24 16 M24 0 L0 16" stroke="#ffffff" strokeWidth="3.2" />
                <path d="M0 0 L24 16 M24 0 L0 16" stroke="#c8102e" strokeWidth="1.6" />
                <path d="M12 0 V16 M0 8 H24" stroke="#ffffff" strokeWidth="5.2" />
                <path d="M12 0 V16 M0 8 H24" stroke="#c8102e" strokeWidth="3" />
            </svg>
        );
    }

    return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
            <rect width="24" height="16" fill="#44403c" />
            <text x="12" y="11" textAnchor="middle" fill="#e7e5e4" fontSize="8" fontWeight="700" fontFamily="sans-serif">
                {normalized.slice(0, 2)}
            </text>
        </svg>
    );
});

CountryFlag.displayName = 'CountryFlag';
