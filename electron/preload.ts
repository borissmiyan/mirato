import { ipcRenderer, contextBridge, type IpcRendererEvent } from 'electron';

const ALLOWED_CHANNELS = {
    invoke: new Set([
        'backup:copy-snapshot', 'backup:delete-snapshot', 'backup:export-snapshot',
        'backup:import-snapshot-file', 'backup:list-snapshots', 'backup:open-folder',
        'backup:read-snapshot', 'backup:reveal-snapshot', 'backup:save-snapshot',
        'backup:share-snapshot', 'cache:clear', 'cache:get-size', 'close-projector',
        'close-stage', 'desktop-capturer:get-sources', 'export:save-collection',
        'export:save-file', 'font:install-system', 'get-displays', 'get-file-stats',
        'hymnal-audio:cancel-download', 'hymnal-audio:download-pack',
        'hymnal-audio:get-available-variants', 'hymnal-audio:install-from-file',
        'hymnal-audio:is-installed', 'hymnal-audio:list-installed',
        'hymnal-audio:remove-pack', 'hymnal-packs:cancel-download',
        'hymnal-packs:download-pack', 'hymnal-packs:fetch-catalog',
        'hymnal-packs:install-from-file', 'hymnal-packs:remove-downloaded',
        'hymns:generate-template', 'hymns:get-path', 'hymns:import-custom',
        'hymns:list-hymnals', 'hymns:read-cover', 'hymns:read-ektp',
        'hymns:read-manifest', 'hymns:read-mrtp-batch', 'hymns:remove-custom',
        'hymns:seed-bundled', 'media:compress-audio', 'media:compress-video',
        'media:delete-audio-file', 'media:delete-image-file', 'media:delete-video-file',
        'media:proxy', 'media:resolve-audio-path', 'media:save-audio-blob',
        'media:save-image-blob', 'media:save-video-blob', 'media:scan-disk-media',
        'media:trim', 'open-projector', 'open-stage', 'power:set-wake-lock',
        'projector:toggle-fullscreen', 'read-directory-recursive', 'read-file-data',
        'remote:discover-receiver', 'remote:get-info', 'remote:refresh',
        'remote:select-ip', 'remote:start', 'remote:stop', 'select-file',
        'select-folder', 'shell:show-item-in-folder', 'system:get-external-volumes',
        'templates:delete', 'templates:get-path', 'templates:list', 'templates:read',
        'templates:seed-bundled', 'templates:write',
    ]),
    send: new Set([
        'navigate-verse', 'projector-command', 'projector-ready',
        'projector:render-error', 'relay-keydown', 'remote:bible-results',
        'remote:hymn-results', 'remote:media-response', 'remote:send-relay-signal',
        'remote:update-state',
    ]),
    on: new Set([
        'hymnal-audio:progress', 'hymnal-packs:progress', 'main-process-message',
        'menu:export-gracelib', 'menu:export-presentation', 'menu:export-presentations',
        'menu:export-templates', 'navigate-verse', 'on-aspect-ratio-changed',
        'projector-closed', 'projector-command', 'projector-ready',
        'projector:render-error', 'relay-keydown', 'remote:client-disconnected',
        'remote:command-received', 'remote:projector-command', 'remote:relay-signal',
        'remote:request-media', 'remote:request-state', 'remote:set-privacy',
        'remote:speaker-connected', 'stage-closed',
    ]),
};

console.log('⚡️ Preload script initialized');

