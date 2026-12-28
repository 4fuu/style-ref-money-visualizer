export const MAX_AMOUNT = 999_999_999;
export const BUNDLE_SIZE = 100;

/**
 * Only banknotes whose real, high-resolution images are bundled in /public/notes
 * are listed here. Palettes are [base, accent] pairs used for stacked paper edges
 * and the bundle bands.
 */
export const CURRENCIES = [
  {
    code: 'CNY',
    name: '人民币',
    symbol: '¥',
    accent: '#cf3440',
    soft: '#f9e3e2',
    notes: [100, 50, 20, 10, 5, 1],
    palettes: [
      ['#c92f3f', '#e8b54a'],
      ['#2e8b6e', '#e6c36a'],
      ['#b56a3a', '#f1d08b'],
      ['#2e6fa8', '#e8c46b'],
      ['#7756a8', '#e8c46b'],
      ['#7c8f4a', '#e8c46b'],
    ],
    category: 'popular',
  },
  {
    code: 'USD',
    name: '美元',
    symbol: '$',
    accent: '#3f7d62',
    soft: '#e0efe8',
    notes: [100, 50, 20, 10, 5, 1],
    palettes: [
      ['#6b8a74', '#d8b36a'],
      ['#a5527d', '#e8c983'],
      ['#5c9b7c', '#e6c780'],
      ['#d2a047', '#8b5a2b'],
      ['#8078ae', '#e4c37a'],
      ['#7fa58c', '#d8b36a'],
    ],
    category: 'popular',
  },
  {
    code: 'EUR',
    name: '欧元',
    symbol: '€',
    accent: '#3f6fb2',
    soft: '#e2eaf7',
    notes: [100, 50, 20, 10, 5],
    palettes: [
      ['#5c9b78', '#e8c36b'],
      ['#d07a34', '#f0d38c'],
      ['#4c7cb8', '#e8c36b'],
      ['#c45a62', '#f0d38c'],
      ['#7d97a8', '#e8c36b'],
    ],
    category: 'popular',
  },
  {
    code: 'GBP',
    name: '英镑',
    symbol: '£',
    accent: '#7a4e9c',
    soft: '#eee4f5',
    notes: [50, 20, 10, 5],
    palettes: [
      ['#c85b6a', '#f1ce83'],
      ['#8b5fa8', '#f1ce83'],
      ['#d58a3a', '#f1ce83'],
      ['#4c9a8c', '#f1ce83'],
    ],
    category: 'popular',
  },
  {
    code: 'JPY',
    name: '日元',
    symbol: '¥',
    accent: '#9a7244',
    soft: '#f2e9dc',
    notes: [10000, 5000, 2000, 1000],
    palettes: [
      ['#9b7650', '#e7c77a'],
      ['#8b77a6', '#e7c77a'],
      ['#5c8f9b', '#e7c77a'],
      ['#5b8fa0', '#e7c77a'],
    ],
    category: 'popular',
  },
  {
    code: 'AUD',
    name: '澳元',
    symbol: 'A$',
    accent: '#3f8a68',
    soft: '#e0f0e7',
    notes: [100, 50, 20, 10, 5],
    palettes: [
      ['#5c9b78', '#e8c36b'],
      ['#c9a044', '#f1d48a'],
      ['#c45a52', '#f1d48a'],
      ['#4f7eb0', '#f1d48a'],
      ['#8a6fa8', '#f1d48a'],
    ],
    category: 'asia',
  },
  {
    code: 'CAD',
    name: '加元',
    symbol: 'C$',
    accent: '#bf4b50',
    soft: '#f7e3e3',
    notes: [100, 50, 20, 5],
    palettes: [
      ['#b8743a', '#f0d38c'],
      ['#c4474f', '#f0d38c'],
      ['#5c9b78', '#f0d38c'],
      ['#4f7eb0', '#f0d38c'],
    ],
    category: 'other',
  },
  {
    code: 'KRW',
    name: '韩元',
    symbol: '₩',
    accent: '#3c8a6e',
    soft: '#e1f1ea',
    notes: [50000, 10000, 5000, 1000],
    palettes: [
      ['#c98f3f', '#f1d48a'],
      ['#5c9b78', '#f1d48a'],
      ['#c45a52', '#f1d48a'],
      ['#4f7eb0', '#f1d48a'],
    ],
    category: 'asia',
  },
  {
    code: 'INR',
    name: '印度卢比',
    symbol: '₹',
    accent: '#c0607f',
    soft: '#f7e4ea',
    notes: [500, 200, 100, 50, 20, 10],
    palettes: [
      ['#b0a06a', '#f0d38c'],
      ['#d08a3f', '#f0d38c'],
      ['#8a6fa8', '#f0d38c'],
      ['#5c9b9b', '#f0d38c'],
      ['#c45a62', '#f0d38c'],
      ['#c98f3f', '#f0d38c'],
    ],
    category: 'other',
  },
];

