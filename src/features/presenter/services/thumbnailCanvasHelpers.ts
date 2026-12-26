import { db } from '@/core/db';
import { ICanvasItem } from '@/core/types';

export interface CanvasRenderResult {
    rendered: boolean;
    missingAsset: boolean;
}

/**
 * Resolves an image source from Dexie (backgrounds or mediaPool) or direct URL.
 */
export async function resolveThumbnailImageSource(mediaId?: string, url?: string): Promise<Blob | string | null> {
    if (mediaId) {
        const bgEntry = await db.backgrounds.get(mediaId);
        if (bgEntry?.data) return bgEntry.data;
        const poolEntry = await db.mediaPool.get(mediaId);
        if (poolEntry?.data) return poolEntry.data;
    }
    if (url && (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('http') || url.startsWith('/') || url.startsWith('local://'))) {
        return url;
    }
    return null;
}

/**
 * Strips lightweight HTML tags from rich text strings for Canvas2D thumbnails.
 */
export function stripThumbnailHtml(raw: string): string {
    return raw
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|li)>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .trim();
}

/**
 * Renders a single canvas item (image, shape, text) onto a Canvas2D thumbnail context.
 */
export async function renderThumbnailCanvasItem(
    ctx: CanvasRenderingContext2D,
    item: ICanvasItem,
    width: number,
    height: number,
    loadImage: (source: Blob | string) => Promise<HTMLImageElement | null>
): Promise<CanvasRenderResult> {
    const px = (item.x / 100) * width;
    const py = (item.y / 100) * height;
    const pw = (item.width / 100) * width;
    const ph = (item.height / 100) * height;

    ctx.save();
    ctx.globalAlpha = item.opacity ?? 1;

    if (item.type === 'image') {
        const src = await resolveThumbnailImageSource(item.image?.id, item.image?.url);
        if (!src) {
            ctx.restore();
            return { rendered: false, missingAsset: true };
        }
        const img = await loadImage(src);
        if (!img) {
            ctx.restore();
            return { rendered: false, missingAsset: true };
        }
        ctx.drawImage(img, px, py, pw, ph);
        ctx.restore();
        return { rendered: true, missingAsset: false };
    }

    if (item.type === 'shape') {
        const firstFill = item.fills?.find((f) => f.visible !== false);
        const fillColor = firstFill?.type === 'color' ? firstFill.color : firstFill?.gradient?.from;
        if (fillColor) {
            ctx.fillStyle = fillColor;
            if (item.shape?.shapeType === 'circle') {
                ctx.beginPath();
                ctx.ellipse(px + pw / 2, py + ph / 2, pw / 2, ph / 2, 0, 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.fillRect(px, py, pw, ph);
            }
            ctx.restore();
            return { rendered: true, missingAsset: false };
        }
        ctx.restore();
        return { rendered: false, missingAsset: false };
    }

    if (item.type === 'text' && item.text?.content) {
        const plain = stripThumbnailHtml(item.text.content);
        if (!plain) {
            ctx.restore();
            return { rendered: false, missingAsset: false };
        }
        const scale = width / 1920;
        const fontSize = Math.max(6, Math.round((item.text.fontSize || 48) * scale));
        const weight = item.text.isBold ? '700' : String(item.text.fontWeight || '600');
        const textFill = item.text.textFills?.find((f) => f.visible !== false && f.type === 'color')?.color;
        ctx.fillStyle = textFill || item.text.color || '#ffffff';
        ctx.font = `${weight} ${fontSize}px ${item.text.fontFamily || 'Inter'}, sans-serif`;
        const align = item.text.alignHorizontal || item.text.textAlign || 'center';
        ctx.textAlign = align === 'left' ? 'left' : align === 'right' ? 'right' : 'center';
        ctx.textBaseline = 'top';

        const maxW = Math.max(20, pw);
        const anchorX = align === 'left' ? px : align === 'right' ? px + pw : px + pw / 2;
        const lineH = fontSize * 1.25;
        const paragraphs = plain.split('\n');
        const lines: string[] = [];
        for (const para of paragraphs) {
            const words = para.split(/\s+/).filter(Boolean);
            let current = '';
            for (const word of words) {
                const next = current ? `${current} ${word}` : word;
                if (ctx.measureText(next).width > maxW && current) {
                    lines.push(current);
                    current = word;
                } else {
                    current = next;
                }
            }
            if (current) lines.push(current);
        }

        const maxLines = Math.max(1, Math.floor(ph / lineH));
        const drawLines = lines.slice(0, maxLines);
        const totalH = drawLines.length * lineH;
        const startY = item.text.alignVertical === 'bottom'
            ? py + Math.max(0, ph - totalH)
            : item.text.alignVertical === 'top'
                ? py
                : py + Math.max(0, (ph - totalH) / 2);

        drawLines.forEach((line, idx) => {
            ctx.fillText(line, anchorX, startY + idx * lineH, maxW);
        });

        ctx.restore();
        return { rendered: true, missingAsset: false };
    }

    ctx.restore();
    return { rendered: false, missingAsset: false };
}
