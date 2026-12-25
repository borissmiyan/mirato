import React from 'react';
import { Info, ListTree, Trash2 } from 'lucide-react';
import { IHymnal } from '@/core/types/hymn';
import { useHymnLiveState } from '../hooks/useHymnLiveState';
import IconButton from '@/shared/ui/IconButton';
import { CustomHymnalIcon, PickerOptionCard } from '@/shared/ui';
import { formatHymnCountLabel } from './hymnalPickerHelpers';

interface HymnalCardProps {
    hymnal: IHymnal;
    isSelected: boolean;
    onSelect: () => void;
    onOpenInfo?: () => void;
    onOpenThematic?: () => void;
    onRemove?: () => void;
}

export const HymnalCard: React.FC<HymnalCardProps> = React.memo(({
    hymnal,
    isSelected,
    onSelect,
    onOpenInfo,
    onOpenThematic,
    onRemove,
}) => {
    const { isLive } = useHymnLiveState(undefined, hymnal.id);

    return (
        <PickerOptionCard
            title={hymnal.name}
            subtitle={formatHymnCountLabel(hymnal.itemCount, hymnal.language)}
            leading={
                hymnal.coverImageUrl ? (
                    <img
                        src={hymnal.coverImageUrl}
                        alt={hymnal.name}
                        className="w-full h-full object-cover"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                    />
                ) : (
                    <CustomHymnalIcon className="w-4 h-4" />
                )
            }
            leadingBleed={Boolean(hymnal.coverImageUrl)}
            isActive={isSelected}
            onClick={onSelect}
            trailing={
                isLive ? (
                    <span className="bg-red-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded animate-pulse shrink-0 uppercase tracking-wider">
                        LIVE
                    </span>
                ) : undefined
            }
            hoverActions={
                (onOpenThematic || onOpenInfo || (!hymnal.isBuiltIn && onRemove)) ? (
                    <>
                        {onOpenThematic && (
                            <IconButton
                                icon={<ListTree className="w-3.5 h-3.5" />}
                                onClick={(e) => { e.stopPropagation(); onOpenThematic(); }}
                                size="xs"
                                variant="ghost"
                                label="Тематическое оглавление"
                            />
                        )}
                        {onOpenInfo && (
                            <IconButton
                                icon={<Info className="w-3.5 h-3.5" />}
                                onClick={(e) => { e.stopPropagation(); onOpenInfo(); }}
                                size="xs"
                                variant="ghost"
                                label="Информация о сборнике"
                            />
                        )}
                        {!hymnal.isBuiltIn && onRemove && (
                            <IconButton
                                icon={<Trash2 className="w-3.5 h-3.5" />}
                                onClick={(e) => { e.stopPropagation(); onRemove(); }}
                                size="xs"
                                variant="danger"
                                label="Удалить сборник"
                            />
                        )}
                    </>
                ) : undefined
            }
        />
    );
});
HymnalCard.displayName = 'HymnalCard';