// --------- Expose some API to the Renderer process ---------
console.log('⚡️ Exposing electron bridge to window...');
contextBridge.exposeInMainWorld('electron', {
    ipcRenderer: {
        send(channel: string, ...args: unknown[]) {
            if (!ALLOWED_CHANNELS.send.has(channel)) {
                throw new Error(`Blocked unauthorized IPC send channel: ${channel}`);
            }
            ipcRenderer.send(channel, ...args);
        },
        on(channel: string, func: (...args: unknown[]) => void) {
            if (!ALLOWED_CHANNELS.on.has(channel)) {
                throw new Error(`Blocked unauthorized IPC on channel: ${channel}`);
            }
            const subscription = (_event: IpcRendererEvent, ...args: unknown[]) => func(...args);
            ipcRenderer.on(channel, subscription);
            return () => ipcRenderer.removeListener(channel, subscription);
        },
        invoke(channel: string, ...args: unknown[]) {
            if (!ALLOWED_CHANNELS.invoke.has(channel)) {
                return Promise.reject(new Error(`Blocked unauthorized IPC invoke channel: ${channel}`));
            }
            return ipcRenderer.invoke(channel, ...args);
        },
        selectFile(options?: unknown) {
            return ipcRenderer.invoke('select-file', options);
        },
        selectFolder() {
            return ipcRenderer.invoke('select-folder');
        },
        readDirectoryRecursive(path: string, extensions?: string[]) {
            return ipcRenderer.invoke('read-directory-recursive', path, extensions);
        },
        readFileData(path: string) {
            return ipcRenderer.invoke('read-file-data', path);
        },
        templates: {
            list: () => ipcRenderer.invoke('templates:list'),
            read: (filename: string) => ipcRenderer.invoke('templates:read', filename),
            write: (filename: string, data: Uint8Array) => ipcRenderer.invoke('templates:write', filename, data),
            delete: (filename: string) => ipcRenderer.invoke('templates:delete', filename),
            getPath: () => ipcRenderer.invoke('templates:get-path'),
            seedBundled: () => ipcRenderer.invoke('templates:seed-bundled'),
        },
        export: {
            saveFile: (options?: unknown) => ipcRenderer.invoke('export:save-file', options),
            saveCollection: (options?: unknown) => ipcRenderer.invoke('export:save-collection', options),
        },
        onAspectRatioChanged(callback: (ratio: number) => void) {
            const sub = (_event: IpcRendererEvent, ratio: number) => callback(ratio);
            ipcRenderer.on('on-aspect-ratio-changed', sub);
            return () => ipcRenderer.removeListener('on-aspect-ratio-changed', sub);
        },
        getDesktopSources: (options?: unknown) => ipcRenderer.invoke('desktop-capturer:get-sources', options),
        remote: {
            start: () => ipcRenderer.invoke('remote:start'),
            stop: () => ipcRenderer.invoke('remote:stop'),
            getInfo: () => ipcRenderer.invoke('remote:get-info'),
            discoverReceiver: () => ipcRenderer.invoke('remote:discover-receiver'),
            refresh: () => ipcRenderer.invoke('remote:refresh'),
            selectIp: (ip: string) => ipcRenderer.invoke('remote:select-ip', ip),
            updateState: (payload: unknown) => ipcRenderer.send('remote:update-state', payload),
            onCommand: (callback: (command: string, payload?: unknown) => void) => {
                const sub = (_event: IpcRendererEvent, command: string, payload?: unknown) => callback(command, payload);
                ipcRenderer.on('remote:command-received', sub);
                return () => ipcRenderer.removeListener('remote:command-received', sub);
            },
            sendResults: (requestId: string, results: unknown) => ipcRenderer.send('remote:bible-results', { requestId, results }),
            onRelaySignal: (callback: (signal: unknown) => void) => {
                const sub = (_event: IpcRendererEvent, signal: unknown) => callback(signal);
                ipcRenderer.on('remote:relay-signal', sub);
                return () => ipcRenderer.removeListener('remote:relay-signal', sub);
            },
            sendRelaySignal: (signal: unknown) => ipcRenderer.send('remote:send-relay-signal', signal),
            onSpeakerConnected: (callback: (speaker: unknown) => void) => {
                const sub = (_event: IpcRendererEvent, speaker: unknown) => callback(speaker);
                ipcRenderer.on('remote:speaker-connected', sub);
                return () => ipcRenderer.removeListener('remote:speaker-connected', sub);
            },
            onClientDisconnected: (callback: () => void) => {
                const sub = () => callback();
                ipcRenderer.on('remote:client-disconnected', sub);
                return () => ipcRenderer.removeListener('remote:client-disconnected', sub);
            },
            onSetPrivacy: (callback: (active: boolean) => void) => {
                const sub = (_event: IpcRendererEvent, active: boolean) => callback(active);
                ipcRenderer.on('remote:set-privacy', sub);
                return () => ipcRenderer.removeListener('remote:set-privacy', sub);
            },
        },
        power: {
            setWakeLock: (enabled: boolean) => ipcRenderer.invoke('power:set-wake-lock', enabled),
        },
        hymns: {
            getPath: () => ipcRenderer.invoke('hymns:get-path'),
            seedBundled: () => ipcRenderer.invoke('hymns:seed-bundled'),
            listHymnals: (libraryDir: string) => ipcRenderer.invoke('hymns:list-hymnals', libraryDir),
            readCover: (hymnalDirPath: string) => ipcRenderer.invoke('hymns:read-cover', hymnalDirPath),
            readManifest: (hymnalDirPath: string) => ipcRenderer.invoke('hymns:read-manifest', hymnalDirPath),
            readEktp: (hymnalDirPath: string, filename: string) => ipcRenderer.invoke('hymns:read-ektp', hymnalDirPath, filename),
            readMrtpBatch: (hymnalDirPath: string, filenames: string[]) => ipcRenderer.invoke('hymns:read-mrtp-batch', hymnalDirPath, filenames),
            importCustom: () => ipcRenderer.invoke('hymns:import-custom'),
            removeCustom: (dirName: string) => ipcRenderer.invoke('hymns:remove-custom', dirName),
            generateTemplate: () => ipcRenderer.invoke('hymns:generate-template'),
        },
        hymnalAudio: {
            listInstalled: () => ipcRenderer.invoke('hymnal-audio:list-installed'),
            isInstalled: (hymnalId: string, variant?: 'minus' | 'plus') =>
                ipcRenderer.invoke('hymnal-audio:is-installed', hymnalId, variant),
            getAvailableVariants: (hymnalId: string, hymnNumber: number) =>
                ipcRenderer.invoke('hymnal-audio:get-available-variants', hymnalId, hymnNumber),
            downloadPack: (params: {
                hymnalId: string;
                variant?: 'minus' | 'plus';
                url?: string;
                version?: number;
                expectedSha256?: string;
                expectedBytes?: number;
                parts?: Array<{ url: string; sha256?: string; sizeBytes?: number }>;
            }) => ipcRenderer.invoke('hymnal-audio:download-pack', params),
            cancelDownload: (hymnalId: string, variant?: 'minus' | 'plus') =>
                ipcRenderer.invoke('hymnal-audio:cancel-download', hymnalId, variant),
            installFromFile: (hymnalId: string, version?: number, variant?: 'minus' | 'plus') =>
                ipcRenderer.invoke('hymnal-audio:install-from-file', hymnalId, version, variant),
            removePack: (hymnalId: string, variant?: 'minus' | 'plus') =>
                ipcRenderer.invoke('hymnal-audio:remove-pack', hymnalId, variant),
            onProgress: (callback: (payload: unknown) => void) => {
                const sub = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
                ipcRenderer.on('hymnal-audio:progress', sub);
                return () => ipcRenderer.removeListener('hymnal-audio:progress', sub);
            },
        },
        hymnalPacks: {
            fetchCatalog: (params: { url: string; etag?: string }) =>
                ipcRenderer.invoke('hymnal-packs:fetch-catalog', params),
            downloadPack: (params: {
                hymnalId: string;
                language?: string;
                url?: string;
                expectedSha256?: string;
                expectedBytes?: number;
                parts?: Array<{ url: string; sha256?: string; sizeBytes?: number }>;
            }) => ipcRenderer.invoke('hymnal-packs:download-pack', params),
            cancelDownload: (hymnalId: string) =>
                ipcRenderer.invoke('hymnal-packs:cancel-download', hymnalId),
            installFromFile: (filter?: { includeLyrics?: boolean; includeMinus?: boolean; includePlus?: boolean }) =>
                ipcRenderer.invoke('hymnal-packs:install-from-file', filter),
            removeDownloaded: (hymnalId: string, language?: string) =>
                ipcRenderer.invoke('hymnal-packs:remove-downloaded', hymnalId, language),
            onProgress: (callback: (payload: unknown) => void) => {
                const sub = (_event: IpcRendererEvent, payload: unknown) => callback(payload);
                ipcRenderer.on('hymnal-packs:progress', sub);
                return () => ipcRenderer.removeListener('hymnal-packs:progress', sub);
            },
        },
    },
});
