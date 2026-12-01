import { ApiClientError } from "@/services/api/client";
import type { ValidationErrors } from "@/lib/validators";

/**
 * Extracts backend field-level validation errors into form field error maps.
 */
export function mapApiFieldErrors<T extends string>(
  error: unknown,
  fieldMap: Record<string, T>
): ValidationErrors<T> {
  if (!(error instanceof ApiClientError) || !error.details) {
    return {};
  }

  const mapped: ValidationErrors<T> = {};
  for (const [rawField, messages] of Object.entries(error.details)) {
    const normalizedField = rawField.replace(/^body\./, "");
    const targetField = fieldMap[rawField] ?? fieldMap[normalizedField];
    if (targetField && Array.isArray(messages) && messages.length > 0) {
      mapped[targetField] = messages[0];
    }
  }

  return mapped;
}
