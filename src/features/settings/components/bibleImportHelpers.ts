import { BibleService } from '@/core/services/bibleService';
import ParserWorker from '@/core/workers/parser.worker?worker';
import { zefaniaParser } from '@/core/parsers/zefaniaParser';

export async function importBibleFile(file: File, unsupportedFormatMsg: string): Promise<string | null> {
    if (file.name.toLowerCase().endsWith('.xml')) {
        try {
            const text = await file.text();
            const data = await zefaniaParser.parse(text, file.name);
            await BibleService.saveBibleData(data);
            return data.translation?.id ?? null;
        } catch (e: unknown) {
            throw new Error(`XML Import Error: ${e instanceof Error ? e.message : String(e)}`);
        }
    }

    if (file.name.toLowerCase().match(/\.sqlite3?$/)) {
        const worker = new ParserWorker();
        let importedTranslationId: string | null = null;
        await new Promise<void>((resolve, reject) => {
            let settled = false;
            const safeResolve = () => { if (!settled) { settled = true; resolve(); } };
            const safeReject = (err: unknown) => { if (!settled) { settled = true; reject(err); } };

            worker.onmessage = async (msg) => {
                const { type, data, error: workerErr } = msg.data;
                try {
                    if (type === 'metadata') {
                        await BibleService.saveTranslationAndBooks(data.translation, data.books);
                        importedTranslationId = data.translation.id;
                    } else if (type === 'chunk') {
                        await BibleService.saveVerseChunk(data);
                    } else if (type === 'success') {
                        worker.terminate();
                        safeResolve();
                    } else if (type === 'error') {
                        throw new Error(workerErr);
                    }
                } catch (err) {
                    worker.terminate();
                    safeReject(err);
                }
            };
            worker.onerror = (err) => { worker.terminate(); safeReject(err); };

            file.arrayBuffer().then(buffer => worker.postMessage({ fileType: 'sqlite', content: buffer, fileName: file.name }));
        });
        return importedTranslationId;
    }

    throw new Error(unsupportedFormatMsg);
}
