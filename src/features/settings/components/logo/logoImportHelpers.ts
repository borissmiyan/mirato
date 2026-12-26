import { LogoService } from '@/core/services/logoService';
import { getLocalResourceUrl } from '@/core/hooks/useMediaUrl';
import { IpcService } from '@/core/services/ipcService';
import { usePresenterStore } from '@/features/presenter/store/presenterStore';
import type { ILogo, ILogoGroup } from '@/core/types';

export async function importSingleLogoFile(
    dialogTitle: string,
    groupId?: string
): Promise<ILogo | null> {
    const filePaths = await IpcService.selectFile({ title: dialogTitle });
    if (!filePaths || filePaths.length === 0) return null;

    const filePath = filePaths[0];
    if (!filePath) return null;

    const fileName = filePath.split(/[/\\]/).pop() || 'Logo';
    const logoId = crypto.randomUUID();

    const result = await IpcService.invoke<{ data: Uint8Array; mimeType: string } | null>('read-file-data', filePath);
    if (!result) return null;
    const blob = new Blob([new Uint8Array(result.data)], { type: result.mimeType });

    await LogoService.saveLogo({
        id: logoId,
        name: fileName,
        data: blob,
        mimeType: blob.type,
    });

    return {
        id: logoId,
        name: fileName,
        url: getLocalResourceUrl(filePath) ?? '',
        isFromDb: true,
        groupId: groupId || undefined,
    };
}

export async function importLogosFromDirectory(folderPath: string): Promise<ILogo[]> {
    const results: ILogo[] = await IpcService.invoke<ILogo[]>('read-directory-recursive', folderPath);

    return Promise.all(results.map(async (l) => {
        try {
            const originalPath = l.url.replace(/^local-resource:\/\/(localhost)?/, '');
            const result = await IpcService.invoke<{ data: Uint8Array; mimeType: string } | null>('read-file-data', originalPath);
            if (!result) throw new Error('Failed to read file data');

            const blob = new Blob([new Uint8Array(result.data)], { type: result.mimeType });
            await LogoService.saveLogo({
                id: l.id,
                name: l.name,
                data: blob,
                mimeType: blob.type,
            });
            return { ...l, url: l.url, isFromDb: true };
        } catch (e) {
            console.error('Failed to import logo to DB:', l.name, e);
            return l;
        }
    }));
}

export async function fetchNewFolderLogos(group: ILogoGroup): Promise<ILogo[]> {
    if (!group.folderPath) return [];
    const results: ILogo[] = await IpcService.invoke<ILogo[]>('read-directory-recursive', group.folderPath);
    const existingUrls = new Set(group.logos.map(l => l.url));
    const newLogos = results.filter(l => !existingUrls.has(l.url));
    if (newLogos.length === 0) return [];

    return Promise.all(newLogos.map(async (l) => {
        const resp = await fetch(l.url);
        const blob = await resp.blob();
        await LogoService.saveLogo({
            id: l.id,
            name: l.name,
            data: blob,
            mimeType: blob.type,
        });
        return { ...l, url: '', isFromDb: true };
    }));
}

export function removeLogoFromGroupInStore(logoId: string, groupId: string): void {
    const { settings: s } = usePresenterStore.getState();
    const newGroups = s.logo.customGroups.map(g =>
        g.id === groupId
            ? { ...g, logos: g.logos.filter(l => l.id !== logoId) }
            : g
    );
    const wasActive = s.logo.activeLogoId === logoId;
    usePresenterStore.setState({
        settings: {
            ...s,
            logo: {
                ...s.logo,
                customGroups: newGroups,
                activeLogoId: wasActive ? null : s.logo.activeLogoId,
            },
        },
    });
    usePresenterStore.getState().syncSettings();
}
