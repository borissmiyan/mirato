// @harness-ignore: silent-catch-ui (non-blocking background/best-effort fallback logged to console)
import React, { useEffect, useRef } from 'react';
import { useAtomValue } from 'jotai';
import { ICanvasItem } from '@/core/types';
import { cn } from '@/core/utils/cn';
import { ensureLayers } from '@/core/utils/styleMigration';
import { needsFauxBold } from '@/core/services/fontService';
import { sanitizePasteHtml } from '@/core/utils/sanitizePaste';
import { sanitizeHtml } from '@/core/utils/sanitizeHtml';
import { textCommandAtom } from '@/core/store/uiAtoms';
import { normalizeHtml } from '@/features/presenter/utils/normalizeContentEditableHtml';
import { getComputedColor } from '@/core/utils/blendEngine';

import { useRichTextBackground } from './hooks/useRichTextBackground';
import {
    executeInlineTextCommand,
    buildInlineCommonTextStyle,
    buildInlineEditorStylesheet,
} from './inlineTextHelpers';

interface InlineTextEditorProps {
    item: ICanvasItem;
    fittedFontSize: number;
    activeFontFamily: string;
    activeFontWeight: string | number;
    onSave: (id: string, newContent: string) => void;
    onInput?: (id: string, newContent: string) => void;
    onCancel: () => void;
}

interface InlineTextEditorContentProps extends InlineTextEditorProps {
    textData: NonNullable<ICanvasItem['text']>;
}

