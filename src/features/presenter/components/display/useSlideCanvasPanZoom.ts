import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAtom } from 'jotai';
import { canvasZoomAtom, canvasOffsetAtom } from '@/core/store/uiAtoms';

export const useSlideCanvasPanZoom = (isProjector: boolean, appMode: string) => {
  const [zoom, setZoom] = useAtom(canvasZoomAtom);
  const [offset, setOffset] = useAtom(canvasOffsetAtom);

  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isSpacePanning, setIsSpacePanning] = useState(false);
  const spacePanRef = useRef<{
    startX: number;
    startY: number;
    initialOffsetX: number;
    initialOffsetY: number;
  } | null>(null);
  const isHoveredRef = useRef(false);

  // Reset zoom/offset when switching to Bible or Hymns mode
  useEffect(() => {
    if ((appMode === 'scripture' || appMode === 'hymns') && !isProjector) {
      setZoom(1.0);
      setOffset({ x: 0, y: 0 });
    }
  }, [appMode, isProjector, setZoom, setOffset]);

  // Global shortcuts for Spacebar Pan and Zoom Presets (Cmd+0 / Cmd+1)
  useEffect(() => {
    if (isProjector) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      const isTyping = active && (
        active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.getAttribute('contenteditable') === 'true'
      );
      if (isTyping) return;

      if (e.code === 'Space' && !e.repeat && !isSpacePressed) {
        if (!isHoveredRef.current) return;
        e.preventDefault();
        setIsSpacePressed(true);
      }

      if ((e.metaKey || e.ctrlKey) && e.key === '0') {
        e.preventDefault();
        setZoom(1.0);
        setOffset({ x: 0, y: 0 });
      } else if ((e.metaKey || e.ctrlKey) && e.key === '1') {
        e.preventDefault();
        setZoom(1.0);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
        setIsSpacePanning(false);
        spacePanRef.current = null;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isProjector, isSpacePressed, setZoom, setOffset]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (isSpacePressed) {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      setIsSpacePanning(true);
      spacePanRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        initialOffsetX: offset.x,
        initialOffsetY: offset.y,
      };
    }
  }, [isSpacePressed, offset.x, offset.y]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (isSpacePanning && spacePanRef.current) {
      const dx = e.clientX - spacePanRef.current.startX;
      const dy = e.clientY - spacePanRef.current.startY;
      setOffset({
        x: spacePanRef.current.initialOffsetX + dx,
        y: spacePanRef.current.initialOffsetY + dy,
      });
    }
  }, [isSpacePanning, setOffset]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (isSpacePanning) {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      setIsSpacePanning(false);
      spacePanRef.current = null;
    }
  }, [isSpacePanning]);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    if (isProjector || appMode === 'scripture' || appMode === 'hymns') return;

    const isPinchOrZoom = e.ctrlKey || e.metaKey;
    if (!isPinchOrZoom) {
      setOffset((prev) => ({ x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
      return;
    }

    const delta = e.deltaY;
    const zoomIntensity = e.ctrlKey ? 0.01 : 0.05;
    const factor = Math.exp(-delta * zoomIntensity);
    const newZoom = Math.min(Math.max(zoom * factor, 0.1), 4);
    if (newZoom === zoom) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - rect.left - rect.width / 2;
    const dy = e.clientY - rect.top - rect.height / 2;
    const sRatio = newZoom / zoom;

    setZoom(newZoom);
    setOffset({
      x: offset.x * sRatio - dx * (sRatio - 1),
      y: offset.y * sRatio - dy * (sRatio - 1),
    });
  }, [isProjector, appMode, zoom, offset, setZoom, setOffset]);

  const handleMouseEnter = useCallback(() => {
    isHoveredRef.current = true;
  }, []);

  const handleMouseLeave = useCallback(() => {
    isHoveredRef.current = false;
    setIsSpacePressed(false);
    setIsSpacePanning(false);
    spacePanRef.current = null;
  }, []);

  return {
    zoom,
    offset,
    isSpacePressed,
    isSpacePanning,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handleWheel,
    handleMouseEnter,
    handleMouseLeave,
  };
};
