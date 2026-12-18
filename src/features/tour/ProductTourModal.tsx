import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Eye,
  LayoutDashboard,
  Lightbulb,
  PiggyBank,
  PlusCircle,
  ShieldCheck,
  Target,
  X,
} from 'lucide-react';
import type { RouteId } from '../../app/router';
import { Badge, Button } from '../../ui';
import {
  TOUR_PHASE_1_LAST_INDEX,
  TOUR_PHASE_2_START_INDEX,
  TOUR_STEPS,
} from './tourSteps';
import type { TourIconKey } from './tourSteps';

export interface ProductTourModalProps {
  open: boolean;
  initialStep?: number;
  onClose: () => void;
  onComplete: () => void;
  onNavigate: (route: RouteId) => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

type PopoverPlacement = 'right' | 'left' | 'bottom' | 'top' | 'center';

interface PopoverPosition {
  top: number;
  left: number;
  placement: PopoverPlacement;
  arrowOffset: number;
  maxHeight?: number;
}

const SPOTLIGHT_PAD = 8;
const VIEWPORT_MARGIN = 12;
const POPOVER_GAP = 14;
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function renderStepIcon(icon: TourIconKey) {
  switch (icon) {
    case 'dashboard':
      return <LayoutDashboard size={20} />;
    case 'quickAdd':
      return <PlusCircle size={20} />;
    case 'transactions':
      return <ArrowLeftRight size={20} />;
    case 'privacy':
      return <Eye size={20} />;
    case 'accounts':
      return <CreditCard size={20} />;
    case 'budgets':
      return <Target size={20} />;
    case 'savings':
      return <PiggyBank size={20} />;
    case 'backup':
      return <ShieldCheck size={20} />;
  }
}

function clampStepIndex(index: number): number {
  if (!Number.isInteger(index) || index < 0) {
    return 0;
  }
  if (index >= TOUR_STEPS.length) {
    return TOUR_STEPS.length - 1;
  }
  return index;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function findVisibleTarget(selector: string): HTMLElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const nodes = document.querySelectorAll<HTMLElement>(selector);
  for (const el of nodes) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

function computeSpotlightRect(el: HTMLElement): SpotlightRect | null {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rawTop = rect.top - SPOTLIGHT_PAD;
  const rawLeft = rect.left - SPOTLIGHT_PAD;
  const rawRight = rect.right + SPOTLIGHT_PAD;
  const rawBottom = rect.bottom + SPOTLIGHT_PAD;
  const top = Math.max(4, Math.min(rawTop, vh - 8));
  const left = Math.max(4, Math.min(rawLeft, vw - 8));
  const right = Math.min(vw - 4, Math.max(rawRight, left + 16));
  const bottom = Math.min(vh - 4, Math.max(rawBottom, top + 16));
  return {
    top,
    left,
    width: Math.max(16, right - left),
    height: Math.max(16, bottom - top),
  };
}

function computePopoverPosition(
  spotlight: SpotlightRect | null,
  cardWidth: number,
  cardHeight: number,
): PopoverPosition {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const safeW = Math.min(cardWidth, Math.max(240, vw - VIEWPORT_MARGIN * 2));
  const safeH = Math.min(cardHeight, Math.max(200, vh - VIEWPORT_MARGIN * 2));

  if (!spotlight) {
    return {
      top: clamp(Math.round((vh - safeH) / 2), VIEWPORT_MARGIN, vh - safeH - VIEWPORT_MARGIN),
      left: clamp(Math.round((vw - safeW) / 2), VIEWPORT_MARGIN, vw - safeW - VIEWPORT_MARGIN),
      placement: 'center',
      arrowOffset: 0,
    };
  }

  const sTop = spotlight.top;
  const sLeft = spotlight.left;
  const sRight = spotlight.left + spotlight.width;
  const sBottom = spotlight.top + spotlight.height;
  const sCenterX = spotlight.left + spotlight.width / 2;
  const sCenterY = spotlight.top + spotlight.height / 2;

  const spaceRight = vw - sRight - POPOVER_GAP - VIEWPORT_MARGIN;
  const spaceLeft = sLeft - POPOVER_GAP - VIEWPORT_MARGIN;
  const spaceBottom = vh - sBottom - POPOVER_GAP - VIEWPORT_MARGIN;
  const spaceTop = sTop - POPOVER_GAP - VIEWPORT_MARGIN;

  if (sRight < vw * 0.42 && spaceRight >= safeW) {
    const top = clamp(
      Math.round(sCenterY - safeH / 2),
      VIEWPORT_MARGIN,
      vh - safeH - VIEWPORT_MARGIN,
    );
    const left = clamp(
      Math.round(sRight + POPOVER_GAP),
      VIEWPORT_MARGIN,
      vw - safeW - VIEWPORT_MARGIN,
    );
    const arrowOffset = clamp(Math.round(sCenterY - top), 24, safeH - 24);
    return { top, left, placement: 'right', arrowOffset };
  }

  if (spaceBottom >= safeH) {
    const top = clamp(
      Math.round(sBottom + POPOVER_GAP),
      VIEWPORT_MARGIN,
      vh - safeH - VIEWPORT_MARGIN,
    );
    const left = clamp(
      Math.round(sCenterX - safeW / 2),
      VIEWPORT_MARGIN,
      vw - safeW - VIEWPORT_MARGIN,
    );
    const arrowOffset = clamp(Math.round(sCenterX - left), 24, safeW - 24);
    return { top, left, placement: 'bottom', arrowOffset };
  }

  if (spaceTop >= safeH) {
    const top = clamp(
      Math.round(sTop - POPOVER_GAP - safeH),
      VIEWPORT_MARGIN,
      vh - safeH - VIEWPORT_MARGIN,
    );
    const left = clamp(
      Math.round(sCenterX - safeW / 2),
      VIEWPORT_MARGIN,
      vw - safeW - VIEWPORT_MARGIN,
    );
    const arrowOffset = clamp(Math.round(sCenterX - left), 24, safeW - 24);
    return { top, left, placement: 'top', arrowOffset };
  }

  if (spaceRight >= safeW) {
    const top = clamp(
      Math.round(sCenterY - safeH / 2),
      VIEWPORT_MARGIN,
      vh - safeH - VIEWPORT_MARGIN,
    );
    const left = clamp(
      Math.round(sRight + POPOVER_GAP),
      VIEWPORT_MARGIN,
      vw - safeW - VIEWPORT_MARGIN,
    );
    const arrowOffset = clamp(Math.round(sCenterY - top), 24, safeH - 24);
    return { top, left, placement: 'right', arrowOffset };
  }

  if (spaceLeft >= safeW) {
    const top = clamp(
      Math.round(sCenterY - safeH / 2),
      VIEWPORT_MARGIN,
      vh - safeH - VIEWPORT_MARGIN,
    );
    const left = clamp(
      Math.round(sLeft - POPOVER_GAP - safeW),
      VIEWPORT_MARGIN,
      vw - safeW - VIEWPORT_MARGIN,
    );
    const arrowOffset = clamp(Math.round(sCenterY - top), 24, safeH - 24);
    return { top, left, placement: 'left', arrowOffset };
  }

  const preferBottom = spaceBottom >= spaceTop;
  const bestVerticalSpace = Math.floor(preferBottom ? spaceBottom : spaceTop);
  if (bestVerticalSpace >= 220) {
    const clampedH = Math.min(safeH, bestVerticalSpace);
    const left = clamp(
      Math.round(sCenterX - safeW / 2),
      VIEWPORT_MARGIN,
      vw - safeW - VIEWPORT_MARGIN,
    );
    const arrowOffset = clamp(Math.round(sCenterX - left), 24, safeW - 24);
    if (preferBottom) {
      return {
        top: Math.round(sBottom + POPOVER_GAP),
        left,
        placement: 'bottom',
        arrowOffset,
        maxHeight: clampedH,
      };
    }
    return {
      top: Math.max(VIEWPORT_MARGIN, Math.round(sTop - POPOVER_GAP - clampedH)),
      left,
      placement: 'top',
      arrowOffset,
      maxHeight: clampedH,
    };
  }

  const fallbackTop = preferBottom
    ? clamp(Math.round(sBottom + POPOVER_GAP), VIEWPORT_MARGIN, vh - safeH - VIEWPORT_MARGIN)
    : clamp(
        Math.round(sTop - POPOVER_GAP - safeH),
        VIEWPORT_MARGIN,
        vh - safeH - VIEWPORT_MARGIN,
      );
  const fallbackLeft = clamp(
    Math.round((vw - safeW) / 2),
    VIEWPORT_MARGIN,
    vw - safeW - VIEWPORT_MARGIN,
  );
  return {
    top: fallbackTop,
    left: fallbackLeft,
    placement: 'center',
    arrowOffset: 0,
  };
}

export function ProductTourModal({
  open,
  initialStep = 0,
  onClose,
  onComplete,
  onNavigate,
}: ProductTourModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const onNavigateRef = useRef(onNavigate);

  const [stepIndex, setStepIndex] = useState(() => clampStepIndex(initialStep));
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const [popoverPos, setPopoverPos] = useState<PopoverPosition>(() =>
    computePopoverPosition(null, 420, 420),
  );

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onNavigateRef.current = onNavigate;
  }, [onNavigate]);