const InlineTextEditorContent: React.FC<InlineTextEditorContentProps> = ({
    item,
    textData,
    fittedFontSize,
    activeFontFamily,
    activeFontWeight,
    onSave,
    onInput,
    onCancel
}) => {
    const editorRef = useRef<HTMLDivElement>(null);
    const fills = ensureLayers(textData.textFills);
    const isRichFill = fills.length > 0 && (fills.length > 1 || fills[0].type !== 'color');
    const resizingMode = textData.resizingMode || 'auto-height';
    const isAutoWidth = resizingMode === 'auto-width';
    const isAutoHeight = resizingMode === 'auto-height';
    const isFlowMode = isAutoWidth || isAutoHeight;

    const isShiftPressed = useRef(false);

    useEffect(() => {
        const handleGlobalKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Shift') isShiftPressed.current = true;
        };
        const handleGlobalKeyUp = (e: KeyboardEvent) => {
            if (e.key === 'Shift') isShiftPressed.current = false;
        };
        window.addEventListener('keydown', handleGlobalKeyDown);
        window.addEventListener('keyup', handleGlobalKeyUp);
        return () => {
            window.removeEventListener('keydown', handleGlobalKeyDown);
            window.removeEventListener('keyup', handleGlobalKeyUp);
        };
    }, []);

    const dynamicCSS = useRichTextBackground(fills);

    const finalColor = React.useMemo(() => {
        if (isRichFill || fills.length === 0) return 'transparent';
        return getComputedColor(fills, textData.color || 'white');
    }, [fills, isRichFill, textData.color]);

    useEffect(() => {
        if (editorRef.current) {
            const safeContent = sanitizeHtml(textData.content || '');
            // @harness-ignore: unsafe-html (sanitized via DOMPurify sanitizeHtml)
            if (editorRef.current.innerHTML !== safeContent) {
                editorRef.current.innerHTML = safeContent;
            }
            editorRef.current.focus();
            const range = document.createRange();
            const selection = window.getSelection();
            range.selectNodeContents(editorRef.current);
            range.collapse(false);
            selection?.removeAllRanges();
            selection?.addRange(range);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally runs only on item mount to prevent resetting cursor
    }, [item.id]);

    const textCommand = useAtomValue(textCommandAtom);

    useEffect(() => {
        if (!textCommand || !editorRef.current) return;
        executeInlineTextCommand(editorRef.current, textCommand.command, textCommand.value, textData.fontSize);
    }, [textCommand, textData.fontSize]);

    const textStrokes = React.useMemo(() => {
        return textData.textStrokes?.filter(s => s.visible !== false) || [];
    }, [textData.textStrokes]);

    const hasTextStrokes = textStrokes.length > 0;
    const [currentContent, setCurrentContent] = React.useState(textData.content);

    const handleInput = (e: React.FormEvent<HTMLDivElement>) => {
        const content = e.currentTarget.innerHTML;
        setCurrentContent(content);
        onInput?.(item.id, content);
    };

    const vAlignCss = (textData.alignVertical || 'middle') === 'top' ? 'flex-start'
        : (textData.alignVertical || 'middle') === 'bottom' ? 'flex-end' : 'center';

    const commonTextStyle = buildInlineCommonTextStyle(
        textData,
        activeFontFamily,
        fittedFontSize,
        activeFontWeight,
        resizingMode
    );

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        e.stopPropagation();
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            onSave(item.id, normalizeHtml(editorRef.current?.innerHTML || ''));
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
        }
        if (e.key.toLowerCase() === 'c' && (e.metaKey || e.ctrlKey) && e.altKey && e.shiftKey) {
            e.preventDefault();
            if (editorRef.current) {
                const textWithBreaks = editorRef.current.innerHTML
                    .replace(/<br\s*\/?>/gi, '\n')
                    .replace(/<[^>]+>/g, '')
                    .replace(/\n/g, '<br>');
                editorRef.current.innerHTML = textWithBreaks;
                document.execCommand('removeFormat', false);
                editorRef.current.dispatchEvent(new Event('input', { bubbles: true }));
            }
        }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
        e.preventDefault();
        const isPlainTextOnly = isShiftPressed.current;
        const htmlData = e.clipboardData.getData('text/html');
        if (isPlainTextOnly || !htmlData) {
            const plain = e.clipboardData.getData('text/plain');
            document.execCommand('insertText', false, plain);
            return;
        }
        const sanitizedHtml = sanitizePasteHtml(htmlData);
        document.execCommand('insertHTML', false, sanitizedHtml);
    };

    const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
        if (e.relatedTarget instanceof Element) {
            if (e.relatedTarget.closest('[data-slide-design-panel="true"]')) return;
        }
        onSave(item.id, normalizeHtml(editorRef.current?.innerHTML || ''));
    };

    const filteredStrokes = textStrokes.filter(s => s.visible !== false);

    return (
        <div
            className={cn(
                isFlowMode ? (isAutoHeight ? 'w-full relative' : 'relative') : 'w-full h-full relative',
                "flex flex-col overflow-visible"
            )}
            style={{
                justifyContent: vAlignCss,
                height: isFlowMode ? undefined : '100%',
                minHeight: '1em',
                pointerEvents: 'none',
            }}
        >
            <div className={cn("relative", isAutoWidth ? "w-max" : "w-full")} style={{ overflow: 'visible' }}>
                {hasTextStrokes && filteredStrokes.slice().reverse().map((stroke, idx) => {
                    const baseWidth = stroke.width || item.borderWidth || 2;
                    return (
                        <div
                            key={stroke.id || idx}
                            className={cn(
                                isAutoWidth ? '' : 'w-full',
                                "absolute inset-0 pointer-events-none stroke-layer-content"
                            )}
                            style={{
                                ...commonTextStyle,
                                textDecorationSkipInk: 'auto',
                                overflowWrap: 'break-word',
                                overflowX: 'visible',
                                overflowY: 'visible',
                                minWidth: '1px',
                                minHeight: '1px',
                                color: 'transparent',
                                WebkitTextFillColor: 'transparent',
                                WebkitTextStroke: `${baseWidth}px ${stroke.color || '#000000'}`,
                                paintOrder: 'fill stroke',
                                opacity: stroke.opacity ?? 1,
                                mixBlendMode: (stroke.blendMode || 'normal') as React.CSSProperties['mixBlendMode'],
                                zIndex: 0
                            }}
                            // audit-ignore: sanitized with DOMPurify
                            dangerouslySetInnerHTML={{ __html: sanitizeHtml(currentContent) }}
                        />
                    );
                })}

                <div
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    className={cn(
                        isAutoWidth ? '' : 'w-full',
                        "bg-transparent border-none outline-none p-0 m-0 relative",
                        "caret-accent pointer-events-auto z-10",
                        isRichFill ? 'rich-media-text-fill' : ''
                    )}
                    style={{
                        ...commonTextStyle,
                        textDecorationSkipInk: 'auto',
                        overflowWrap: 'break-word',
                        overflowX: 'visible',
                        overflowY: 'visible',
                        ...(needsFauxBold(textData.isBold, activeFontWeight) ? {
                            textShadow: `0 0 ${Math.max(0.3, fittedFontSize * 0.015)}px currentColor`,
                            WebkitTextFillColor: 'currentColor',
                            paintOrder: 'stroke fill' as React.CSSProperties['paintOrder'],
                        } : {}),
                        ...(textData.paragraphSpacing ? { paddingBottom: `${textData.paragraphSpacing}px` } : {}),
                        ...(isRichFill && dynamicCSS ? dynamicCSS : { color: finalColor }),
                        minWidth: '1px',
                        minHeight: '1px',
                    }}
                    onInput={handleInput}
                    onKeyDown={handleKeyDown}
                    onPaste={handlePaste}
                    onBlur={handleBlur}
                    onMouseDown={(e) => e.stopPropagation()}
                />

                {/* audit-ignore: Static CSS styling rule */}
                <style dangerouslySetInnerHTML={{ __html: buildInlineEditorStylesheet(isRichFill) }} />
            </div>
        </div>
    );
};

const InlineTextEditor: React.FC<InlineTextEditorProps> = (props) => {
    if (!props.item.text) return null;
    return <InlineTextEditorContent {...props} textData={props.item.text} />;
};

export default InlineTextEditor;