export const CURRENCY_MAP = Object.fromEntries(CURRENCIES.map((c) => [c.code, c]));
export const DEFAULT_CURRENCY = 'CNY';

export function getCurrency(code) {
  return CURRENCY_MAP[String(code || '').toUpperCase()] || CURRENCY_MAP[DEFAULT_CURRENCY];
}

export function clampAmount(value) {
  const n = Math.floor(Number(value) || 0);
  return Math.min(MAX_AMOUNT, Math.max(0, n));
}

export function parseAmountInput(text) {
  const digits = String(text ?? '').replace(/[^\d]/g, '').slice(0, 9);
  return digits ? clampAmount(Number(digits)) : 0;
}

export function formatNumber(amount) {
  return new Intl.NumberFormat('zh-CN').format(clampAmount(amount));
}

export function formatMoney(amount, currencyOrCode) {
  const currency = typeof currencyOrCode === 'string' ? getCurrency(currencyOrCode) : currencyOrCode;
  return `${currency.symbol}${formatNumber(amount)}`;
}

export function getPalette(currencyOrCode, denom) {
  const currency = typeof currencyOrCode === 'string' ? getCurrency(currencyOrCode) : currencyOrCode;
  const index = Math.max(0, currency.notes.indexOf(denom));
  const pair = currency.palettes[index] || currency.palettes[0];
  return { base: pair[0], accent: pair[1] };
}

export function getBreakdown(amount, currencyOrCode) {
  const currency = typeof currencyOrCode === 'string' ? getCurrency(currencyOrCode) : currencyOrCode;
  const safe = clampAmount(amount);
  let rest = safe;
  const items = currency.notes.map((denom) => {
    const count = Math.floor(rest / denom);
    rest -= count * denom;
    return { denom, count };
  });
  const totalNotes = items.reduce((sum, item) => sum + item.count, 0);
  const notesValue = items.reduce((sum, item) => sum + item.count * item.denom, 0);
  const largest = items.find((item) => item.count > 0)?.denom ?? null;
  return {
    amount: safe,
    items,
    totalNotes,
    notesValue,
    coinRemainder: safe - notesValue,
    largest,
    topCount: items[0].count,
  };
}

/**
 * 0 empty · 1 loose notes · 2 fanned pile · 3 bundles · 4 bricks · 5 wall · 6 vault
 */
export function getVisualTier(amount, currencyOrCode) {
  const currency = typeof currencyOrCode === 'string' ? getCurrency(currencyOrCode) : currencyOrCode;
  const top = currency.notes[0];
  const safe = clampAmount(amount);
  if (safe <= 0) return 0;
  if (safe < top * 10) return 1;
  if (safe < top * 100) return 2;
  if (safe < top * 1000) return 3;
  if (safe < top * 10000) return 4;
  if (safe < top * 100000) return 5;
  return 6;
}
