import { describe, it, expect, beforeAll } from 'vitest';
import { loadMain, mainSource } from './helpers.mjs';

let guessBackupMoneyUnit;
const exp = (...amounts) => amounts.map((amount) => ({ amount }));

beforeAll(() => {
  ({ guessBackupMoneyUnit } = loadMain());
});

describe('Y3 guessBackupMoneyUnit (D-1 tightened heuristic)', () => {
  it('empty backup -> kurus', () => {
    expect(guessBackupMoneyUnit({})).toBe('kurus');
    expect(guessBackupMoneyUnit({ expenses: [], cards: [] })).toBe('kurus');
  });

  it('only zero amounts -> kurus', () => {
    expect(guessBackupMoneyUnit({ expenses: exp(0, 0) })).toBe('kurus');
  });

  it('5+ integers with median >= 10000 -> kurus', () => {
    expect(guessBackupMoneyUnit({ expenses: exp(10000, 150000, 250000, 500000, 1200000) })).toBe('kurus');
    expect(guessBackupMoneyUnit({ expenses: exp(1000, 2000, 10000, 10000, 10000) })).toBe('kurus');
  });

  it('fewer than 5 integers -> unknown even when median >= 10000', () => {
    expect(guessBackupMoneyUnit({ expenses: exp(150000, 250000, 1200000) })).toBe('unknown');
    expect(guessBackupMoneyUnit({ expenses: exp(150000, 250000, 500000, 1200000) })).toBe('unknown');
    expect(guessBackupMoneyUnit({ expenses: exp(10000) })).toBe('unknown');
  });

  it('5+ integers with median < 10000 -> unknown', () => {
    expect(guessBackupMoneyUnit({ expenses: exp(100, 500, 9999, 10000, 20000) })).toBe('unknown');
    expect(guessBackupMoneyUnit({ expenses: exp(10, 20, 50, 80, 99) })).toBe('unknown');
  });

  it('ambiguous integers 150/2500/80 -> unknown', () => {
    expect(guessBackupMoneyUnit({ expenses: exp(150, 2500, 80) })).toBe('unknown');
  });

  it('>= 20% decimals with max < 1000000 -> tl', () => {
    expect(guessBackupMoneyUnit({ expenses: exp(12.5, 99.9, 150.75) })).toBe('tl');
    expect(guessBackupMoneyUnit({ expenses: exp(100, 200, 300, 400, 12.5) })).toBe('tl');
    expect(guessBackupMoneyUnit({ expenses: exp(12.5, 999999.99) })).toBe('tl');
  });

  it('D-1: single decimal in kurus backup -> unknown (no silent x100)', () => {
    expect(guessBackupMoneyUnit({ expenses: exp(1500000, 4500.4, 3000) })).toBe('unknown');
    expect(guessBackupMoneyUnit({ expenses: exp(150000, 250000, 300000, 400000, 500000, 4500.4) })).toBe('unknown');
  });

  it('decimals with max >= 1000000 -> unknown', () => {
    expect(guessBackupMoneyUnit({ expenses: exp(12.5, 1000000) })).toBe('unknown');
    expect(guessBackupMoneyUnit({ expenses: exp(12345.5, 20000, 1500000) })).toBe('unknown');
  });

  it('uses absolute values (negative balance logs)', () => {
    expect(guessBackupMoneyUnit({ balanceLogs: exp(-150000, -250000, 300000, -50000, 100000) })).toBe('kurus');
  });

  it('collects cards.limit, assets.price, recurringPlans, recurringIncome', () => {
    expect(guessBackupMoneyUnit({
      cards: [{ limit: 5000000 }],
      assets: [{ price: 755000, amount: 3 }],
      recurringPlans: exp(15000, 25000),
      recurringIncome: exp(3000000)
    })).toBe('kurus');
    expect(guessBackupMoneyUnit({ assets: [{ price: 7550.5, amount: 3 }] })).toBe('tl');
  });

  it('asset quantity (amount) is not treated as money', () => {
    expect(guessBackupMoneyUnit({
      assets: [
        { amount: 2.5, price: 755000 },
        { amount: 1.25, price: 500000 },
        { amount: 0.5, price: 300000 },
        { amount: 3.1, price: 200000 },
        { amount: 4.7, price: 100000 }
      ]
    })).toBe('kurus');
  });

  it('tolerates non-array fields and non-numeric amounts', () => {
    expect(guessBackupMoneyUnit({
      expenses: 'x',
      cards: null,
      balanceLogs: [{ amount: 'abc' }, null, { amount: 150000 }, { amount: 250000 }, { amount: 350000 }, { amount: 450000 }, { amount: 550000 }]
    })).toBe('kurus');
  });
});

describe('source invariants (static)', () => {
  const src = () => mainSource();

  it('K2: exactly one saveData definition and it has try/catch', () => {
    const s = src();
    expect(s.match(/function saveData\s*\(/g)).toHaveLength(1);
    const body = s.slice(s.indexOf('function saveData('), s.indexOf('function readLocalArray('));
    expect(body).toMatch(/try\s*{/);
    expect(body).toMatch(/catch\s*\(/);
  });

  it('K2: exactly one changeSyncFile definition', () => {
    expect(src().match(/changeSyncFile\s*=\s*(async\s*)?function/g)).toHaveLength(1);
  });

  it('K2: loadFromFile is never called (only defined)', () => {
    const calls = src().match(/loadFromFile\s*\(/g) || [];
    expect(calls).toHaveLength(1);
  });

  it('O2: no global change listener for restore-file-input', () => {
    expect(src()).not.toMatch(/addEventListener\(\s*['"]change['"][\s\S]{0,300}restore-file-input/);
  });

  it('K4: card modal markup has no CVC input', () => {
    const s = src();
    const modal = s.slice(s.indexOf('function openCardManagerModal('), s.indexOf('function saveCardProcess('));
    expect(modal.toLowerCase()).not.toContain('cvc');
  });

  it('K3: module.exports exposes the three functions', () => {
    const m = loadMain();
    expect(typeof m.parseTRAmount).toBe('function');
    expect(typeof m.parseCurrencyInput).toBe('function');
    expect(typeof m.guessBackupMoneyUnit).toBe('function');
  });
});
