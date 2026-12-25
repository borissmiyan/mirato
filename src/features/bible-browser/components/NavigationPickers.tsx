import React from 'react';
import { IHymnal } from '@/core/types/hymn';
import ModePicker from './navigation/ModePicker';
import ServicePicker from '@/features/presenter/components/library/ServicePicker';
import TranslationPicker from '@/shared/ui/TranslationPicker';
import HymnalPickerModal from '@/features/hymns/components/HymnalPicker';

interface NavigationPickersProps {
  appMode: 'scripture' | 'presentation' | 'hymns';
  isPickerOpen: boolean;
  isModePickerOpen: boolean;
  triggerRect: DOMRect | null;
  activeServiceId: string | null;
  currentTranslationId: string;
  activeHymnalId: string | null;
  hymnals: IHymnal[];
  onSetAppMode: (mode: 'scripture' | 'presentation' | 'hymns') => void;
  onCloseModePicker: () => void;
  onClosePicker: () => void;
  onSelectService: (id: string) => void;
  onSelectTranslation: (id: string) => void;
  onSelectHymnal: (id: string) => void;
  onOpenHymnalInfo: (hymnal: IHymnal) => void;
  onOpenHymnalThematic: (hymnal: IHymnal) => void;
}

export const NavigationPickers: React.FC<NavigationPickersProps> = ({
  appMode,
  isPickerOpen,
  isModePickerOpen,
  triggerRect,
  activeServiceId,
  currentTranslationId,
  activeHymnalId,
  hymnals,
  onSetAppMode,
  onCloseModePicker,
  onClosePicker,
  onSelectService,
  onSelectTranslation,
  onSelectHymnal,
  onOpenHymnalInfo,
  onOpenHymnalThematic,
}) => {
  return (
    <>
      {isPickerOpen && appMode === 'presentation' && (
        <ServicePicker
          currentServiceId={activeServiceId}
          onSelect={onSelectService}
          onClose={onClosePicker}
          triggerRect={triggerRect}
        />
      )}

      {isPickerOpen && appMode === 'hymns' && triggerRect && (
        <HymnalPickerModal
          hymnals={hymnals}
          currentHymnalId={activeHymnalId}
          onSelect={onSelectHymnal}
          onClose={onClosePicker}
          triggerRect={triggerRect}
          onOpenInfo={onOpenHymnalInfo}
          onOpenThematic={onOpenHymnalThematic}
        />
      )}

      {isModePickerOpen && (
        <ModePicker
          appMode={appMode}
          onSetAppMode={onSetAppMode}
          onClose={onCloseModePicker}
          triggerRect={triggerRect}
        />
      )}

      {isPickerOpen && appMode === 'scripture' && (
        <TranslationPicker
          currentTranslationId={currentTranslationId}
          onSelect={onSelectTranslation}
          onClose={onClosePicker}
          triggerRect={triggerRect}
        />
      )}
    </>
  );
};
