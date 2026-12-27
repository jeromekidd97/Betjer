import { PaymentMethodType } from '../types/betting';

export const APP_BRAND_CREATOR = 'Jerome Kidd';
export const WHT_RATE = 0.15;
export const MIN_STAKE_UGX = 100;
export const MAX_STAKE_UGX = 5_000_000;
export const MIN_TX_UGX = 1000;
export const MAX_DEPOSIT_UGX = 10_000_000;

export function formatUgx(amount: number, showSymbol = true): string {
  const rounded = Math.round(amount);
  const formatted = rounded.toLocaleString('en-UG');
  return showSymbol ? `UGX ${formatted}` : formatted;
}

export function formatOdds(odds: number): string {
  return odds.toFixed(2);
}

export function getWinBonusPercent(legCount: number, maxCap = 100): number {
  let raw = 0;
  if (legCount >= 3 && legCount <= 15) {
    const table: Record<number, number> = {
      3: 3,
      4: 5,
      5: 10,
      6: 15,
      7: 20,
      8: 25,
      9: 35,
      10: 45,
      11: 55,
      12: 65,
      13: 75,
      14: 85,
      15: 95,
    };
    raw = table[legCount] ?? 100;
  } else if (legCount > 15) {
    raw = 100;
  }
  return Math.min(raw, maxCap);
}

export function calculateBetMath(stake: number, oddsList: number[], maxBonusCap = 100) {
  const safeStake = Math.max(0, Number.isFinite(stake) ? stake : 0);
  const totalOdds = oddsList.reduce((acc, o) => acc * o, 1);
  const grossWin = safeStake * totalOdds;
  const bonusPercent = getWinBonusPercent(oddsList.length, maxBonusCap);
  const bonusAmount =
    grossWin - safeStake > 0 ? Math.round((grossWin - safeStake) * (bonusPercent / 100)) : 0;
  const grossWithBonus = Math.round(grossWin + bonusAmount);
  const netProfit = Math.max(0, grossWithBonus - safeStake);
  const whtAmount = Math.round(netProfit * WHT_RATE);
  const potentialWin = Math.max(0, grossWithBonus - whtAmount);
  return {
    totalOdds,
    bonusPercent,
    bonusAmount,
    grossWithBonus,
    whtAmount,
    potentialWin,
  };
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${stamp}${rand}`;
}

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-UG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ─── Card & Digital Wallet Validation (PCI-Safe — never persists PAN/CVV) ───

export function detectCardBrand(digitsRaw: string): 'Visa' | 'Mastercard' | 'Amex' | 'Discover' | 'Card' {
  const d = digitsRaw.replace(/\D/g, '');
  if (/^4/.test(d)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard';
  if (/^3[47]/.test(d)) return 'Amex';
  if (/^6(?:011|5)/.test(d)) return 'Discover';
  return 'Card';
}

export function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(.{4})/g, '$1 ').trim();
}

export function formatExpiryInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
}

export function passesLuhn(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = parseInt(digits[i], 10);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function validateExpiry(mmYy: string): boolean {
  const match = mmYy.match(/^(\d{2})\/(\d{2})$/);
  if (!match) return false;
  const month = parseInt(match[1], 10);
  const year = 2000 + parseInt(match[2], 10);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  const expDate = new Date(year, month, 0, 23, 59, 59);
  return expDate >= now;
}

export function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  if (!domain) return email;
  const shown = name.slice(0, Math.min(2, name.length));
  return `${shown}***@${domain}`;
}

export const PAYMENT_METHOD_META: Record<
  PaymentMethodType,
  { name: string; subtitle: string; badge: string }
> = {
  card: {
    name: 'Credit / Debit Card',
    subtitle: 'Visa · Mastercard · Amex',
    badge: 'CARD',
  },
  google_pay: {
    name: 'Google Pay',
    subtitle: 'Instant express checkout',
    badge: 'G Pay',
  },
  paypal: {
    name: 'PayPal',
    subtitle: 'Wallet or linked credit',
    badge: 'PayPal',
  },
  apple_pay: {
    name: 'Apple Pay',
    subtitle: 'Express wallet credit',
    badge: 'Pay',
  },
  bank_credit: {
    name: 'Bank / Virtual Credit',
    subtitle: 'Instant credit voucher or bank',
    badge: 'BANK',
  },
};

export function formatMaskDestination(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 4) return '••••';
  return `${trimmed.slice(0, 3)} ${'•'.repeat(Math.min(6, trimmed.length - 6))} ${trimmed.slice(-3)}`;
}
