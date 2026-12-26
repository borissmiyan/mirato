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
 * Applies CSS text-transform equivalent (`uppercase` / `lowercase` / `titlecase`).
 */
function applyTextCase(text: string, textCase?: string): string {
    if (textCase === 'uppercase') return text.toUpperCase();
    if (textCase === 'lowercase') return text.toLowerCase();
    if (textCase === 'titlecase') {
        return text.replace(/\b\p{L}/gu, (ch) => ch.toUpperCase());
    }
    return text;
}

/**
 * Renders a single canvas item (image, shape, text) onto a Canvas2D thumbnail context.
 * Uses the exact same pivot-centered coordinate system as getCanvasItemStyle().
 */
export async function renderThumbnailCanvasItem(
    ctx: CanvasRenderingContext2D,
    item: ICanvasItem,
    width: number,
    height: number,
    loadImage: (source: Blob | string) => Promise<HTMLImageElement | null>
): Promise<CanvasRenderResult> {
    const pw = (item.width / 100) * width;
    const ph = (item.height / 100) * height;
    const pivotX = (item.pivotX ?? 50) / 100;
    const pivotY = (item.pivotY ?? 50) / 100;
    const originX = (item.x / 100) * width;
    const originY = (item.y / 100) * height;
    const px = originX - pivotX * pw;
    const py = originY - pivotY * ph;

    ctx.save();
    ctx.globalAlpha = item.opacity ?? 1;
    if (item.rotation) {
        ctx.translate(originX, originY);
        ctx.rotate((item.rotation * Math.PI) / 180);
        ctx.translate(-originX, -originY);
    }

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
        const stripped = stripThumbnailHtml(item.text.content);
        if (!stripped) {
            ctx.restore();
            return { rendered: false, missingAsset: false };
        }
        const plain = applyTextCase(stripped, item.text.textCase);
        const scale = width / 1920;
        const fontSize = Math.max(5, (item.text.fontSize || 48) * scale);
        const weight = item.text.isBold ? '700' : String(item.text.fontWeight || '600');
        const stylePrefix = item.text.isItalic ? 'italic ' : '';
        const textFill = item.text.textFills?.find((f) => f.visible !== false && f.type === 'color')?.color;
        ctx.fillStyle = textFill || item.text.color || '#ffffff';
        const family = item.text.fontFamily ? `"${item.text.fontFamily}", Inter, serif` : 'Inter, sans-serif';
        ctx.font = `${stylePrefix}${weight} ${fontSize.toFixed(1)}px ${family}`;
        const align = item.text.alignHorizontal || item.text.textAlign || 'center';
        ctx.textAlign = align === 'left' ? 'left' : align === 'right' ? 'right' : 'center';
        ctx.textBaseline = 'top';

        const isAutoW = item.text.resizingMode === 'auto-width';
        const isAutoH = item.text.resizingMode === 'auto-height' || isAutoW;
        const maxW = isAutoW ? width : Math.max(16, pw);
        const rawLh = typeof item.text.lineHeight === 'number' ? item.text.lineHeight : Number(item.text.lineHeight) || 1.25;
        const lineH = fontSize * (rawLh > 4 ? rawLh / Math.max(1, item.text.fontSize || 48) : rawLh);
        const paragraphs = plain.split('\n');
        const lines: string[] = [];
        for (const para of paragraphs) {
            if (isAutoW) {
                if (para.trim()) lines.push(para.trim());
                continue;
            }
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

        // Match DOM getCanvasItemStyle(): auto-height / auto-width use max-content (never truncate lines by item.height)
        const drawLines = isAutoH
            ? lines
            : lines.slice(0, Math.max(1, Math.floor(ph / Math.max(1, lineH))));
        const totalH = drawLines.length * lineH;
        const measuredW = isAutoW
            ? Math.max(16, ...drawLines.map((l) => ctx.measureText(l).width))
            : pw;
        const effectivePx = originX - pivotX * measuredW;
        const effectiveH = isAutoH ? totalH : ph;
        const effectivePy = originY - pivotY * effectiveH;
        const anchorX = align === 'left'
            ? effectivePx
            : align === 'right'
                ? effectivePx + measuredW
                : effectivePx + measuredW / 2;
        const startY = isAutoH
            ? effectivePy
            : item.text.alignVertical === 'bottom'
                ? effectivePy + Math.max(0, ph - totalH)
                : item.text.alignVertical === 'top'
                    ? effectivePy
                    : effectivePy + Math.max(0, (ph - totalH) / 2);

        drawLines.forEach((line, idx) => {
            ctx.fillText(line, anchorX, startY + idx * lineH, isAutoW ? undefined : maxW);
        });

        ctx.restore();
        return { rendered: true, missingAsset: false };
    }

    ctx.restore();
    return { rendered: false, missingAsset: false };
}
