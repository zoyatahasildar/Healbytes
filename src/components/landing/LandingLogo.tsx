import Link from "next/link";
import { Activity } from "lucide-react";
import { PUBLIC_ROUTES } from "@/constants/public-routes";
import { cn } from "@/lib/cn";

export interface LandingLogoProps {
  href?: string;
  subtitle?: string;
  className?: string;
}

export function LandingLogo({
  href = PUBLIC_ROUTES.home,
  subtitle = "Healthcare Platform",
  className,
}: LandingLogoProps) {
  return (
    <Link
      href={href}
      className={cn("group inline-flex items-center gap-2.5", className)}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 via-sky-600 to-teal-600 text-white shadow-[0_4px_12px_-2px_rgba(2,132,199,0.35)] ring-1 ring-white/25 transition-transform duration-200 group-hover:scale-[1.03]">
        <Activity className="h-5 w-5" aria-hidden="true" />
      </span>

      <span className="flex flex-col">
        <span className="text-base leading-none font-bold tracking-tight text-slate-900">
          Heal<span className="text-teal-600">Bytes</span>
        </span>
        <span className="mt-1 text-[11px] leading-none font-medium tracking-wide text-slate-500 uppercase">
          {subtitle}
        </span>
      </span>
    </Link>
  );
}
