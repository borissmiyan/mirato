import React from 'react';
import { useTranslation } from 'react-i18next';
import { Cast, Monitor, X } from 'lucide-react';
import { IconButton } from '@/shared/ui/IconButton';
import type { RelayTabType } from './WirelessRelaySidebar';

export interface WirelessRelayModalHeaderProps {
  activeTab: RelayTabType;
  onClose: () => void;
}

export const WirelessRelayModalHeader: React.FC<WirelessRelayModalHeaderProps> = ({
  activeTab,
  onClose,
}) => {
  const { t } = useTranslation();

  return (
    <div className="h-24 px-8 flex items-center justify-between border-b border-white/5 bg-stone-950 relative overflow-hidden group/header shrink-0">
      <div className="absolute -top-10 left-10 w-40 h-20 bg-accent/10 blur-[60px] rounded-full pointer-events-none" />

      <div className="relative z-10 flex items-center gap-4">
        <div className="relative">
          <div className="absolute inset-0 bg-accent/20 blur-xl rounded-full" />
          <div className="relative w-12 h-12 rounded-2xl bg-stone-900 border border-white/10 flex items-center justify-center shadow-2xl">
            {activeTab === 'receiver' ? (
              <Monitor className="w-6 h-6 text-accent animate-in zoom-in duration-300" />
            ) : (
              <Cast className="w-6 h-6 text-accent animate-in zoom-in duration-300" />
            )}
          </div>
        </div>

        <div className="flex flex-col">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-[0.3em]">
              MiraShare
            </span>
            <span className="w-1 h-1 rounded-full bg-stone-800" />
            <span className="text-[10px] font-bold text-accent uppercase tracking-[0.3em]">
              {activeTab === 'receiver'
                ? t('tab_receiver', 'Приёмник')
                : t('tab_transmitter', 'Трансляция')}
            </span>
          </div>
          <h2 className="text-xl font-black text-white tracking-tight">
            {activeTab === 'receiver'
              ? t('receiver_modal_title', 'Приём трансляций')
              : t('transmitter_modal_title', 'Трансляция презентации и экрана')}
          </h2>
        </div>
      </div>

      <IconButton
        icon={<X className="w-5 h-5 text-stone-400" />}
        label={t('close', 'Close')}
        variant="surface"
        size="xs"
        onClick={onClose}
      />
    </div>
  );
};
