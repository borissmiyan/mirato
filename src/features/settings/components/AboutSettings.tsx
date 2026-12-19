import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSetAtom } from 'jotai';
import { CheckCircle2, Calendar, Compass, RotateCcw, Heart } from 'lucide-react';
import { Button } from '@/shared/ui';
import { onboardingOpenAtom, tourActiveAtom, tourStepIndexAtom } from '@/features/onboarding/store/onboardingAtom';

interface ChangelogEntry {
    version: string;
    title: string;
    date: string;
    description: string;
    features: string[];
}

const AboutSettings: React.FC = () => {
    const { t } = useTranslation();
    const setOnboardingOpen = useSetAtom(onboardingOpenAtom);
    const setTourActive = useSetAtom(tourActiveAtom);
    const setTourStepIndex = useSetAtom(tourStepIndexAtom);

    const changelogEntries = (t('changelog_entries', { returnObjects: true }) as ChangelogEntry[]) || [];
    const latest = Array.isArray(changelogEntries) ? changelogEntries[0] : undefined;

    const closeSettingsModal = () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    };

    const handleReplayTour = () => {
        closeSettingsModal();
        setTourStepIndex(0);
        setTourActive(true);
    };

    const handleReplayOnboarding = () => {
        closeSettingsModal();
        setOnboardingOpen(true);
    };

    return (
        <div className="space-y-4">
            {/* Solid Matte Hero Card (matches Onboarding studio identity) */}
            <section className="bg-[var(--surface-card)] rounded-xl p-6 flex flex-col items-center text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-[var(--surface-well)] flex items-center justify-center p-3">
                    <img src="./logo-alpha.svg" alt="Mirato" className="w-full h-full object-contain" />
                </div>

                <div className="space-y-1.5">
                    <h1 className="text-2xl font-bold text-stone-100 tracking-tight leading-tight">
                        {t('app_title')}
                    </h1>
                    {latest && (
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[var(--surface-well)] text-xs font-semibold text-accent">
                            <span>{latest.version}</span>
                            <span className="text-stone-500">·</span>
                            <span className="text-stone-300">{latest.title}</span>
                        </div>
                    )}
                </div>

                {latest?.description && (
                    <p className="max-w-lg text-xs text-stone-400 leading-relaxed">
                        {latest.description}
                    </p>
                )}

                <div className="pt-2 flex items-center justify-center gap-2.5 flex-wrap">
                    <Button
                        size="sm"
                        variant="primary"
                        onClick={handleReplayTour}
                        leftIcon={<Compass className="w-4 h-4" />}
                        className="h-9 px-4"
                    >
                        {t('replay_interactive_tour', 'Пройти интерактивный гайд')}
                    </Button>
                    <Button
                        size="sm"
                        variant="secondary"
                        onClick={handleReplayOnboarding}
                        leftIcon={<RotateCcw className="w-4 h-4" />}
                        className="h-9 px-4 border-0 bg-[var(--surface-card-hover)] hover:bg-[var(--surface-card-active)]"
                    >
                        {t('replay_onboarding_wizard', 'Мастер первоначальной настройки')}
                    </Button>
                </div>
            </section>

            {/* Changelog List */}
            {Array.isArray(changelogEntries) && changelogEntries.length > 0 && (
                <div className="space-y-3">
                    {changelogEntries.map((entry) => (
                        <section key={entry.version} className="bg-[var(--surface-card)] rounded-xl p-5 space-y-4">
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                                <div className="flex items-center gap-2.5">
                                    <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-well)] text-xs font-bold text-accent">
                                        {entry.version}
                                    </span>
                                    <h3 className="text-sm font-bold text-stone-100">{entry.title}</h3>
                                </div>
                                <div className="flex items-center gap-1.5 text-xs text-stone-400">
                                    <Calendar className="w-3.5 h-3.5 text-stone-500" />
                                    <span>{entry.date}</span>
                                </div>
                            </div>

                            <p className="text-xs text-stone-400 leading-relaxed">
                                {entry.description}
                            </p>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {entry.features.map((feature, fIdx) => (
                                    <div
                                        key={fIdx}
                                        className="flex items-start gap-2.5 p-3 bg-[var(--surface-well)] rounded-lg"
                                    >
                                        <CheckCircle2 className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                                        <span className="text-xs text-stone-300 leading-relaxed">{feature}</span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            )}

            {/* Minimal Footer */}
            <div className="py-2 flex items-center justify-center gap-1.5 text-xs text-stone-500">
                <Heart className="w-3.5 h-3.5 text-accent" />
                <span>{t('made_with_love', 'Mirato · Church Edition')}</span>
            </div>
        </div>
    );
};

export default AboutSettings;
