import type { LucideIcon } from "lucide-react";

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ApiErrorPayload {
  message: string;
  code?: string;
  statusCode?: number;
  details?: Record<string, string[]>;
}

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string | number;
  description?: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export interface SelectOption<T extends string = string> {
  label: string;
  value: T;
  disabled?: boolean;
}
