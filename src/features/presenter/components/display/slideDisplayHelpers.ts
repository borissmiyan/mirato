export interface ViewportPadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export const computeSlideViewportPadding = ({
  isProjector,
  appMode,
  sidebarOpen,
  historyOpen,
  designPanelOpen,
  timelineMode,
}: {
  isProjector: boolean;
  appMode: string;
  sidebarOpen: boolean;
  historyOpen: boolean;
  designPanelOpen: boolean;
  timelineMode: string;
}): ViewportPadding => {
  if (isProjector) return { top: 0, bottom: 0, left: 0, right: 0 };

  const baseGap = appMode === 'hymns' ? 8 : 16;
  let pr = baseGap;
  let pt = 80;
  const timelineHeight = timelineMode === 'hidden' ? 0 : (timelineMode === 'compact' ? 160 : 300);
  const timelineGap = 16;
  let pb = (appMode === 'presentation' || appMode === 'hymns')
    ? (timelineHeight > 0 ? timelineHeight + timelineGap : baseGap)
    : 48;
  let pl = baseGap;

  if (appMode === 'presentation' || appMode === 'hymns') {
    pt = 80;
    if (designPanelOpen) pr = 320 + baseGap;
    else if (historyOpen) pr = 300 + baseGap;
    else pr = baseGap;
  } else if (sidebarOpen || historyOpen) {
    pt = 80;
    pb = 192;
    pl = 48;
    pr = 48;
  } else {
    pt = 48;
    pb = 48;
    pl = 48;
    pr = 48;
  }

  return { top: pt, bottom: pb, left: pl, right: pr };
};
