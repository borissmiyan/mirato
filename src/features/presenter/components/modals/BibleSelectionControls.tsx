import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import {
    Badge,
    Button,
    CustomSlideIcon,
    CustomSlideStackIcon,
    SegmentedControl,
} from '@/shared/ui';

interface BibleSelectionBadgeProps {
    totalSlidesCount: number;
    secondTranslationName: string | null | undefined;
}

export const BibleSelectionBadge: React.FC<BibleSelectionBadgeProps> = ({
    totalSlidesCount,
    secondTranslationName,
}) => {
    const { t } = useTranslation();
    if (totalSlidesCount <= 0) return null;

    return (
        <div className="flex items-center gap-1.5 shrink-0">
            <span
                title={t('slides_count', { count: totalSlidesCount, defaultValue: `${totalSlidesCount} слайдов` })}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-white/[0.06] border border-white/10 rounded-md text-[10px] font-semibold text-stone-400 shrink-0 tabular-nums"
            >
                <CustomSlideStackIcon className="w-3 h-3 opacity-75 shrink-0" />
                <span>{totalSlidesCount}</span>
            </span>
            {secondTranslationName && (
                <Badge variant="secondary" size="xs">
                    + {secondTranslationName}
                </Badge>
            )}
        </div>
    );
};

interface BibleSelectionFooterLeftProps {
    slideId?: string;
    insertMode: 'single' | 'multiple';
    referenceText: string;
    onChangeInsertMode: (mode: 'single' | 'multiple') => void;
}

export const BibleSelectionFooterLeft: React.FC<BibleSelectionFooterLeftProps> = ({
    slideId,
    insertMode,
    referenceText,
    onChangeInsertMode,
}) => {
    const { t } = useTranslation();

    if (!slideId) {
        return (
            <SegmentedControl<'single' | 'multiple'>
                value={insertMode}
                onChange={onChangeInsertMode}
                options={[
                    { value: 'single', label: t('single_slide', 'Один слайд'), icon: <CustomSlideIcon className="w-3.5 h-3.5" /> },
                    { value: 'multiple', label: t('multiple_slides', 'Несколько слайдов'), icon: <CustomSlideStackIcon className="w-3.5 h-3.5" /> },
                ]}
                size="xs"
            />
        );
    }

    return (
        <span className="text-xs text-stone-400 truncate">
            {referenceText || t('select_verse_preview', 'Выберите стихи для просмотра')}
        </span>
    );
};

interface BibleSelectionFooterRightProps {
    slideId?: string;
    insertMode: 'single' | 'multiple';
    selectedVersesCount: number;
    onApply: () => void;
}

export const BibleSelectionFooterRight: React.FC<BibleSelectionFooterRightProps> = ({
    slideId,
    insertMode,
    selectedVersesCount,
    onApply,
}) => {
    const { t } = useTranslation();

    return (
        <Button
            variant="primary"
            size="sm"
            onClick={onApply}
            disabled={selectedVersesCount === 0}
            leftIcon={<Plus className="w-4 h-4" />}
            className="px-5 font-bold tracking-wide shrink-0"
        >
            {slideId ? t('update_slide', 'Обновить слайд') : (
                insertMode === 'multiple' && selectedVersesCount > 1
                    ? t('insert_slides_count', 'Добавить {{count}} слайдов', { count: selectedVersesCount })
                    : t('add_to_timeline', 'Добавить на таймлайн')
            )}
        </Button>
    );
};
