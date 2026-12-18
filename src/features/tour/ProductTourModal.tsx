import { useLayoutEffect, useState } from 'react';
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
} from 'lucide-react';
import type { RouteId } from '../../app/router';
import { Badge, Button, Modal } from '../../ui';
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

function renderStepIcon(icon: TourIconKey) {
  switch (icon) {
    case 'dashboard':
      return <LayoutDashboard size={22} />;
    case 'quickAdd':
      return <PlusCircle size={22} />;
    case 'transactions':
      return <ArrowLeftRight size={22} />;
    case 'privacy':
      return <Eye size={22} />;
    case 'accounts':
      return <CreditCard size={22} />;
    case 'budgets':
      return <Target size={22} />;
    case 'savings':
      return <PiggyBank size={22} />;
    case 'backup':
      return <ShieldCheck size={22} />;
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

export function ProductTourModal({
  open,
  initialStep = 0,
  onClose,
  onComplete,
  onNavigate,
}: ProductTourModalProps) {
  const [stepIndex, setStepIndex] = useState(() => clampStepIndex(initialStep));

  useLayoutEffect(() => {
    if (open) {
      setStepIndex(clampStepIndex(initialStep));
    }
  }, [open, initialStep]);

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  if (!step) {
    return null;
  }

  const isPhase1End = stepIndex === TOUR_PHASE_1_LAST_INDEX;
  const isFinalStep = stepIndex === TOUR_STEPS.length - 1;

  const handleGoToGuide = () => {
    onComplete();
    onNavigate('guide');
  };

  const footer = (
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
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cebimdeki Kasa Turu"
      size="md"
      footer={footer}
    >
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
                size={16}
                aria-hidden="true"
                className="ck-tour-highlights__icon"
              />
              <span>{line}</span>
            </li>
          ))}
        </ul>

        <div className="ck-tour-tip">
          <div className="ck-tour-tip__content">
            <Lightbulb size={16} aria-hidden="true" className="ck-tour-tip__icon" />
            <p className="ck-tour-tip__text">{step.tip}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate(step.route)}
          >
            {step.routeLabel} sayfasını arka planda göster
          </Button>
        </div>

        {isPhase1End && (
          <div className="ck-tour-choice">
            <strong>Bölüm 1 (Temel Kullanım) tamamlandı!</strong>
            <p className="ck-muted">
              İsterseniz burada bitirip hemen kullanmaya başlayabilir, isterseniz 4 adımlık detaylı
              özellik turuna (kredi kartı ekstresi, bütçeler, birikimler ve şifreli yedekleme)
              geçebilirsiniz.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
