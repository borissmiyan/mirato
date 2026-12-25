export interface TargetRect {
    top: number;
    left: number;
    width: number;
    height: number;
}

const PAD = 8;

export function computeTargetRect(el: Element, vw: number, vh: number): TargetRect | null {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
        return null;
    }
    const padX = Math.max(0, Math.min(PAD, r.left - 4, vw - r.right - 4));
    const padY = Math.max(0, Math.min(PAD, r.top - 4, vh - r.bottom - 4));
    return {
        top: r.top - padY,
        left: r.left - padX,
        width: Math.max(24, r.width + padX * 2),
        height: Math.max(24, r.height + padY * 2),
    };
}

export function computeTooltipPosition(
    rect: TargetRect | null,
    cardSize: { w: number; h: number },
    vw: number,
    vh: number
): { top: number; left: number } {
    const margin = 16;
    const cardW = Math.min(cardSize.w, vw - margin * 2);
    const cardH = Math.min(cardSize.h, vh - margin * 2);

    let cardTop = Math.round((vh - cardH) / 2);
    let cardLeft = Math.round((vw - cardW) / 2);

    if (rect) {
        const spaceRight = vw - (rect.left + rect.width);
        const spaceBottom = vh - (rect.top + rect.height);
        const spaceLeft = rect.left;

        if (spaceRight >= cardW + 24) {
            cardLeft = rect.left + rect.width + 18;
            cardTop = rect.top;
        } else if (spaceLeft >= cardW + 24) {
            cardLeft = rect.left - cardW - 18;
            cardTop = rect.top;
        } else if (spaceBottom >= cardH + 24) {
            cardTop = rect.top + rect.height + 18;
            cardLeft = rect.left;
        } else {
            cardTop = rect.top - cardH - 18;
            cardLeft = rect.left;
        }
    }

    return {
        top: Math.max(margin, Math.min(cardTop, vh - cardH - margin)),
        left: Math.max(margin, Math.min(cardLeft, vw - cardW - margin)),
    };
}
