"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

export function LogoMark({
  className,
  title = "SiJAR",
}: {
  className?: string;
  title?: string;
}) {
  const gradientId = `sijar-mark-${useId().replace(/:/g, "")}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label={title}
      className={cn("h-10 w-10", className)}
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="6"
          y1="4"
          x2="58"
          y2="62"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#6366F1" />
          <stop offset="0.55" stopColor="#4F46E5" />
          <stop offset="1" stopColor="#3730A3" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gradientId})`} />
      <g fill="#FFFFFF" fillOpacity="0.16">
        <path d="M10 23.4c0-1.6 1.1-2.6 2.6-2.3L28 24v22l-15.9-3.1c-1.3-.3-2.1-1.3-2.1-2.6V23.4Z" />
        <path d="M54 23.4c0-1.6-1.1-2.6-2.6-2.3L36 24v22l15.9-3.1c1.3-.3 2.1-1.3 2.1-2.6V23.4Z" />
      </g>
      <path
        d="M40.5 19.5c-3-2.7-13.5-3-16 .2-2.3 4.6 2 8.1 8 9.7 6.3 1.7 10 5 7.3 9.8-2.6 4.6-12.3 4.6-16.3.5"
        stroke="#FFFFFF"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({
  collapsed = false,
  subtitle,
  className,
}: {
  collapsed?: boolean;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center",
        collapsed ? "justify-center" : "gap-3",
        className,
      )}
    >
      <LogoMark className="h-10 w-10 shrink-0" />
      {collapsed ? null : (
        <div className="min-w-0">
          <p className="text-xl font-bold tracking-tight text-slate-900">
            SiJAR
          </p>
          {subtitle ? (
            <p className="text-[11px] font-medium text-slate-400">{subtitle}</p>
          ) : null}
        </div>
      )}
    </div>
  );
}
