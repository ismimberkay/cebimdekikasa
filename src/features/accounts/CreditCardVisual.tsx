import { useState } from 'react';
import { RotateCw } from 'lucide-react';
import { formatTRY } from '../../core/money';
import type { Account, CreditCardTheme, Money } from '../../core/types';

export interface CreditCardVisualProps {
  account: Account;
  availableLimit: Money;
  usedDebt: Money;
}

const VALID_THEMES: ReadonlySet<CreditCardTheme> = new Set([
  'navy',
  'slate',
  'emerald',
  'crimson',
  'violet',
]);

function resolveTheme(theme: CreditCardTheme | undefined): CreditCardTheme {
  if (theme && VALID_THEMES.has(theme)) {
    return theme;
  }
  return 'navy';
}

function formatBrandBadge(brand: string | undefined): string {
  const trimmed = brand?.trim();
  if (!trimmed) {
    return 'KART';
  }
  const lower = trimmed.toLocaleLowerCase('tr-TR');
  if (lower.includes('visa')) {
    return 'VISA';
  }
  if (lower.includes('master')) {
    return 'Mastercard';
  }
  if (lower.includes('troy')) {
    return 'TROY';
  }
  return trimmed.slice(0, 14);
}

export function CreditCardVisual({
  account,
  availableLimit,
  usedDebt,
}: CreditCardVisualProps) {
  const [flipped, setFlipped] = useState(false);

  const credit = account.credit;
  const theme = resolveTheme(credit?.theme);
  const limit = credit?.limit ?? 0;
  const usedRatio = limit > 0 ? Math.min(100, Math.max(0, Math.round((usedDebt / limit) * 100))) : 0;
  const last4 = credit?.last4 ?? '••••';
  const expiry = credit?.expiry?.trim() || '--/--';
  const brandLabel = formatBrandBadge(credit?.brand);
  const cutoffDay = credit?.cutoffDay ?? 1;
  const dueOffsetDays = credit?.dueOffsetDays ?? 10;

  return (
    <div className="ck-cc-wrap">
      <button
        type="button"
        className={`ck-cc-scene${flipped ? ' ck-cc-scene--flipped' : ''}`}
        aria-pressed={flipped}
        aria-label={`${account.name} kredi kartı görseli. ${
          flipped ? 'Arka yüz gösteriliyor, ön yüz için tıklayın.' : 'Ön yüz gösteriliyor, arka yüz için tıklayın.'
        }`}
        onClick={() => setFlipped((prev) => !prev)}
      >
        <span className={`ck-cc-card ck-cc-card--${theme}`}>
          <span className="ck-cc-face ck-cc-face--front" aria-hidden={flipped}>
            <span className="ck-cc-front__top">
              <span className="ck-cc-chip" aria-hidden="true">
                <span className="ck-cc-chip__line" />
                <span className="ck-cc-chip__line" />
              </span>
              <span className="ck-cc-brand">{brandLabel}</span>
            </span>

            <span className="ck-cc-number num">{`•••• •••• •••• ${last4}`}</span>

            <span className="ck-cc-front__bottom">
              <span className="ck-cc-meta">
                <span className="ck-cc-meta__name">{account.name}</span>
                <span className="ck-cc-meta__label">Kalan Limit</span>
              </span>
              <span className="ck-cc-limit num privacy-blur">{formatTRY(availableLimit)}</span>
            </span>

            <span className="ck-cc-usage">
              <span className="ck-cc-usage__track">
                <span className="ck-cc-usage__fill" style={{ width: `${usedRatio}%` }} />
              </span>
              <span className="ck-cc-usage__pct num">%{usedRatio} kullanım</span>
            </span>
          </span>

          <span className="ck-cc-face ck-cc-face--back" aria-hidden={!flipped}>
            <span className="ck-cc-magstripe" aria-hidden="true" />
            <span className="ck-cc-sig-row">
              <span className="ck-cc-sig-strip">{credit?.brand?.trim() || account.name}</span>
              <span className="ck-cc-sig-code num" aria-hidden="true">
                ***
              </span>
            </span>
            <span className="ck-cc-back__info">
              <span className="ck-cc-back__col">
                <span className="ck-cc-meta__label">Son Kullanma</span>
                <span className="ck-cc-back__val num">{expiry}</span>
              </span>
              <span className="ck-cc-back__col">
                <span className="ck-cc-meta__label">Kesim / Vade</span>
                <span className="ck-cc-back__val num">
                  {cutoffDay}. gün (+{dueOffsetDays}g)
                </span>
              </span>
            </span>
          </span>
        </span>
      </button>
      <span className="ck-cc-hint">
        <RotateCw size={12} aria-hidden="true" />
        <span>Ön / arka yüzü çevirmek için karta tıklayın</span>
      </span>
    </div>
  );
}
