import { useState, useEffect } from 'react';
import { ILogo } from '../types';
import { db } from '../db';

/**
 * Hook to manage a logo's display URL, handling both static URLs
 * and Blobs stored in IndexedDB.
 */
export function useLogoUrl(logo: ILogo | null) {
    const [logoUrl, setLogoUrl] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        let currentUrl: string | null = null;

        const loadLogo = async () => {
            if (!logo) {
                if (!cancelled) setLogoUrl(null);
                return;
            }

            if (logo.isFromDb) {
                try {
                    const entry = await db.logos.get(logo.id);
                    if (cancelled) return;
                    if (entry) {
                        const url = URL.createObjectURL(entry.data);
                        currentUrl = url;
                        setLogoUrl(url);
                        return;
                    }
                } catch (err) {
                    console.error('useLogoUrl: Failed to load from DB:', err);
                }
            }

            if (cancelled) return;

            // Fallback to static URL
            // SECURITY: Never use a 'blob:' URL from a different context (e.g. passed via IPC)
            if (logo.url && logo.url !== '') {
                // If it's a relative path starting with assets/, ensure it's absolute
                const resolvedUrl = logo.url.startsWith('assets/') ? `/${logo.url}` : logo.url;
                
                if (!resolvedUrl.startsWith('blob:')) {
                    setLogoUrl(resolvedUrl);
                } else {
                    setLogoUrl(null);
                }
            } else {
                setLogoUrl(null);
            }
        };

        loadLogo();

        return () => {
            cancelled = true;
            if (currentUrl) {
                URL.revokeObjectURL(currentUrl);
            }
        };
    }, [logo]);

    return logoUrl;
}
