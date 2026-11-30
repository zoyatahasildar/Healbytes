type ClassValue = string | number | boolean | undefined | null;

/**
 * Joins conditional class names cleanly.
 */
export function cn(...inputs: ClassValue[]): string {
  return inputs.filter((value) => typeof value === "string" && value.trim().length > 0).join(" ");
}
