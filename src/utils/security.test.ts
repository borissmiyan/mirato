import { describe, it, expect } from 'vitest';
import { sanitizeSvg, sanitizeHtml, isSafeUrl } from './security';

describe('security utilities (XSS & URL sanitization)', () => {
    it('sanitizeSvg strips script, foreignObject, and inline event handlers while keeping valid SVG geometry', () => {
        const dirty =
            '<svg viewBox="0 0 100 100" onload="alert(1)"><script>evil()</script><foreignObject><div>x</div></foreignObject><path d="M0 0 L10 10" vector-effect="non-scaling-stroke" onclick="steal()"/></svg>';
        const clean = sanitizeSvg(dirty);

        expect(clean).toContain('<path');
        expect(clean).toContain('vector-effect="non-scaling-stroke"');
        expect(clean).not.toContain('<script');
        expect(clean).not.toContain('foreignObject');
        expect(clean).not.toContain('onload');
        expect(clean).not.toContain('onclick');
        expect(sanitizeSvg(null)).toBe('');
        expect(sanitizeSvg('   ')).toBe('');
    });

    it('sanitizeHtml removes dangerous tags and event attributes while preserving benign markup', () => {
        const dirty = '<p onclick="hack()">Hello <strong>World</strong></p><iframe src="https://evil.test"></iframe><script>alert(1)</script>';
        const clean = sanitizeHtml(dirty);

        expect(clean).toContain('<strong>World</strong>');
        expect(clean).not.toContain('<script');
        expect(clean).not.toContain('<iframe');
        expect(clean).not.toContain('onclick');
        expect(sanitizeHtml(undefined)).toBe('');
    });

    it('isSafeUrl blocks javascript:, vbscript:, obfuscated control chars, and data:text/html while allowing safe media URLs', () => {
        expect(isSafeUrl('https://mirato.app/guide')).toBe(true);
        expect(isSafeUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
        expect(isSafeUrl('data:image/webp;base64,AAAA')).toBe(true);
        expect(isSafeUrl('data:application/pdf;base64,JVBERi0=')).toBe(true);

        expect(isSafeUrl('javascript:alert(1)')).toBe(false);
        expect(isSafeUrl('  JaVa\tScRiPt:alert(1)')).toBe(false);
        expect(isSafeUrl('vbscript:msgbox(1)')).toBe(false);
        expect(isSafeUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
        expect(isSafeUrl('')).toBe(false);
        expect(isSafeUrl(null)).toBe(false);
    });
});
