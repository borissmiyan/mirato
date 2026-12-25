import React from 'react';
import { useTranslation } from 'react-i18next';
import { Square, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/shared/ui/Button';

export interface DeckCastLivePanelProps {
  presentationName: string;
  activeSlideIndex: number;
  slidesCount: number;
  onStopCast: () => void;
  onSelectSlide: (index: number) => void;
}

export const DeckCastLivePanel: React.FC<DeckCastLivePanelProps> = ({
  presentationName,
  activeSlideIndex,
  slidesCount,
  onStopCast,
  onSelectSlide,
}) => {
  const { t } = useTranslation();

  return (
    <div className="p-6 rounded-2xl bg-stone-900 border border-accent/20 space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full bg-accent animate-pulse" />
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-accent">
              {t('live_on_projector', 'В эфире на проекторе')}
            </h4>
            <h3 className="text-base font-bold text-white">{presentationName}</h3>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="surface"
            size="sm"
            onClick={onStopCast}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-red-400 hover:text-red-300 hover:bg-red-500/10 border-red-500/20 flex items-center gap-2"
          >
            <Square className="w-4 h-4 fill-current" />
            <span>{t('stop_presentation', 'Завершить показ')}</span>
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button
          variant="surface"
          size="md"
          disabled={activeSlideIndex <= 0}
          onClick={() => onSelectSlide(activeSlideIndex - 1)}
          className="flex-1 py-3"
        >
          <ChevronLeft className="w-5 h-5 mr-1" />
          <span>{t('prev_slide', 'Назад')}</span>
        </Button>
        <Button
          variant="primary"
          size="md"
          disabled={activeSlideIndex >= slidesCount - 1}
          onClick={() => onSelectSlide(activeSlideIndex + 1)}
          className="flex-1 py-3"
        >
          <span>{t('next_slide', 'Вперёд')}</span>
          <ChevronRight className="w-5 h-5 ml-1" />
        </Button>
      </div>
    </div>
  );
};
