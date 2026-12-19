import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAtom } from 'jotai';
import { themeAccentAtom, devModeAtom, isDevAuthenticatedAtom, clipSlideContentAtom } from '@/core/store/uiAtoms';
import { useHistoryStore } from '@/core/store/historyStore';
import { Globe, Palette, Clock, Code, Crop } from 'lucide-react';
import { useModalStore, ModalType } from '@/core/store/modalStore';
import { toast } from '@/core/utils/toast';
import { DropdownSelector, Switch } from '@/shared/ui';
import { getSupportedLanguages } from '@/core/i18n';
import { CountryFlag } from '@/shared/ui/CountryFlag';

const GeneralSettings: React.FC = () => {
    const { t, i18n } = useTranslation();
    const openModal = useModalStore((state) => state.openModal);
    const [themeAccent, setThemeAccent] = useAtom(themeAccentAtom);
    const [devMode, setDevMode] = useAtom(devModeAtom);
    const [isDevAuthenticated, setIsDevAuthenticated] = useAtom(isDevAuthenticatedAtom);
    const [clipContent, setClipContent] = useAtom(clipSlideContentAtom);

    const historyLimit = useHistoryStore((state) => state.limit);
    const setHistoryLimit = useHistoryStore((state) => state.setLimit);

    const languages = getSupportedLanguages();
    const isRu = (i18n.language || 'ru').toLowerCase().startsWith('ru');
    const stepSuffix = isRu ? 'шагов' : 'steps';

    const themes = [
        { id: 'amber', label: t('theme_amber'), swatchHex: '#f59e0b' },
        { id: 'rose', label: t('theme_rose'), swatchHex: '#f43f5e' },
        { id: 'blue', label: t('theme_blue'), swatchHex: '#3b82f6' },
        { id: 'stone', label: t('theme_stone'), swatchHex: '#78716c' },
    ];

    const handleHistoryLimitChange = (val: string) => {
        const parsed = parseInt(val, 10);
        if (!Number.isNaN(parsed)) {
            setHistoryLimit(parsed);
        }
    };

    const historyOptions = [
        { value: '10', label: `10 ${stepSuffix}` },
        { value: '30', label: `30 ${stepSuffix}` },
        { value: '50', label: `50 ${stepSuffix}` },
    ];

    const handleDevModeToggle = (nextVal: boolean) => {
        if (nextVal) {
            if (!isDevAuthenticated) {
                openModal(ModalType.PROMPT, {
                    title: t('enter_dev_password', 'Enter Developer Password'),
                    type: 'password',
                    onSelection: (pass: string | null) => {
                        if (pass === 'GLUE') {
                            setIsDevAuthenticated(true);
                            setDevMode(true);
                            toast.success(
                                t('dev_mode_unlocked', 'Developer Mode Unlocked'),
                                t('system_templates_accessible', 'System templates are now editable'),
                            );
                        } else if (pass !== null) {
                            toast.error(
                                t('incorrect_password', 'Incorrect Password'),
                                t('check_password_try_again', 'Please check the password and try again'),
                            );
                        }
                    },
                });
            } else {
                setDevMode(true);
            }
        } else {
            setDevMode(false);
        }
    };

    return (
        <section className="bg-[var(--surface-card)] rounded-xl divide-y divide-stone-800/70">
            {/* Language Row */}
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <Globe className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-sm font-bold text-stone-100 leading-tight">{t('language')}</h3>
                        <p className="text-xs text-stone-400 mt-0.5">{t('language_selection_desc')}</p>
                    </div>
                </div>

                <div className="w-full sm:w-56 shrink-0">
                    <DropdownSelector
                        size="md"
                        value={i18n.language.split('-')[0]}
                        options={languages.map((lang) => ({
                            value: lang.code,
                            label: lang.label,
                            icon: <CountryFlag code={lang.flag} className="w-5 h-3.5 rounded-xs object-cover shrink-0" />,
                        }))}
                        onChange={(val) => i18n.changeLanguage(val)}
                        renderSelected={(selected) => {
                            if (!selected) return null;
                            const lang = languages.find((l) => l.code === selected.value);
                            return (
                                <div className="flex items-center gap-2.5">
                                    {selected.icon}
                                    <div className="flex flex-col items-start leading-none text-left">
                                        <span className="text-sm font-semibold">{selected.label}</span>
                                        {lang && (
                                            <span className="text-[10px] mt-0.5 text-stone-400 uppercase">{lang.native}</span>
                                        )}
                                    </div>
                                </div>
                            );
                        }}
                    />
                </div>
            </div>

            {/* Theme Accent Row (Custom DropdownSelector) */}
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <Palette className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-sm font-bold text-stone-100 leading-tight">{t('theme')}</h3>
                        <p className="text-xs text-stone-400 mt-0.5">{t('theme_description')}</p>
                    </div>
                </div>

                <div className="w-full sm:w-56 shrink-0">
                    <DropdownSelector
                        size="md"
                        value={themeAccent}
                        options={themes.map((theme) => ({
                            value: theme.id,
                            label: theme.label,
                            icon: <span className="w-4 h-4 rounded-md shrink-0 inline-block" style={{ backgroundColor: theme.swatchHex }} />,
                        }))}
                        onChange={(val) => setThemeAccent(val)}
                    />
                </div>
            </div>

            {/* History Limit Row (Custom DropdownSelector) */}
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-sm font-bold text-stone-100 leading-tight">{t('history_settings')}</h3>
                        <p className="text-xs text-stone-400 mt-0.5">{t('history_limit_desc')}</p>
                    </div>
                </div>

                <div className="w-full sm:w-56 shrink-0">
                    <DropdownSelector
                        size="md"
                        value={String(historyLimit)}
                        options={historyOptions}
                        onChange={handleHistoryLimitChange}
                    />
                </div>
            </div>

            {/* Clip Slide Content Row */}
            <div className="p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <Crop className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-sm font-bold text-stone-100 leading-tight">
                            {t('clip_content', 'Обрезать контент')}
                        </h3>
                        <p className="text-xs text-stone-400 mt-0.5">
                            {t('clip_content_desc', 'Скрывать элементы, выходящие за пределы слайда')}
                        </p>
                    </div>
                </div>

                <Switch checked={clipContent} onChange={(val) => setClipContent(val)} size="md" />
            </div>

            {/* Developer Mode Row */}
            <div className="p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[var(--surface-well)] flex items-center justify-center text-accent shrink-0">
                        <Code className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <h3 className="text-sm font-bold text-stone-100 leading-tight">
                            {t('developer_mode', 'Режим разработчика')}
                        </h3>
                        <p className="text-xs text-stone-400 mt-0.5">
                            {t('dev_mode_desc', 'Разблокировать системные шаблоны и продвинутые инструменты')}
                        </p>
                    </div>
                </div>

                <Switch checked={devMode} onChange={handleDevModeToggle} size="md" />
            </div>
        </section>
    );
};

export default GeneralSettings;
