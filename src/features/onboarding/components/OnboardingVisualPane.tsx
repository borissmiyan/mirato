import React from 'react';
import { useTranslation } from 'react-i18next';
import type { OnboardingStep } from '../hooks/useOnboardingFlow';
import type {
    RemoteBibleCatalogEntry,
    RemoteHymnalCatalogEntry,
} from '@/features/hymns/services/hymnalRemoteCatalog';
import { OnboardingPreviewStage } from './OnboardingPreviewStage';

interface OnboardingVisualPaneProps {
    step: OnboardingStep;
    previewBible?: RemoteBibleCatalogEntry | null;
    previewHymnal?: RemoteHymnalCatalogEntry | null;
}

interface StepQuote {
    image: string;
    glow: string;
    verseRu: string;
    refRu: string;
    verseEn: string;
    refEn: string;
    verseDe: string;
    refDe: string;
}

const STEP_VISUALS: Record<OnboardingStep, StepQuote> = {
    language: {
        image: '/onboarding/sanctuary-light.jpg',
        glow: 'radial-gradient(circle at 74% 26%, rgba(245, 158, 11, 0.16) 0%, transparent 56%)',
        verseRu: '«И всё, что делаете, делайте от души, как для Господа, а не для человеков.»',
        refRu: 'КОЛОССЯНАМ 3:23',
        verseEn: '“Whatever you do, work heartily, as for the Lord and not for men.”',
        refEn: 'COLOSSIANS 3:23',
        verseDe: '„Alles, was ihr tut, das tut von Herzen als dem Herrn und nicht den Menschen.“',
        refDe: 'KOLOSSER 3,23',
    },
    bibles: {
        image: '/onboarding/sanctuary-light.jpg',
        glow: 'radial-gradient(circle at 72% 24%, rgba(251, 191, 36, 0.14) 0%, transparent 54%)',
        verseRu: '«Ибо я рассудил быть у вас незнающим ничего, кроме Иисуса Христа, и притом распятого.»',
        refRu: '1 КОРИНФЯНАМ 2:2',
        verseEn: '“For I decided to know nothing among you except Jesus Christ and him crucified.”',
        refEn: '1 CORINTHIANS 2:2',
        verseDe: '„Denn ich hielt es für richtig, unter euch nichts zu wissen als allein Jesus Christus, ihn, den Gekreuzigten.“',
        refDe: '1. KORINTHER 2,2',
    },
    hymnals: {
        image: '/onboarding/sanctuary-arches.jpg',
        glow: 'radial-gradient(circle at 72% 28%, rgba(245, 158, 11, 0.18) 0%, transparent 56%)',
        verseRu: '«Пойте Господу песнь новую; пойте Господу, вся земля! Пойте Господу, благословляйте имя Его.»',
        refRu: 'ПСАЛОМ 95:1–2',
        verseEn: '“Oh sing to the Lord a new song; sing to the Lord, all the earth! Sing to the Lord, bless his name.”',
        refEn: 'PSALM 96:1–2',
        verseDe: '„Singet dem Herrn ein neues Lied; singet dem Herrn, alle Welt! Singet dem Herrn und lobet seinen Namen.“',
        refDe: 'PSALM 96,1–2',
    },
    installing: {
        image: '/onboarding/sanctuary-arches.jpg',
        glow: 'radial-gradient(circle at 70% 28%, rgba(251, 191, 36, 0.2) 0%, transparent 58%)',
        verseRu: '«Дабы во всём прославлялся Бог через Иисуса Христа, Которому слава и держава во веки веков.»',
        refRu: '1 ПЕТРА 4:11',
        verseEn: '“In order that in everything God may be glorified through Jesus Christ. To him belong glory and dominion forever and ever.”',
        refEn: '1 PETER 4:11',
        verseDe: '„Auf dass in allen Dingen Gott gepriesen werde durch Jesus Christus. Sein ist die Ehre und Gewalt von Ewigkeit zu Ewigkeit.“',
        refDe: '1. PETRUS 4,11',
    },
    complete: {
        image: '/onboarding/sanctuary-sunrise.jpg',
        glow: 'radial-gradient(circle at 74% 24%, rgba(251, 191, 36, 0.22) 0%, transparent 60%)',
        verseRu: '«Да благословит тебя Господь и сохранит тебя! Да призрит на тебя Господь светлым лицом Своим и помилует тебя!»',
        refRu: 'ЧИСЛА 6:24–25',
        verseEn: '“The Lord bless you and keep you; the Lord make his face to shine upon you and be gracious to you.”',
        refEn: 'NUMBERS 6:24–25',
        verseDe: '„Der Herr segne dich und behüte dich; der Herr lasse sein Angesicht leuchten über dir und sei dir gnädig!“',
        refDe: '4. MOSE 6,24–25',
    },
};

