import React from "react";
import { cn } from "@/lib/utils";

/**
 * Oficjalny okrągły herb drużyny „Wydry Galicja” przycięty do koła.
 */
export function WydryCrest({
  size = 44,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden rounded-full ring-2 ring-white/20 shadow-md",
        className,
      )}
      style={{ width: size, height: size, backgroundColor: "#005338" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/wydry-herb.jpg"
        alt="Herb drużyny Wydry Galicja"
        className="h-full w-full scale-[1.06] object-cover"
      />
    </div>
  );
}

/**
 * Charakterystyczny lampion biegu/marszu na orientację (biało-pomarańczowy #FF6900).
 */
export function OrienteeringFlagIcon({
  size = 18,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <rect x="2" y="2" width="20" height="20" rx="2" fill="#FFFFFF" stroke="#151218" strokeWidth="2" />
      <polygon points="22,2 22,22 2,22" fill="#FF6900" />
      <rect x="2" y="2" width="20" height="20" rx="2" fill="none" stroke="#151218" strokeWidth="2" />
    </svg>
  );
}
