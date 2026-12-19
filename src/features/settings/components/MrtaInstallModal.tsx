import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Loader2, PackagePlus, X } from 'lucide-react';
import {
    Button,
    IconButton,
    CustomHymnalIcon,
    CustomVinylMinusIcon,
    CustomVinylPlusIcon,
} from '@/shared/ui';
import { cn } from '@/core/utils/cn';

export interface MrtaInstallSelection {
    includeLyrics: boolean;
    includeMinus: boolean;
    includePlus: boolean;
}

interface MrtaInstallModalProps {
    isOpen: boolean;
    isInstalling: boolean;
    onClose: () => void;
    onConfirm: (selection: MrtaInstallSelection) => Promise<void> | void;
}

/**
 * Matte modal allowing the user to choose which components to install from a `.mrta` package:
 * lyrics, minus (instrumental), plus (vocal), or any combination thereof.
 * Matches onboarding card geometry: 64px cards with 48x48 left checkboxes and symmetric padding.
 */
export const MrtaInstallModal: React.FC<MrtaInstallModalProps> = ({
    isOpen,
    isInstalling,
    onClose,
    onConfirm,
}) => {
    const { t } = useTranslation();
    const [includeLyrics, setIncludeLyrics] = useState(true);
    const [includeMinus, setIncludeMinus] = useState(true);
    const [includePlus, setIncludePlus] = useState(true);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !isInstalling) {
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, isInstalling, onClose]);

    if (!isOpen) return null;

    const hasSelection = includeLyrics || includeMinus || includePlus;

    const options = [
        {
            id: 'lyrics',
            checked: includeLyrics,
            toggle: () => setIncludeLyrics(v => !v),
            title: t('mrta_opt_lyrics_title', 'Hymnal Lyrics'),
            desc: t('mrta_opt_lyrics_desc', 'Hymn lyrics and hymnal structure'),
            icon: <CustomHymnalIcon className="w-5 h-5 text-stone-400" />,
        },
        {
            id: 'minus',
            checked: includeMinus,
            toggle: () => setIncludeMinus(v => !v),
            title: t('audio_variant_minus_pack', 'Instrumental'),
            desc: t('mrta_opt_minus_desc', 'Instrumental backing tracks'),
            icon: <CustomVinylMinusIcon className="w-5 h-5 text-accent" />,
        },
        {
            id: 'plus',
            checked: includePlus,
            toggle: () => setIncludePlus(v => !v),
            title: t('audio_variant_plus_pack', 'Vocals'),
            desc: t('mrta_opt_plus_desc', 'Vocal recordings for singing'),
            icon: <CustomVinylPlusIcon className="w-5 h-5 text-amber-400" />,
        },
    ];

    const handleConfirm = async () => {
        if (!hasSelection || isInstalling) return;
        await onConfirm({ includeLyrics, includeMinus, includePlus });
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-stone-950/85 p-4 animate-in fade-in duration-200">
            <div className="w-full max-w-md bg-[var(--surface-well)] border border-stone-800 rounded-2xl overflow-hidden flex flex-col relative z-10 animate-in fade-in zoom-in-95 slide-in-from-bottom-2 duration-200">
                {/* Header */}
                <div className="p-5 border-b border-stone-800 bg-[var(--surface-panel)] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[var(--surface-card)] flex items-center justify-center text-accent shrink-0">
                            <PackagePlus className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-stone-100 leading-tight">
                                {t('hymnal_install_mrta', 'Установить из .mrta')}
                            </h3>
                            <p className="text-xs text-stone-400 mt-0.5 leading-tight">
                                {t('mrta_modal_subtitle', 'Выберите компоненты для установки')}
                            </p>
                        </div>
                    </div>
                    <IconButton
                        icon={<X className="w-4 h-4 text-stone-400" />}
                        label={t('close', 'Закрыть')}
                        variant="surface"
                        size="xs"
                        className="border-0 shadow-none bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]"
                        disabled={isInstalling}
                        onClick={onClose}
                    />
                </div>

                {/* Component Selection List: 64px cards with 48x48 left checkboxes */}
                <div className="p-5 space-y-2.5">
                    {options.map((opt) => (
                        <button
                            key={opt.id}
                            type="button"
                            role="checkbox"
                            aria-checked={opt.checked}
                            onClick={opt.toggle}
                            disabled={isInstalling}
                            className={cn(
                                'w-full h-16 p-2 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer select-none',
                                opt.checked
                                    ? 'bg-[var(--surface-card-active)]'
                                    : 'bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]',
                                isInstalling && 'opacity-60 cursor-not-allowed'
                            )}
                        >
                            {/* 48x48 left checkbox matching onboarding standard */}
                            <div
                                className={cn(
                                    'w-12 h-12 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                                    opt.checked
                                        ? 'bg-accent text-accent-foreground'
                                        : 'bg-[var(--surface-well)]'
                                )}
                                aria-hidden="true"
                            >
                                {opt.checked && <Check className="w-5 h-5 stroke-[2.75]" />}
                            </div>

                            <div className="min-w-0 flex-1 flex flex-col justify-center gap-0.5">
                                <p className="text-sm font-bold text-stone-100 leading-tight truncate">
                                    {opt.title}
                                </p>
                                <p className="text-xs text-stone-500 leading-tight truncate">
                                    {opt.desc}
                                </p>
                            </div>

                            <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0">
                                {opt.icon}
                            </div>
                        </button>
                    ))}
                </div>

                {/* Footer */}
                <div className="p-5 border-t border-stone-800 bg-[var(--surface-panel)] flex items-center justify-end gap-3">
                    <Button
                        size="sm"
                        variant="secondary"
                        disabled={isInstalling}
                        onClick={onClose}
                        className="border-0 shadow-none bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                    >
                        {t('cancel', 'Отмена')}
                    </Button>
                    <Button
                        size="sm"
                        variant="primary"
                        disabled={!hasSelection || isInstalling}
                        onClick={handleConfirm}
                        className="shadow-none"
                        leftIcon={isInstalling
                            ? <Loader2 className="w-4 h-4 animate-spin" />
                            : <PackagePlus className="w-4 h-4" />}
                    >
                        {t('mrta_pick_file', 'Выбрать файл .mrta')}
                    </Button>
                </div>
            </div>

            {/* Backdrop */}
            <button
                type="button"
                aria-label={t('close', 'Закрыть')}
                className="absolute inset-0 w-full h-full cursor-default bg-transparent"
                onClick={() => { if (!isInstalling) onClose(); }}
            />
        </div>
    );
};