/**
 * Right 2/3 pane of the Onboarding Wizard:
 * - Shows live 16:9 Bible or Hymnal slide preview when browsing step 2/3 items.
 * - Shows full-bleed sacred architectural chiaroscuro artwork with a Christ-centered Scripture quote otherwise.
 */
export const OnboardingVisualPane: React.FC<OnboardingVisualPaneProps> = React.memo(({
    step,
    previewBible,
    previewHymnal,
}) => {
    const { i18n } = useTranslation();
    const lang = (i18n.language || 'ru').toLowerCase();
    const isRu = lang.startsWith('ru');
    const isDe = lang.startsWith('de');

    if (step === 'bibles' && previewBible) {
        return <OnboardingPreviewStage bible={previewBible} />;
    }
    if (step === 'hymnals' && previewHymnal) {
        return <OnboardingPreviewStage hymnal={previewHymnal} />;
    }

    const visual = STEP_VISUALS[step];
    const verse = isRu ? visual.verseRu : isDe ? visual.verseDe : visual.verseEn;
    const reference = isRu ? visual.refRu : isDe ? visual.refDe : visual.refEn;

    return (
        <div className="hidden md:flex flex-1 relative overflow-hidden flex-col justify-end p-12 xl:p-16 bg-[var(--background)] min-w-0">
            {/* Full-bleed step-specific architectural sanctuary artwork with smooth crossfade */}
            {['/onboarding/sanctuary-light.jpg', '/onboarding/sanctuary-arches.jpg', '/onboarding/sanctuary-sunrise.jpg'].map((src) => (
                <img
                    key={src}
                    src={src}
                    alt=""
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 w-full h-full object-cover object-center select-none transition-opacity duration-700 ease-out ${
                        visual.image === src ? 'opacity-100' : 'opacity-0'
                    }`}
                />
            ))}

            {/* Subtle warm light atmosphere per step */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 transition-opacity duration-700"
                style={{ background: visual.glow }}
            />

            {/* Editorial chiaroscuro vignette for effortless quote contrast & seamless left edge */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                    background:
                        'linear-gradient(12deg, rgba(12, 10, 9, 0.92) 0%, rgba(12, 10, 9, 0.54) 34%, rgba(12, 10, 9, 0.1) 66%, rgba(12, 10, 9, 0.22) 100%)',
                }}
            />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-24"
                style={{
                    background: 'linear-gradient(90deg, rgba(20, 18, 16, 0.55) 0%, rgba(20, 18, 16, 0) 100%)',
                }}
            />

            {/* Bottom-left Scripture Quote */}
            <div className="relative z-10 max-w-2xl space-y-5">
                <div className="w-10 h-[2px] rounded-full bg-accent" />
                <blockquote className="text-[26px] xl:text-[32px] font-semibold text-stone-100 leading-[1.34] tracking-[-0.015em]">
                    {verse}
                </blockquote>
                <div className="text-xs font-bold uppercase tracking-[0.22em] text-accent">
                    {reference}
                </div>
            </div>
        </div>
    );
});

OnboardingVisualPane.displayName = 'OnboardingVisualPane';
