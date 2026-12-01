import Link from "next/link";
import { Activity } from "lucide-react";
import { DOCTOR_ROUTES } from "@/constants";
import { cn } from "@/lib/cn";

export interface BrandLogoProps {
  href?: string;
  compact?: boolean;
  className?: string;
  subtitle?: string;
}

export function BrandLogo({
  href = DOCTOR_ROUTES.dashboard,
  compact = false,
  className,
  subtitle = "Doctor Portal",
}: BrandLogoProps) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5", className)}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-xs">
        <Activity className="h-5 w-5" aria-hidden="true" />
      </span>

      {!compact && (
        <span className="flex flex-col">
          <span className="text-base leading-none font-bold tracking-tight text-slate-900">
            Heal<span className="text-teal-600">Bytes</span>
          </span>
          <span className="mt-1 text-[11px] leading-none font-medium tracking-wide text-slate-500 uppercase">
            {subtitle}
          </span>
        </span>
      )}
    </Link>
  );
}
