import React from "react";
import { cn } from "@/lib/utils";

interface WootechLogoProps {
  className?: string;
  variant?: "full" | "horizontal" | "mark";
  size?: "sm" | "md" | "lg" | "xl";
  showTagline?: boolean;
}

export function WootechMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("w-full h-full", className)}
    >
      <defs>
        {/* Gradient for left wing of W */}
        <linearGradient id="wootech-grad-1" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#E64A00" />
          <stop offset="50%" stopColor="#FF7A00" />
          <stop offset="100%" stopColor="#FFA31A" />
        </linearGradient>

        {/* Gradient for right wing of W */}
        <linearGradient id="wootech-grad-2" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#CC3D00" />
          <stop offset="60%" stopColor="#FF6600" />
          <stop offset="100%" stopColor="#FF9400" />
        </linearGradient>

        {/* Dark inner shadow fold */}
        <linearGradient id="wootech-fold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1E232B" />
          <stop offset="100%" stopColor="#12151A" />
        </linearGradient>
      </defs>

      {/* Ribbon W Left Wing */}
      <path
        d="M 25 35 L 55 110 C 60 122 75 125 85 115 L 115 70 C 105 55 95 40 80 40 C 65 40 40 35 25 35 Z"
        fill="url(#wootech-grad-1)"
      />

      {/* Inner dark ribbon layer */}
      <path
        d="M 75 90 L 100 50 L 125 90 C 115 105 85 105 75 90 Z"
        fill="url(#wootech-fold)"
      />

      {/* Ribbon W Right Wing */}
      <path
        d="M 95 65 L 125 110 C 135 125 150 120 155 105 L 175 60 C 165 60 150 65 140 75 L 125 100 L 105 60 Z"
        fill="url(#wootech-grad-2)"
      />

      {/* Pixels floating top right */}
      <rect x="155" y="45" width="12" height="12" rx="2" fill="#FF7A00" />
      <rect x="170" y="32" width="12" height="12" rx="2" fill="#FF5500" />
      <rect x="185" y="20" width="12" height="12" rx="2" fill="#FF8800" />
      <rect x="180" y="38" width="10" height="10" rx="2" fill="#1E232A" />
    </svg>
  );
}

import { useBrand } from "./brand-provider";

export function WootechLogo({
  className,
  variant = "horizontal",
  size = "md",
  showTagline = true,
}: WootechLogoProps) {
  const brand = useBrand();

  const sizeMap = {
    sm: "h-7",
    md: "h-9",
    lg: "h-12",
    xl: "h-16",
  };

  const imgSizeMap = {
    sm: "max-h-7 max-w-[120px]",
    md: "max-h-9 max-w-[160px]",
    lg: "max-h-12 max-w-[200px]",
    xl: "max-h-16 max-w-[260px]",
  };

  const textMap = {
    sm: "text-lg",
    md: "text-xl",
    lg: "text-2xl",
    xl: "text-4xl",
  };

  // If a custom image logo is configured in the white-label branding
  if (brand.logoUrl) {
    return (
      <div className={cn("flex items-center", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={brand.logoUrl}
          alt={brand.brandName}
          className={cn("object-contain", imgSizeMap[size])}
        />
      </div>
    );
  }

  const isCustomBrand = brand.brandShort !== "Woodesk" && brand.brandShort !== "WooChat";

  if (variant === "mark") {
    return (
      <div className={cn("relative flex items-center justify-center aspect-[5/4]", sizeMap[size], className)}>
        <WootechMark />
      </div>
    );
  }

  if (variant === "full") {
    return (
      <div className={cn("flex flex-col items-center gap-1.5 text-center", className)}>
        <div className={cn("relative flex items-center justify-center aspect-[5/4]", sizeMap[size])}>
          <WootechMark />
        </div>
        <div className="flex flex-col items-center">
          <div className={cn("font-black tracking-tight font-heading leading-none flex items-center", textMap[size])}>
            {isCustomBrand ? (
              <span className="text-foreground tracking-normal">{brand.brandShort}</span>
            ) : (
              <>
                <span className="text-foreground">WOO</span>
                <span className="text-primary bg-gradient-to-r from-orange-500 to-amber-500 bg-clip-text text-transparent">
                  TECH
                </span>
              </>
            )}
          </div>
          {showTagline && (
            <div className="flex items-center gap-1 mt-1 text-[9px] font-semibold tracking-widest text-muted-foreground uppercase">
              {isCustomBrand ? (
                <span>{brand.tagline || "Soluções Comerciais Inteligentes"}</span>
              ) : (
                <>
                  <span>IA</span>
                  <span className="text-primary">•</span>
                  <span>WEB</span>
                  <span className="text-primary">•</span>
                  <span>SEGURANÇA</span>
                  <span className="text-primary">•</span>
                  <span>SUPORTE</span>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Horizontal variant (Ideal for Sidebar and Header)
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className={cn("relative shrink-0 flex items-center justify-center aspect-[5/4]", sizeMap[size])}>
        <WootechMark />
      </div>
      <div className="flex flex-col justify-center leading-tight">
        <div className={cn("font-black tracking-tight font-heading leading-none flex items-center", textMap[size])}>
          {isCustomBrand ? (
            <span className="text-foreground tracking-normal">{brand.brandShort}</span>
          ) : (
            <>
              <span className="text-foreground">WOO</span>
              <span className="text-primary bg-gradient-to-r from-orange-500 to-amber-500 bg-clip-text text-transparent">
                TECH
              </span>
            </>
          )}
        </div>
        {showTagline && (
          <span className="text-[8px] font-bold tracking-wider text-muted-foreground uppercase mt-0.5 truncate max-w-[150px]">
            {isCustomBrand ? brand.tagline || "Soluções Comerciais" : "Tecnologia que Impulsiona"}
          </span>
        )}
      </div>
    </div>
  );
}
