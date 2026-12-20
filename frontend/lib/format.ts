export type MoneyConfig = {
  locale?: string | null;
  currency?: string | null;
  timezone?: string | null;
};

function resolveFormatConfig(config?: string | MoneyConfig | null) {
  return typeof config === 'string' ? { locale: 'es-PE', currency: config, timezone: undefined } : {
    locale: config?.locale || 'es-PE',
    currency: config?.currency || 'PEN',
    timezone: config?.timezone || undefined,
  };
}

export function formatMoney(value: number | string | null | undefined, config?: string | MoneyConfig | null) {
  const amount = Number(value) || 0;
  const resolved = resolveFormatConfig(config);
  try {
    return new Intl.NumberFormat(resolved.locale, { style: 'currency', currency: resolved.currency }).format(amount);
  } catch {
    return `${resolved.currency} ${amount.toFixed(2)}`;
  }
}

export function formatDate(value: string | number | Date | null | undefined, config?: string | MoneyConfig | null) {
  if (!value) return 'Sin fecha';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  const resolved = resolveFormatConfig(config);
  return new Intl.DateTimeFormat(resolved.locale, { dateStyle: 'medium', timeZone: resolved.timezone }).format(date);
}

export function formatDateTime(value: string | number | Date | null | undefined, config?: string | MoneyConfig | null) {
  if (!value) return 'Sin fecha';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sin fecha';
  const resolved = resolveFormatConfig(config);
  return new Intl.DateTimeFormat(resolved.locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: resolved.timezone,
  }).format(date);
}
