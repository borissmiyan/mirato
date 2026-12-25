import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, BookOpen, Plus } from 'lucide-react';
import { Translation } from '@/core/types';
import { cn } from '@/core/utils/cn';
import { Button } from '@/shared/ui/Button';

const SearchHighlight: React.FC<{ text: string; query: string }> = ({ text, query }) => {
    if (!query) return <>{text}</>;
    const parts = text.split(new RegExp(`(${query})`, 'gi'));
    return (
        <>
            {parts.map((part, i) =>
                part.toLowerCase() === query.toLowerCase()
                    ? <mark key={i} className="bg-accent/25 text-accent px-0.5 rounded-sm">{part}</mark>
                    : part
            )}
        </>
    );
};

export interface BibleManagerRowProps {
    translation: Translation;
    isSelected: boolean;
    isSecondary: boolean;
    searchQuery: string;
    onSelect: () => void;
    onSelectSecondary: () => void;
    onDelete: (tId: string) => Promise<void>;
    onContextMenu: (e: React.MouseEvent, translation: Translation) => void;
}

export const BibleManagerRow: React.FC<BibleManagerRowProps> = React.memo(({
    translation,
    isSelected,
    isSecondary,
    searchQuery,
    onSelect,
    onDelete,
    onContextMenu,
}) => {
    const { t } = useTranslation();
    const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

    return (
        <div
            onClick={() => !isConfirmingDelete && onSelect()}
            onContextMenu={(e) => onContextMenu(e, translation)}
            className={cn(
                'group/row relative w-full min-h-[64px] rounded-xl p-4 flex items-center justify-between transition-colors duration-150 cursor-pointer',
                isSelected
                    ? 'bg-[var(--surface-card-active)]'
                    : isSecondary
                        ? 'bg-blue-500/10'
                        : 'bg-[var(--surface-card)] hover:bg-[var(--surface-card-hover)]'
            )}
        >
            <div className="flex items-center gap-3.5 flex-1 min-w-0">
                <div className={cn(
                    'p-2.5 rounded-xl shrink-0 transition-colors',
                    isSelected ? 'bg-accent text-accent-foreground' : 'bg-[var(--surface-well)] text-stone-400 group-hover/row:text-stone-200'
                )}>
                    <BookOpen className="w-4 h-4" />
                </div>

                <div className="flex flex-col min-w-0">
                    <h5 className={cn(
                        'text-sm font-bold tracking-tight truncate transition-colors',
                        isSelected ? 'text-accent' : 'text-stone-200'
                    )}>
                        <SearchHighlight text={translation.name} query={searchQuery} />
                    </h5>
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-stone-500 truncate uppercase tracking-widest">
                            <SearchHighlight text={translation.version || t('unknown_version')} query={searchQuery} />
                        </span>
                        {isSelected && (
                            <span className="text-[10px] font-bold text-accent/80 uppercase tracking-widest flex items-center gap-1">
                                <Plus className="w-2.5 h-2.5 rotate-45" /> {t('active')}
                            </span>
                        )}
                        {isSecondary && (
                            <span className="text-[10px] font-bold text-blue-400/80 uppercase tracking-widest flex items-center gap-1">
                                <Plus className="w-2.5 h-2.5 rotate-45" /> {t('secondary', 'Secondary')}
                            </span>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 ml-4">
                {isConfirmingDelete ? (
                    <div className="flex items-center gap-1.5 animate-in slide-in-from-right-2 duration-200">
                        <Button
                            variant="secondary"
                            size="xs"
                            onClick={(e) => { e.stopPropagation(); setIsConfirmingDelete(false); }}
                            className="border-0 shadow-none bg-[var(--surface-well)] hover:bg-[var(--surface-card-hover)] text-stone-200"
                        >
                            {t('cancel')}
                        </Button>
                        <Button
                            variant="danger"
                            size="xs"
                            onClick={(e) => { e.stopPropagation(); onDelete(translation.id); }}
                            className="border-0 shadow-none bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300"
                        >
                            {t('confirm_delete')}
                        </Button>
                    </div>
                ) : (
                    <Button
                        variant="danger"
                        size="xs"
                        square
                        onClick={(e) => { e.stopPropagation(); setIsConfirmingDelete(true); }}
                        className="opacity-0 group-hover/row:opacity-100 border-0 shadow-none bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300"
                        title={t('delete')}
                    >
                        <Trash2 className="w-4 h-4" />
                    </Button>
                )}
            </div>
        </div>
    );
});

BibleManagerRow.displayName = 'BibleManagerRow';
