import { formatTRY } from '../../core/money';
import type { Money } from '../../core/types';

export interface BarChartDatum {
  label: string;
  income: Money;
  expense: Money;
}

export interface BarChartProps {
  data: ReadonlyArray<BarChartDatum>;
  ariaLabel: string;
  height?: number;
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

export function BarChart({ data, ariaLabel, height = 220 }: BarChartProps) {
  const viewWidth = 560;
  const viewHeight = height;
  const padLeft = 48;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 30;
  const chartWidth = viewWidth - padLeft - padRight;
  const chartHeight = viewHeight - padTop - padBottom;

  const rawMax = data.reduce(
    (acc, item) => Math.max(acc, item.income, item.expense),
    0,
  );
  const maxVal = rawMax > 0 ? rawMax : 100_000;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const groupCount = Math.max(data.length, 1);
  const groupWidth = chartWidth / groupCount;
  const barWidth = Math.min(20, Math.max(6, groupWidth * 0.28));
  const barGap = Math.max(3, barWidth * 0.25);

  return (
    <div className="ck-chart">
      <div className="ck-chart__legend">
        <span className="ck-chart__legend-item">
          <span className="ck-chart__dot ck-chart__dot--income" aria-hidden="true" />
          <span>Gelir</span>
        </span>
        <span className="ck-chart__legend-item">
          <span className="ck-chart__dot ck-chart__dot--expense" aria-hidden="true" />
          <span>Gider</span>
        </span>
      </div>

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

        {data.map((item, idx) => {
          const centerX = padLeft + groupWidth * idx + groupWidth / 2;
          const incomeHeight = maxVal > 0 ? (item.income / maxVal) * chartHeight : 0;
          const expenseHeight = maxVal > 0 ? (item.expense / maxVal) * chartHeight : 0;
          const incomeX = centerX - barWidth - barGap / 2;
          const expenseX = centerX + barGap / 2;
          const baseY = padTop + chartHeight;

          return (
            <g key={item.label}>
              <rect
                x={incomeX}
                y={baseY - incomeHeight}
                width={barWidth}
                height={Math.max(incomeHeight, item.income > 0 ? 2 : 0)}
                rx={3}
                fill="var(--color-success)"
              >
                <title>{`${item.label} Gelir: ${formatTRY(item.income)}`}</title>
              </rect>
              <rect
                x={expenseX}
                y={baseY - expenseHeight}
                width={barWidth}
                height={Math.max(expenseHeight, item.expense > 0 ? 2 : 0)}
                rx={3}
                fill="var(--color-danger)"
              >
                <title>{`${item.label} Gider: ${formatTRY(item.expense)}`}</title>
              </rect>
              <text
                x={centerX}
                y={viewHeight - 8}
                textAnchor="middle"
                fontSize={10}
                fill="var(--color-text-muted)"
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
