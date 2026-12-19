import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import SettingsSidebar, { type SettingsTabId } from './SettingsSidebar';
import GeneralSettings from './GeneralSettings';
import DataSettings from './DataSettings';
import HymnsSettingsTab from './HymnsSettingsTab';
import StorageSettingsTab from './StorageSettingsTab';
import CreditsSettings from './CreditsSettings';
import DisplaySettings from './DisplaySettings';
import AboutSettings from './AboutSettings';
import OverrideSettings from './OverrideSettings';
import ShortcutsSettings from './ShortcutsSettings';
import RemoteSettings from './RemoteSettings';
import StageSettings from './StageSettings';
import {
    X, Globe, BookOpen, Monitor, Info, Layers, Command, Smartphone, HardDrive, Tv, Heart,
} from 'lucide-react';
import { IconButton, CustomHymnalIcon } from '@/shared/ui';

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState<SettingsTabId>('general');

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const headerMeta: Record<SettingsTabId, { title: string; subtitle: string; icon: React.ComponentType<{ className?: string }> }> = {
        general: { title: t('appearance'), subtitle: t('general'), icon: Globe },
        shortcuts: { title: t('shortcuts', 'Горячие клавиши'), subtitle: t('hotkeys_overview', 'Обзор сокращений клавиатуры'), icon: Command },
        data: { title: t('settings_tab_bible_translations', 'Переводы Библий'), subtitle: t('bible_translations_desc', 'Основные и параллельные переводы'), icon: BookOpen },
        hymns: { title: t('hymns_and_audio_title', 'Гимны и аудио'), subtitle: t('hymns_and_audio_desc', 'Сборники, каталог и фонограммы'), icon: CustomHymnalIcon },
        displays: { title: t('displays'), subtitle: t('displays_description'), icon: Monitor },
        stage: { title: t('stage_screen_title', 'Экран Сцены'), subtitle: t('stage_screen_desc', 'Макет для монитора на сцене'), icon: Tv },
        overrides: { title: t('overrides', 'Перекрытия'), subtitle: t('overrides_description', 'Чёрный, белый и экран с логотипом'), icon: Layers },
        remote: { title: t('remote_control_title', 'Удалённое управление'), subtitle: t('remote_control_desc', 'Подключите мобильное устройство для управления презентацией'), icon: Smartphone },
        storage: { title: t('storage_and_maintenance', 'Хранилище и обслуживание'), subtitle: t('storage_desc', 'Оптимизация, кэш, медиа и сброс'), icon: HardDrive },
        credits: { title: t('hymnal_credits_title', 'Источники и благодарности'), subtitle: t('credits_page_desc', 'Издательства, авторы фонограмм и исполнители'), icon: Heart },
        about: { title: t('about_app'), subtitle: t('about_description'), icon: Info },
    };

    const currentMeta = headerMeta[activeTab] || headerMeta.general;
    const HeaderIcon = currentMeta.icon;

    const renderContent = () => {
        switch (activeTab) {
            case 'general': return <GeneralSettings />;
            case 'shortcuts': return <ShortcutsSettings />;
            case 'data': return <DataSettings />;
            case 'hymns': return <HymnsSettingsTab />;
            case 'displays': return <DisplaySettings />;
            case 'stage': return <StageSettings />;
            case 'overrides': return <OverrideSettings />;
            case 'remote': return <RemoteSettings />;
            case 'storage': return <StorageSettingsTab />;
            case 'credits': return <CreditsSettings />;
            case 'about': return <AboutSettings />;
            default: return <GeneralSettings />;
        }
    };

    return (
        <div className="fixed inset-0 z-100 flex items-center justify-center bg-stone-950/90 p-3 md:p-6">
            {/* Solid Opaque Mirato Studio Modal (zero glassmorphism) */}
            <div className="w-full max-w-[1060px] h-full max-h-[800px] bg-[var(--surface-well)] border border-stone-800 rounded-2xl shadow-2xl flex overflow-hidden relative">
                {/* Grouped Solid Sidebar */}
                <SettingsSidebar activeTab={activeTab} setActiveTab={setActiveTab} />

                {/* Main Content Column */}
                <div className="flex-1 flex flex-col min-w-0 bg-[var(--surface-well)] overflow-hidden">
                    {/* Compact Matte Header */}
                    <div className="h-16 px-6 flex items-center justify-between border-b border-stone-800 bg-[var(--surface-panel)] shrink-0">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-[var(--surface-card)] flex items-center justify-center text-accent shrink-0">
                                <HeaderIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-[15px] font-bold text-stone-100 tracking-tight leading-tight truncate">
                                    {currentMeta.title}
                                </h2>
                                <p className="text-xs text-stone-400 leading-tight truncate mt-0.5">
                                    {currentMeta.subtitle}
                                </p>
                            </div>
                        </div>

                        <IconButton
                            icon={<X className="w-4 h-4 text-stone-400" />}
                            label={t('close', 'Close')}
                            variant="surface"
                            size="xs"
                            onClick={onClose}
                        />
                    </div>

                    {/* Content Scroll Area with subtle visible scrollbar */}
                    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-6">
                        <div className="max-w-3xl mx-auto pb-4">
                            {renderContent()}
                        </div>
                    </div>
                </div>
            </div>

            {/* Backdrop click to close */}
            <button
                type="button"
                aria-label={t('close', 'Close')}
                className="absolute inset-0 -z-10 w-full h-full cursor-default bg-transparent"
                onClick={onClose}
            />
        </div>
    );
};

export default SettingsModal;
