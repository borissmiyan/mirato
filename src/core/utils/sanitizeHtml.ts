import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
  'span', 'b', 'strong', 'i', 'em', 'u', 's', 'strike',
  'a', 'br', 'ul', 'ol', 'li', 'p', 'div', 'mark',
];

const ALLOWED_ATTR = ['style', 'href', 'class'];

const ALLOWED_STYLES = new Set([
  'color', 'background-color', 'font-size', 'font-family', 'font-weight', 'font-style',
  'text-decoration', 'text-align', 'line-height', 'letter-spacing', 'text-transform',
  'list-style-type', 'list-style-position', 'padding-left', 'margin-left',
  'display',
]);

const SAFE_CLASS_RE = /^[a-zA-Z0-9_\-\s:/[\].#]+$/;
const DANGEROUS_STYLE_RE = /url\s*\(|expression\s*\(|javascript\s*:|@import|\\/i;

let hookRegistered = false;

function ensureSanitizeHook(): void {
  if (hookRegistered) return;
  hookRegistered = true;

  DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
    const attrName = data.attrName.toLowerCase();

    if (attrName === 'href') {
      if (node.tagName !== 'A') {
        data.keepAttr = false;
        return;
      }
      const lower = (data.attrValue || '').trim().toLowerCase();
      if (!lower.startsWith('http://') && !lower.startsWith('https://') && !lower.startsWith('mailto:')) {
        data.keepAttr = false;
      }
      return;
    }

    if (attrName === 'class') {
      if (!SAFE_CLASS_RE.test(data.attrValue || '')) {
        data.keepAttr = false;
      }
      return;
    }

    if (attrName === 'style') {
      const stripped = (data.attrValue || '').replace(/\/\*[\s\S]*?\*\//g, '');
      if (DANGEROUS_STYLE_RE.test(stripped)) {
        data.keepAttr = false;
        return;
      }
      const safeDecls: string[] = [];
      for (const rawDecl of stripped.split(';')) {
        const colonIdx = rawDecl.indexOf(':');
        if (colonIdx === -1) continue;
        const prop = rawDecl.slice(0, colonIdx).trim().toLowerCase();
        const val = rawDecl.slice(colonIdx + 1).trim();
        if (prop && val && ALLOWED_STYLES.has(prop) && !DANGEROUS_STYLE_RE.test(val)) {
          safeDecls.push(`${prop}: ${val}`);
        }
      }
      if (safeDecls.length > 0) {
        data.attrValue = safeDecls.join('; ');
      } else {
        data.keepAttr = false;
      }
    }
  });
}

/**
 * Safely sanitizes HTML for rendering in the Slide Canvas using DOMPurify.
 * Allows basic formatting, lists, and specific inline styles used by the editor.
 */
export const sanitizeHtml = (html: string): string => {
  if (!html) return '';
  ensureSanitizeHook();

  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
  });
};