  useLayoutEffect(() => {
    if (open) {
      setStepIndex(clampStepIndex(initialStep));
    }
  }, [open, initialStep]);

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];

  const updatePopoverGeometry = useCallback((nextSpotlight: SpotlightRect | null) => {
    const dialogEl = dialogRef.current;
    const measuredRect = dialogEl?.getBoundingClientRect();
    const cardW = measuredRect && measuredRect.width > 0 ? measuredRect.width : 420;
    const cardH = measuredRect && measuredRect.height > 0 ? measuredRect.height : 420;
    setPopoverPos(computePopoverPosition(nextSpotlight, cardW, cardH));
  }, []);

  useEffect(() => {
    if (!open || !step) {
      setSpotlightRect(null);
      return;
    }

    onNavigateRef.current(step.targetRoute);

    let rafId1 = 0;
    let rafId2 = 0;
    let settleTimer: number | undefined;
    let cancelled = false;

    const measureTarget = (shouldScroll: boolean) => {
      if (cancelled) {
        return;
      }
      const target = findVisibleTarget(step.targetSelector);
      if (!target) {
        setSpotlightRect(null);
        updatePopoverGeometry(null);
        return;
      }
      if (shouldScroll && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
      const nextRect = computeSpotlightRect(target);
      setSpotlightRect(nextRect);
      updatePopoverGeometry(nextRect);
    };

    rafId1 = window.requestAnimationFrame(() => {
      rafId2 = window.requestAnimationFrame(() => {
        measureTarget(true);
        settleTimer = window.setTimeout(() => {
          measureTarget(false);
        }, 220);
      });
    });

    const handleReposition = () => {
      measureTarget(false);
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId1);
      window.cancelAnimationFrame(rafId2);
      if (settleTimer !== undefined) {
        window.clearTimeout(settleTimer);
      }
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, step, updatePopoverGeometry]);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    updatePopoverGeometry(spotlightRect);
  }, [open, stepIndex, spotlightRect, updatePopoverGeometry]);

  useEffect(() => {
    if (!open) {
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialogEl = dialogRef.current;
    if (dialogEl) {
      const firstFocusable = dialogEl.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      if (firstFocusable) {
        firstFocusable.focus();
      } else {
        dialogEl.focus();
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) {
          return;
        }
        if (!dialogRef.current.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
          return;
        }
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [open]);

  if (!open || !step) {
    return null;
  }

  const isPhase1End = stepIndex === TOUR_PHASE_1_LAST_INDEX;
  const isFinalStep = stepIndex === TOUR_STEPS.length - 1;

  const handleGoToGuide = () => {
    onComplete();
    onNavigate('guide');
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  const arrowStyle: CSSProperties | undefined =
    spotlightRect && popoverPos.placement !== 'center'
      ? popoverPos.placement === 'top' || popoverPos.placement === 'bottom'
        ? { left: `${popoverPos.arrowOffset}px` }
        : { top: `${popoverPos.arrowOffset}px` }
      : undefined;

  return createPortal(
    <>
      <div
        className={`ck-tour-backdrop${spotlightRect ? '' : ' ck-tour-backdrop--fallback'}`}
        onClick={handleBackdropClick}
      />

      {spotlightRect && (
        <div className="ck-tour-spotlight-layer" aria-hidden="true">
          <div
            className="ck-tour-spotlight"
            data-tour-spotlight="true"
            style={{
              top: `${spotlightRect.top}px`,
              left: `${spotlightRect.left}px`,
              width: `${spotlightRect.width}px`,
              height: `${spotlightRect.height}px`,
            }}
          />
        </div>
      )}

      <div
        ref={dialogRef}
        className={`ck-tour-popover${
          spotlightRect ? ' ck-tour-popover--anchored' : ' ck-tour-popover--fallback'
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-placement={popoverPos.placement}
        tabIndex={-1}
        style={{
          top: `${popoverPos.top}px`,
          left: `${popoverPos.left}px`,
          ...(popoverPos.maxHeight !== undefined
            ? { maxHeight: `${popoverPos.maxHeight}px` }
            : {}),
        }}
      >
        {arrowStyle && (
          <span
            className={`ck-tour-arrow ck-tour-arrow--${popoverPos.placement}`}
            style={arrowStyle}
            aria-hidden="true"
          />
        )}

        <div className="ck-tour-popover__header">
          <h2 id={titleId} className="ck-tour-popover__title">
            Cebimdeki Kasa Turu
          </h2>
          <button
            type="button"
            className="ck-modal__close"
            aria-label="Kapat"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="ck-tour-popover__body">
          <div className="ck-tour-body">
            <div className="ck-tour-progress">
              <div className="ck-tour-progress__meta">
                <Badge tone={step.phase === 1 ? 'brand' : 'success'}>{step.phaseLabel}</Badge>
                <span className="ck-tour-progress__count num">
                  Adım {stepIndex + 1} / {TOUR_STEPS.length}
                </span>
              </div>

              <div className="ck-tour-dots" role="group" aria-label="Tur adımları">
                {TOUR_STEPS.map((item, idx) => {
                  const isCurrent = idx === stepIndex;
                  const isCompleted = idx < stepIndex;
                  return (
                    <span key={item.id} className="ck-tour-dot-wrap">
                      {idx === TOUR_PHASE_2_START_INDEX && (
                        <span className="ck-tour-dot-divider" aria-hidden="true" />
                      )}
                      <button
                        type="button"
                        aria-current={isCurrent ? 'step' : undefined}
                        aria-label={`Adım ${idx + 1}: ${item.title}`}
                        className={`ck-tour-dot${
                          isCurrent
                            ? ' ck-tour-dot--active'
                            : isCompleted
                              ? ' ck-tour-dot--done'
                              : ''
                        }`}
                        onClick={() => setStepIndex(idx)}
                      />
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="ck-tour-hero">
              <span
                className={`ck-tour-hero__icon${
                  step.phase === 2 ? ' ck-tour-hero__icon--phase2' : ''
                }`}
                aria-hidden="true"
              >
                {renderStepIcon(step.icon)}
              </span>
              <div className="ck-tour-hero__text">
                <h3 className="ck-tour-hero__title">{step.title}</h3>
                <p className="ck-tour-hero__summary">{step.summary}</p>
              </div>
            </div>

            <ul className="ck-tour-highlights">
              {step.highlights.map((line) => (
                <li key={line} className="ck-tour-highlights__item">
                  <CheckCircle2
                    size={15}
                    aria-hidden="true"
                    className="ck-tour-highlights__icon"
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            <div className="ck-tour-tip">
              <div className="ck-tour-tip__content">
                <Lightbulb size={15} aria-hidden="true" className="ck-tour-tip__icon" />
                <p className="ck-tour-tip__text">{step.tip}</p>
              </div>
            </div>

            {isPhase1End && (
              <div className="ck-tour-choice">
                <strong>Bölüm 1 (Temel Kullanım) tamamlandı!</strong>
                <p className="ck-muted">
                  İsterseniz burada bitirip hemen kullanmaya başlayabilir, isterseniz 4 adımlık
                  detaylı özellik turuna (kredi kartı ekstresi, bütçeler, birikimler ve şifreli
                  yedekleme) geçebilirsiniz.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="ck-tour-popover__footer">
          <div className="ck-tour-footer">
            <div className="ck-tour-footer__left">
              {!isFinalStep && (
                <Button variant="ghost" size="sm" onClick={onComplete}>
                  Atla
                </Button>
              )}
            </div>

            <div className="ck-tour-footer__right">
              {stepIndex > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  <span>Geri</span>
                </Button>
              )}

              {isPhase1End ? (
                <>
                  <Button variant="secondary" size="sm" onClick={onComplete}>
                    Temel Bilgiler Yeterli, Bitir
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setStepIndex(TOUR_PHASE_2_START_INDEX)}
                  >
                    <span>Detaylı Özelliklere Geç</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Button>
                </>
              ) : isFinalStep ? (
                <>
                  <Button variant="secondary" size="sm" onClick={onComplete}>
                    Bitir
                  </Button>
                  <Button variant="primary" size="sm" onClick={handleGoToGuide}>
                    <BookOpen size={14} aria-hidden="true" />
                    <span>Rehber &amp; SSS Sayfasına Git</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Button>
                </>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    setStepIndex((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1))
                  }
                >
                  <span>İleri</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
