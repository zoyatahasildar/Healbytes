import * as React from "react";
import { ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui";
import { cn } from "@/lib/cn";
import { BrandLogo } from "./BrandLogo";

export interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: "md" | "lg" | "2xl";
  badge?: React.ReactNode;
  portalLabel?: string;
  logoHref?: string;
  footerNote?: string;
}

const maxWidthClasses = {
  md: "max-w-md",
  lg: "max-w-lg",
  "2xl": "max-w-2xl",
};

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  maxWidth = "md",
  badge,
  portalLabel = "Doctor Portal",
  logoHref = "/",
  footerNote = "HealBytes Clinical Portal — Doctor Workspace",
}: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className={cn("mx-auto w-full space-y-6", maxWidthClasses[maxWidth])}>
        <div className="flex flex-col items-center text-center">
          <BrandLogo href={logoHref} subtitle={portalLabel} />
          {badge && <div className="mt-4">{badge}</div>}
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">
            {title}
          </h1>
          <p className="mt-1.5 max-w-lg text-sm text-slate-500">{subtitle}</p>
        </div>

        <Card padding="lg" className="shadow-sm">
          {children}
        </Card>

        {footer && (
          <div className="text-center text-sm text-slate-600">{footer}</div>
        )}

        <p className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
          {footerNote}
        </p>
      </div>
    </div>
  );
}
