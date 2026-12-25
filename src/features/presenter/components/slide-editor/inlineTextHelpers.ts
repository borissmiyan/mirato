import React from 'react';
import { ICanvasItem } from '@/core/types';

export function applySelectionCustomStyle(styles: Record<string, string>) {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;

    const range = selection.getRangeAt(0);
    const span = document.createElement('span');
    Object.assign(span.style, styles);

    try {
        span.appendChild(range.extractContents());
        range.insertNode(span);

        const newRange = document.createRange();
        newRange.selectNodeContents(span);
        selection.removeAllRanges();
        selection.addRange(newRange);
        return true;
    } catch {
        return false;
    }
}

export function executeInlineTextCommand(
    editorEl: HTMLDivElement,
    command: string,
    value: string | undefined,
    baseFontSize: number | undefined
) {
    editorEl.focus();

    switch (command) {
        case 'bold':
            document.execCommand('bold', false);
            break;
        case 'italic':
            document.execCommand('italic', false);
            break;
        case 'underline':
            document.execCommand('underline', false);
            break;
        case 'strikethrough':
            document.execCommand('strikeThrough', false);
            break;
        case 'foreColor':
            document.execCommand('foreColor', false, value);
            break;
        case 'fontName':
            if (window.getSelection()?.isCollapsed === false && value) {
                applySelectionCustomStyle({ fontFamily: value });
            }
            break;
        case 'fontSize':
            if (window.getSelection()?.isCollapsed === false && value) {
                const baseSize = typeof baseFontSize === 'number' ? baseFontSize : 32;
                const newSizePx = parseFloat(value);
                if (!isNaN(newSizePx) && baseSize > 0) {
                    const emValue = (newSizePx / baseSize).toFixed(3);
                    applySelectionCustomStyle({ fontSize: `${emValue}em` });
                }
            }
            break;
        case 'undo':
            document.execCommand('undo', false);
            break;
        case 'redo':
            document.execCommand('redo', false);
            break;
        case 'textCase':
            if (value) {
                applySelectionCustomStyle({ textTransform: value === 'none' ? 'none' : value === 'titlecase' ? 'capitalize' : value });
            }
            break;
        case 'fontWeight':
            if (value) applySelectionCustomStyle({ fontWeight: value });
            break;
        case 'letterSpacing':
            if (value) applySelectionCustomStyle({ letterSpacing: value });
            break;
        case 'lineHeight':
            if (value) applySelectionCustomStyle({ lineHeight: value });
            break;
        case 'paragraphSpacing':
            if (value) applySelectionCustomStyle({ marginBottom: value });
            break;
        case 'listType': {
            const isUnordered = document.queryCommandState('insertUnorderedList');
            const isOrdered = document.queryCommandState('insertOrderedList');

            if (value === 'disc' || value === 'circle' || value === 'square') {
                if (isOrdered) document.execCommand('insertOrderedList', false);
                if (!isUnordered) document.execCommand('insertUnorderedList', false);
            } else if (value === 'decimal' || value === 'lower-alpha' || value === 'upper-alpha') {
                if (isUnordered) document.execCommand('insertUnorderedList', false);
                if (!isOrdered) document.execCommand('insertOrderedList', false);
            } else {
                if (isUnordered) document.execCommand('insertUnorderedList', false);
                if (isOrdered) document.execCommand('insertOrderedList', false);
            }
            break;
        }
    }

    const event = new Event('input', { bubbles: true });
    editorEl.dispatchEvent(event);
}

export function buildInlineCommonTextStyle(
    textData: NonNullable<ICanvasItem['text']>,
    activeFontFamily: string,
    fittedFontSize: number,
    activeFontWeight: string | number,
    resizingMode: string
): React.CSSProperties {
    return {
        fontFamily: activeFontFamily,
        fontSize: `${fittedFontSize}px`,
        fontWeight: activeFontWeight,
        textAlign: (textData.alignHorizontal || textData.textAlign || 'center') as React.CSSProperties['textAlign'],
        lineHeight: textData.lineHeight || 1.3,
        letterSpacing: typeof textData.letterSpacing === 'number'
            ? `${textData.letterSpacing}px`
            : (parseFloat(textData.letterSpacing as string) || 0) + 'px',
        fontStyle: textData.isItalic ? 'italic' : 'normal',
        textDecorationLine: [textData.isStrikethrough ? 'line-through' : '', textData.isUnderline ? 'underline' : ''].filter(Boolean).join(' ') || 'none',
        textTransform: textData.textCase === 'uppercase' ? 'uppercase' : textData.textCase === 'lowercase' ? 'lowercase' : textData.textCase === 'titlecase' ? 'capitalize' : 'none',
        whiteSpace: resizingMode === 'auto-width' ? 'pre' : 'pre-wrap',
        wordBreak: resizingMode === 'auto-width' ? 'normal' : 'break-word',
        '--list-style': textData.listType === 'circle' ? 'circle' :
            textData.listType === 'square' ? 'square' :
            textData.listType === 'lower-alpha' ? 'lower-alpha' :
            textData.listType === 'upper-alpha' ? 'upper-alpha' :
            textData.listType === 'lower-roman' ? 'lower-roman' :
            textData.listType === 'upper-roman' ? 'upper-roman' :
            textData.listType === 'decimal' ? 'decimal' : 'disc'
    } as React.CSSProperties;
}

export function buildInlineEditorStylesheet(isRichFill: boolean): string {
    return `
        .stroke-layer-content * { 
            color: transparent !important; 
            -webkit-text-fill-color: transparent !important; 
            text-decoration: none !important;
        }
        .stroke-layer-content *::marker {
            color: transparent !important; 
        }
        ${isRichFill ? '.rich-media-text-fill * { color: transparent !important; -webkit-text-fill-color: transparent !important; }' : ''}
        ul, ol { 
            margin-top: 0.5em !important; 
            margin-bottom: 0.5em !important; 
            padding-left: 1.5em !important; 
            list-style-position: outside !important;
            display: block !important;
        }
        ul { list-style-type: var(--list-style, disc) !important; }
        ol { list-style-type: var(--list-style, decimal) !important; }
        li { margin-bottom: 0.2em !important; display: list-item !important; }
        li::marker { 
            color: ${isRichFill ? 'white' : 'inherit'} !important; 
            -webkit-text-fill-color: ${isRichFill ? 'white' : 'inherit'} !important;
        }
    `;
}
