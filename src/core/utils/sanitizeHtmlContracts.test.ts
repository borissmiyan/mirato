import { describe, it, expect } from 'vitest';
import { sanitizeHtml } from './sanitizeHtml';

describe('sanitizeHtml DOMPurify security contracts', () => {
    it('strips javascript: URLs and href on non-anchor tags', () => {
        expect(sanitizeHtml('<a href="javascript:alert(1)">click</a>')).not.toContain('javascript:');
        expect(sanitizeHtml('<span href="https://example.com">x</span>')).not.toContain('href=');
        expect(sanitizeHtml('<a href="https://example.com">ok</a>')).toContain('href="https://example.com"');
    });

    it('strips dangerous CSS expressions and url() while keeping allowed styles', () => {
        const dirty = '<span style="color: red; background-image: url(javascript:alert(1)); font-weight: bold">hi</span>';
        const clean = sanitizeHtml(dirty);
        expect(clean).not.toContain('url(');
        expect(clean).not.toContain('javascript:');

        const safe = '<span style="color: red; font-weight: bold">ok</span>';
        const cleanSafe = sanitizeHtml(safe);
        expect(cleanSafe).toContain('color: red');
        expect(cleanSafe).toContain('font-weight: bold');
    });

    it('strips SVG/mXSS payloads cleanly', () => {
        const mxss = '<svg><desc><![CDATA[</desc><script>alert(1)</script>]]></svg><p>Safe</p>';
        const clean = sanitizeHtml(mxss);
        expect(clean).not.toContain('<script');
        expect(clean).not.toContain('<svg');
        expect(clean).toContain('<p>Safe</p>');
    });
});
