import { formatTRY } from '../../core/money';
import type { Money } from '../../core/types';

export interface LineChartPoint {
  label: string;
  value: Money;
  highlight?: boolean;
}

export interface LineChartProps {
  data: ReadonlyArray<LineChartPoint>;
  ariaLabel: string;
  height?: number;
  emptyMessage?: string;
}

function formatAxisCompact(kurus: Money): string {
  const tl = kurus / 100;
  if (tl >= 1_000_000) {
    return `${(tl / 1_000_000).toFixed(1).replace('.0', '')}M`;
  }
  if (tl >= 1_000) {
    return `${(tl / 1_000).toFixed(1).replace('.0', '')}B`;
  }
  return String(Math.round(tl));
}

export function LineChart({
  data,
  ariaLabel,
  height = 220,
  emptyMessage = 'Grafik için yeterli veri yok.',
}: LineChartProps) {
  if (data.length === 0) {
    return <div className="ck-line-chart__empty">{emptyMessage}</div>;
  }

  const viewWidth = 560;
  const viewHeight = height;
  const padLeft = 52;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 30;
  const chartWidth = viewWidth - padLeft - padRight;
  const chartHeight = viewHeight - padTop - padBottom;
  const baseY = padTop + chartHeight;

  const rawMax = data.reduce((acc, item) => Math.max(acc, item.value), 0);
  const maxVal = rawMax > 0 ? rawMax : 100_000;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const coords = data.map((point, idx) => {
    const x =
      data.length === 1
        ? padLeft + chartWidth / 2
        : padLeft + (idx / (data.length - 1)) * chartWidth;
    const clampedVal = Math.max(0, point.value);
    const y = baseY - (clampedVal / maxVal) * chartHeight;
    return { x, y, point };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const firstCoord = coords[0];
  const lastCoord = coords[coords.length - 1];
  const areaPath =
    coords.length > 1 && firstCoord && lastCoord
      ? `${linePath} L ${lastCoord.x.toFixed(1)} ${baseY.toFixed(1)} L ${firstCoord.x.toFixed(1)} ${baseY.toFixed(1)} Z`
      : '';

  const maxLabels = 6;
  const step = Math.max(1, Math.ceil((data.length - 1) / Math.max(1, maxLabels - 1)));

  return (
    <div className="ck-chart">
      <svg
        className="ck-chart__svg"
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        role="img"
        aria-label={ariaLabel}
      >
        {ticks.map((ratio) => {
          const y = padTop + chartHeight * (1 - ratio);
          const tickVal = Math.round(maxVal * ratio);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                y1={y}
                x2={viewWidth - padRight}
                y2={y}
                stroke="var(--color-border)"
                strokeWidth={1}
                strokeDasharray={ratio === 0 ? undefined : '3 3'}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize={10}
                fill="var(--color-text-muted)"
                className="num privacy-blur"
              >
                {formatAxisCompact(tickVal)}
              </text>
            </g>
          );
        })}

        {areaPath && (
          <path d={areaPath} fill="var(--color-brand)" fillOpacity={0.14} />
        )}

        {coords.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--color-brand)"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {coords.map(({ x, y, point }, idx) => {
          const isLast = idx === coords.length - 1;
          const showLabel =
            data.length <= maxLabels || idx === 0 || isLast || idx % step === 0;
          const dotColor = point.highlight ? 'var(--color-success)' : 'var(--color-brand)';
          return (
            <g key={`${point.label}-${idx}`}>
              <circle
                cx={x}
                cy={y}
                r={point.highlight ? 5 : 4}
                fill={dotColor}
                stroke="var(--color-surface)"
                strokeWidth={2}
              >
                <title>{`${point.label}: ${formatTRY(point.value)}`}</title>
              </circle>
              {showLabel && (
                <text
                  x={x}
                  y={viewHeight - 8}
                  textAnchor="middle"
                  fontSize={10}
                  fill="var(--color-text-muted)"
                >
                  {point.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
