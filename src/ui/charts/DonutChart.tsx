import { formatTRY } from '../../core/money';
import type { Money } from '../../core/types';

export interface DonutSlice {
  id: string;
  label: string;
  value: Money;
  color: string;
}

export interface DonutChartProps {
  slices: ReadonlyArray<DonutSlice>;
  ariaLabel: string;
  centerLabel?: string;
  centerValue?: string;
}

export function DonutChart({
  slices,
  ariaLabel,
  centerLabel = 'Toplam',
  centerValue,
}: DonutChartProps) {
  const positiveSlices = slices.filter((s) => s.value > 0);
  const total = positiveSlices.reduce((sum, s) => sum + s.value, 0);

  const size = 168;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className="ck-donut">
      <div className="ck-donut__ring">
        <svg
          className="ck-donut__svg"
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={ariaLabel}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--color-surface-2)"
            strokeWidth={strokeWidth}
          />
          {total > 0 &&
            positiveSlices.map((slice) => {
              const fraction = slice.value / total;
              const dashLength = fraction * circumference;
              const dashOffset = -cumulativeOffset;
              cumulativeOffset += dashLength;
              const pct = Math.round(fraction * 100);

              return (
                <circle
                  key={slice.id}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                >
                  <title>{`${slice.label}: ${formatTRY(slice.value)} (%${pct})`}</title>
                </circle>
              );
            })}
        </svg>
        <div className="ck-donut__center">
          <span className="ck-donut__center-label">{centerLabel}</span>
          <span className="ck-donut__center-value num privacy-blur">
            {centerValue ?? formatTRY(total)}
          </span>
        </div>
      </div>

      <ul className="ck-donut__legend">
        {positiveSlices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <li key={slice.id} className="ck-donut__legend-item">
              <span
                className="ck-donut__swatch"
                style={{ backgroundColor: slice.color }}
                aria-hidden="true"
              />
              <span className="ck-donut__legend-name">{slice.label}</span>
              <span className="ck-donut__legend-pct num">%{pct}</span>
              <span className="ck-donut__legend-val num privacy-blur">
                {formatTRY(slice.value)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
