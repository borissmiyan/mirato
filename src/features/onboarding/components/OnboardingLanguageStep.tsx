import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe, Check, WifiOff, PackagePlus } from 'lucide-react';
import { Button } from '@/shared/ui';
import { cn } from '@/core/utils/cn';
import { getSupportedLanguages } from '@/core/i18n';
import './onboardingMotion.css';

interface OnboardingLanguageStepProps {
    selectedLang: string;
    onSelectLanguage: (lang: string) => void;
    onTriggerFileImport: () => void;
}

/** Step 1 of the Onboarding Wizard: dynamically lists all app languages from i18n.ts + offline archive import. */
export const OnboardingLanguageStep: React.FC<OnboardingLanguageStepProps> = React.memo(({
    selectedLang,
    onSelectLanguage,
    onTriggerFileImport,
}) => {
    const { t } = useTranslation();
    const languages = useMemo(() => getSupportedLanguages(), []);

    return (
        <div className="space-y-5">
            <div className="space-y-2.5">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[var(--surface-card)] flex items-center justify-center text-accent shrink-0">
                        <Globe className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                        {t('onboarding_choose_lang')}
                    </h3>
                </div>
                <p className="text-[13px] text-stone-400 leading-relaxed">
                    {t('onboarding_choose_lang_desc')}
                </p>
            </div>

            <div className="space-y-2">
                {languages.map((lang, idx) => {
                    const active = selectedLang === lang.code;
                    return (
                        <button
                            key={lang.code}
                            type="button"
                            onClick={() => onSelectLanguage(lang.code)}
                            style={{ animationDelay: `${idx * 68}ms` }}
                            className={cn(
                                'w-full h-16 p-2 pr-4 rounded-xl text-left transition-colors flex items-center gap-3 cursor-pointer mirato-stagger-item',
                                active
                                    ? 'bg-[var(--surface-card-active)] text-white'
                                    : 'bg-[var(--surface-card)] text-stone-300 hover:bg-[var(--surface-card-hover)]'
                            )}
                        >
                            <div className={cn(
                                'w-12 h-12 rounded-lg flex items-center justify-center shrink-0 transition-colors',
                                active ? 'bg-accent text-accent-foreground' : 'bg-[var(--surface-well)]'
                            )}>
                                {active && <Check className="w-5 h-5 stroke-[2.75]" />}
                            </div>
                            <div className="min-w-0 flex-1 flex flex-col justify-center gap-1">
                                <div className="text-sm font-semibold leading-tight truncate">{lang.label}</div>
                                <div className="flex items-center gap-1.5">
                                    <span className={cn(
                                        'p-1.5 rounded text-[10px] font-bold uppercase leading-none transition-colors',
                                        active
                                            ? 'bg-[var(--surface-well)] text-stone-200'
                                            : 'bg-[var(--surface-card-hover)] text-stone-300'
                                    )}>
                                        {lang.code.toUpperCase()}
                                    </span>
                                    <span className={cn(
                                        'text-xs font-medium leading-none',
                                        active ? 'text-stone-300' : 'text-stone-500'
                                    )}>
                                        {lang.native}
                                    </span>
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>

            <div className="p-4 rounded-xl bg-[var(--surface-card)] space-y-3">
                <div className="flex items-start gap-2.5">
                    <WifiOff className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-stone-400 leading-relaxed">
                        <span className="text-stone-100 font-bold block">
                            {t('onboarding_offline_title')}
                        </span>
                        {t('onboarding_offline_desc')}
                    </div>
                </div>
                <Button
                    size="md"
                    variant="secondary"
                    onClick={onTriggerFileImport}
                    leftIcon={<PackagePlus className="w-4 h-4" />}
                    className="h-12 px-4 w-full border-0 bg-[var(--surface-card-hover)] hover:bg-[var(--surface-card-active)]"
                >
                    {t('onboarding_install_offline_btn')}
                </Button>
            </div>
        </div>
    );
});

OnboardingLanguageStep.displayName = 'OnboardingLanguageStep';
