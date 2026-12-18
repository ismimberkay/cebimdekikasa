import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';

export type ProgressStatus = 'ok' | 'warning' | 'exceeded';

export interface ProgressBarProps {
  value: number;
  max: number;
  label: string;
  status?: ProgressStatus;
}

const STATUS_LABELS: Record<ProgressStatus, string> = {
  ok: 'Normal',
  warning: 'Dikkat',
  exceeded: 'Aşıldı',
};

export function ProgressBar({ value, max, label, status }: ProgressBarProps) {
  const safeValue = Math.max(0, value);
  const safeMax = Math.max(0, max);
  const rawPercent = safeMax > 0 ? Math.round((safeValue / safeMax) * 100) : 0;
  const clampedWidth = Math.min(100, Math.max(0, rawPercent));

  const resolvedStatus: ProgressStatus =
    status ?? (rawPercent >= 100 ? 'exceeded' : rawPercent >= 80 ? 'warning' : 'ok');

  const statusText = STATUS_LABELS[resolvedStatus];

  const StatusIcon =
    resolvedStatus === 'exceeded'
      ? AlertCircle
      : resolvedStatus === 'warning'
        ? AlertTriangle
        : CheckCircle2;

  return (
    <div className="ck-progress">
      <div className="ck-progress__header">
        <span className="ck-progress__label">{label}</span>
        <span className={`ck-progress__meta ck-progress__meta--${resolvedStatus} num`}>
          <StatusIcon size={14} aria-hidden="true" />
          <span>
            %{rawPercent} · {statusText}
          </span>
        </span>
      </div>
      <div
        className="ck-progress__track"
        role="progressbar"
        aria-label={label}
        aria-valuenow={safeValue}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuetext={`%${rawPercent} (${statusText})`}
      >
        <div
          className={`ck-progress__fill ck-progress__fill--${resolvedStatus}`}
          style={{ width: `${clampedWidth}%` }}
        />
      </div>
    </div>
  );
}
