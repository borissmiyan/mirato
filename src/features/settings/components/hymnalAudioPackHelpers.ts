import type { TFunction } from 'i18next';
import { toast } from '@/core/utils/toast';
import { audioService } from '@/features/presenter/services/AudioService';
import {
    HymnalAudioPackEntry,
    HymnalAudioVariant,
    getAudioPackStorageKey,
} from '@/features/hymns/services/hymnalAudioCatalog';

export interface InstalledAudioPack {
    hymnalId: string;
    variant?: HymnalAudioVariant;
    packKey?: string;
    version: number;
    trackCount: number;
    bytesOnDisk: number;
    installedAt?: string;
}

export interface AudioPackProgress {
    phase: 'downloading' | 'verifying' | 'extracting' | 'done' | 'error' | 'canceled';
    percent: number;
    bytesReceived: number;
    totalBytes: number;
    speedBytesPerSec?: number;
    error?: string;
}

export function mapInstalledAudioPacks(list: InstalledAudioPack[]): Record<string, InstalledAudioPack> {
    const map: Record<string, InstalledAudioPack> = {};
    for (const item of list) {
        const key = item.packKey || getAudioPackStorageKey(item.hymnalId, item.variant ?? 'minus');
        map[key] = item;
    }
    return map;
}

export function notifyAudioPackResult(
    res: { success?: boolean; canceled?: boolean; error?: string; info?: { trackCount?: number } },
    pack: HymnalAudioPackEntry,
    variant: HymnalAudioVariant,
    errorKey: string,
    errorFallback: string,
    t: TFunction
): void {
    if (res.success) {
        audioService.dispose();
        toast.success(
            variant === 'plus'
                ? t('hymnal_audio_plus_installed', 'Плюсовки установлены')
                : t('hymnal_audio_installed', 'Минусовки установлены'),
            `${pack.name} (${res.info?.trackCount ?? pack.trackCount})`
        );
    } else if (!res.canceled) {
        toast.error(t(errorKey, errorFallback), res.error || '');
    }
}

export function buildRemoveAudioConfirmCopy(
    packs: HymnalAudioPackEntry[],
    scopeLabel: string | undefined,
    t: TFunction
): { title: string; message: string } {
    const title = packs.length === 1
        ? (packs[0].variant === 'plus'
            ? t('remove_hymnal_audio_plus_title', 'Удалить плюсовки?')
            : t('remove_hymnal_audio_title', 'Удалить минусовки?'))
        : t('remove_all_hymnal_audio_title', 'Удалить все аудиопакеты?');
    const message = packs.length === 1
        ? t('remove_hymnal_audio_confirm', `Удалить загруженное аудио для «${packs[0].name}»? Тексты гимнов останутся на месте, а аудио можно будет скачать снова в любой момент.`)
        : t('remove_batch_hymnal_audio_confirm', `Удалить загруженные аудиопакеты (${packs.length}) ${scopeLabel ? `для ${scopeLabel}` : ''}? Тексты гимнов останутся на месте.`);
    return { title, message };
}
