import { IHymnTheme } from '@/core/types/hymn';
import { hymnThemeService } from '../services/hymnThemeService';
import { db } from '@/core/db';
import { usePresentationStore } from '@/features/presenter/store/presentationStore';

export function forkThemeIfNeeded(theme: IHymnTheme, nameOverride?: string): IHymnTheme {
    if (theme.isBuiltIn) {
        return {
            ...theme,
            id: crypto.randomUUID(),
            isBuiltIn: false,
            isDefault: false,
            name: nameOverride || `${theme.name} (Copy)`,
        };
    }
    return theme;
}

export function createForkedSlideTheme(draftTheme: IHymnTheme): IHymnTheme {
    return {
        ...draftTheme,
        id: crypto.randomUUID(),
        isBuiltIn: false,
        isDefault: false,
        name: `${draftTheme.name} (Copy)`,
        updatedAt: Date.now(),
    };
}

export async function persistHymnThemeDraft(params: {
    draftTheme: IHymnTheme;
    loadedThemeId: string | null;
    contextPresentationId: string | null;
    contextSlideId: string | null;
    options: { skipUsageConfirmation?: boolean; updateAllReferences?: boolean };
}): Promise<{ requiresUsageConfirmation?: boolean; usageCount?: number }> {
    const { draftTheme, loadedThemeId, contextPresentationId, contextSlideId, options } = params;
    const isForked = Boolean(loadedThemeId && loadedThemeId !== draftTheme.id);

    // Shared edit warning check for non-forked existing theme with multiple usages
    if (!isForked && !options.skipUsageConfirmation && loadedThemeId) {
        const usage = await hymnThemeService.getThemeUsageCount(loadedThemeId);
        if (usage.total > 1) {
            return { requiresUsageConfirmation: true, usageCount: usage.total };
        }
    }

    if (isForked) {
        await db.hymnThemes.put(draftTheme);
        if (options.updateAllReferences && loadedThemeId) {
            await hymnThemeService.updateThemeReferences(loadedThemeId, draftTheme.id);
        } else if (contextPresentationId && contextSlideId) {
            await usePresentationStore.getState().updateHymnSlideTheme(contextPresentationId, contextSlideId, draftTheme.id);
        }
    } else {
        await hymnThemeService.updateTheme(draftTheme.id, draftTheme);
    }

    return { requiresUsageConfirmation: false };
}
