/**
 * Formats a currency value for display in the doctor portal.
 */
export function formatCurrency(amount: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Formats an ISO timestamp into a short readable date/time string.
 */
export function formatDateTime(isoDate: string, timeZone?: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }

  return new Intl.DateTimeFormat("en-US", {
    timeZone: timeZone || undefined,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/**
 * Formats an ISO timestamp or YYYY-MM-DD date into a readable calendar date.
 */
export function formatDateOnly(isoDate: string, timeZone?: string): string {
  const trimmed = isoDate.trim();
  const isDateOnlyString = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  const date = isDateOnlyString
    ? (() => {
        const [year, month, day] = trimmed.split("-").map(Number);
        return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
      })()
    : new Date(trimmed);

  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }

  return new Intl.DateTimeFormat("en-US", {
    timeZone: isDateOnlyString ? "UTC" : timeZone || undefined,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

/**
 * Formats an ISO timestamp into a localized clock time (e.g., 10:00 AM).
 */
export function formatTimeOnly(isoDate: string, timeZone?: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }

  return new Intl.DateTimeFormat("en-US", {
    timeZone: timeZone || undefined,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/**
 * Extracts up to two uppercase initials from a full name.
 */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
