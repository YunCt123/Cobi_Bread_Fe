export interface EditableNearExpiryRule {
  key: string;
  hoursBeforeExpiry: number | string;
  discountPercent: number | string;
  isActive: boolean;
}

export interface NearExpiryValidationResult {
  valid: boolean;
  rowErrors: Record<string, string>;
  globalError: string | null;
}

export const MIN_HOURS_BEFORE_EXPIRY = 1;
export const MAX_HOURS_BEFORE_EXPIRY = 720;
export const MIN_DISCOUNT_PERCENT = 0;
export const MAX_DISCOUNT_PERCENT = 90;

export function sortNearExpiryRulesDesc<T extends { hoursBeforeExpiry: number | string }>(
  rules: readonly T[]
): T[] {
  return [...rules].sort((a, b) => {
    const ha = Number(a.hoursBeforeExpiry);
    const hb = Number(b.hoursBeforeExpiry);
    const va = Number.isFinite(ha) ? ha : -1;
    const vb = Number.isFinite(hb) ? hb : -1;
    return vb - va;
  });
}

export function validateNearExpiryRules(
  rules: readonly EditableNearExpiryRule[]
): NearExpiryValidationResult {
  const rowErrors: Record<string, string> = {};
  const seenHours = new Map<number, string>();
  const normalizedActive: Array<{ key: string; hours: number; percent: number }> = [];

  for (const rule of rules) {
    const hoursRaw = String(rule.hoursBeforeExpiry).trim();
    const percentRaw = String(rule.discountPercent).trim();
    const hours = Number(hoursRaw);
    const percent = Number(percentRaw);

    if (
      hoursRaw === '' ||
      !Number.isInteger(hours) ||
      hours < MIN_HOURS_BEFORE_EXPIRY ||
      hours > MAX_HOURS_BEFORE_EXPIRY
    ) {
      rowErrors[rule.key] = `Số giờ phải là số nguyên từ ${MIN_HOURS_BEFORE_EXPIRY} đến ${MAX_HOURS_BEFORE_EXPIRY}`;
      continue;
    }

    if (seenHours.has(hours)) {
      rowErrors[rule.key] = `Mốc ${hours} giờ bị trùng lặp`;
      continue;
    }
    seenHours.set(hours, rule.key);

    if (
      percentRaw === '' ||
      !Number.isInteger(percent) ||
      percent < MIN_DISCOUNT_PERCENT ||
      percent > MAX_DISCOUNT_PERCENT
    ) {
      rowErrors[rule.key] = `Phần trăm giảm phải là số nguyên từ ${MIN_DISCOUNT_PERCENT}% đến ${MAX_DISCOUNT_PERCENT}%`;
      continue;
    }

    if (rule.isActive) {
      normalizedActive.push({ key: rule.key, hours, percent });
    }
  }

  // Monotonicity on active rules: nearer rule (smaller hours) cannot discount less than farther rule
  const activeAsc = [...normalizedActive].sort((a, b) => a.hours - b.hours);
  for (let i = 0; i < activeAsc.length - 1; i += 1) {
    const nearer = activeAsc[i];
    const farther = activeAsc[i + 1];
    if (nearer.percent < farther.percent) {
      rowErrors[nearer.key] =
        `Mốc gần hạn (${nearer.hours}h: ${nearer.percent}%) không được giảm ít hơn mốc xa (${farther.hours}h: ${farther.percent}%)`;
    }
  }

  return {
    valid: Object.keys(rowErrors).length === 0,
    rowErrors,
    globalError: null,
  };
}

/**
 * Pure simulation helper for the admin/manager config preview (e.g. 30h and 10h).
 * Mirrors BE `findMatchingNearExpiryRule` using only the form rules currently entered.
 */
export function simulateNearExpiryDiscount(
  programEnabled: boolean,
  rules: readonly EditableNearExpiryRule[],
  hoursRemaining: number
): { matchedHours: number | null; discountPercent: number } {
  if (!programEnabled || !Number.isFinite(hoursRemaining) || hoursRemaining <= 0) {
    return { matchedHours: null, discountPercent: 0 };
  }

  let best: { hours: number; percent: number } | null = null;
  for (const rule of rules) {
    if (!rule.isActive) continue;
    const hours = Number(rule.hoursBeforeExpiry);
    const percent = Number(rule.discountPercent);
    if (!Number.isInteger(hours) || !Number.isInteger(percent)) continue;
    if (hours >= hoursRemaining) {
      if (!best || hours < best.hours) {
        best = { hours, percent };
      }
    }
  }

  if (!best || best.percent <= 0) {
    return { matchedHours: best?.hours ?? null, discountPercent: 0 };
  }
  return { matchedHours: best.hours, discountPercent: best.percent };
}
