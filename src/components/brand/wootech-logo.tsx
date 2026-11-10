import React from "react";
import { cn } from "@/lib/utils";
import { useBrand } from "./brand-provider";

export interface WooChatLogoProps {
  className?: string;
  imageClassName?: string;
  variant?: "full" | "horizontal" | "mark";
  size?: "sm" | "md" | "lg" | "xl" | "2xl";
  showTagline?: boolean;
}

/**
 * WooChat Official Speech Bubble Symbol
 * Features the signature orange rounded bubble, bottom-left tail,
 * curved W smile inner cutout, and three centered dark dots.
 */
export function WooChatMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 115"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("w-full h-full drop-shadow-xs", className)}
      aria-label="WooChat"
    >
      <defs>
        <linearGradient id="woochat-bubble-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FF7A00" />
          <stop offset="100%" stopColor="#FF5500" />
        </linearGradient>
      </defs>

      {/* Outer Speech Bubble with Tail at Bottom-Left */}
      <path
        d="M 36 10 
           H 104 
           C 122 10, 134 22, 134 40 
           V 64 
           C 134 82, 122 94, 104 94 
           H 52 
           L 24 111 
           C 20 113.5, 15 110.5, 16 105.5 
           L 18 94 
           C 10 88, 6 78, 6 64 
           V 40 
           C 6 22, 18 10, 36 10 
           Z"
        fill="url(#woochat-bubble-grad)"
      />

      {/* Inner White Cutout with W-curved bottom contour */}
      <path
        d="M 38 24 
           H 102 
           C 112 24, 118 30, 118 39 
           V 62 
           C 118 70, 110 76, 100 74 
           C 88 71, 80 79, 74 79 
           C 70 79, 67 72, 63 69 
           C 59 72, 56 79, 52 79 
           C 46 79, 38 71, 26 74 
           C 22 70, 22 66, 22 62 
           V 39 
           C 22 30, 28 24, 38 24 
           Z"
        fill="#FFFFFF"
      />

      {/* Three Horizontal Dots inside the speech cutout */}
      <circle cx="49" cy="48" r="5" fill="#18181B" />
      <circle cx="70" cy="48" r="5" fill="#18181B" />
      <circle cx="91" cy="48" r="5" fill="#18181B" />
    </svg>
  );
}

// Backwards-compatible alias for existing imports
export const WootechMark = WooChatMark;

export function WooChatLogo({
  className,
  imageClassName,
  variant = "horizontal",
  size = "md",
  showTagline = true,
}: WooChatLogoProps) {
  const brand = useBrand();

  const sizeMap = {
    sm: "h-7",
    md: "h-9",
    lg: "h-12",
    xl: "h-16",
    "2xl": "h-20",
  };

  const imgSizeMap = {
    sm: "max-h-7 max-w-[120px]",
    md: "max-h-9 max-w-[160px]",
    lg: "max-h-12 max-w-[220px]",
    xl: "max-h-16 max-w-[280px]",
    "2xl": "max-h-20 max-w-[360px]",
  };

  const textMap = {
    sm: "text-lg",
    md: "text-xl",
    lg: "text-2xl",
    xl: "text-4xl",
    "2xl": "text-5xl",
  };

  // Use the configured white-label asset first. WooChat keeps its supplied
  // logo as the default horizontal lockup when no tenant logo exists.
  const imageLogoUrl = brand.logoUrl ||
    (!brand.isWhitelabel && variant === "horizontal"
      ? "/brand/woochat-logo.png"
      : null);

  if (imageLogoUrl) {
    return (
      <div className={cn("flex items-center", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageLogoUrl}
          alt={brand.brandName}
          className={cn("object-contain w-auto", imgSizeMap[size], imageClassName)}
        />
      </div>
    );
  }

  const isCustomBrand =
    brand.brandShort !== "Woodesk" &&
    brand.brandShort !== "WooChat" &&
    brand.isWhitelabel;

  if (variant === "mark") {
    return (
      <div
        className={cn(
          "relative flex items-center justify-center aspect-[14/11]",
          sizeMap[size],
          className
        )}
      >
        <WooChatMark />
      </div>
    );
  }

  if (variant === "full") {
    return (
      <div className={cn("flex flex-col items-center gap-2 text-center", className)}>
        <div
          className={cn(
            "relative flex items-center justify-center aspect-[14/11]",
            sizeMap[size]
          )}
        >
          <WooChatMark />
        </div>
        <div className="flex flex-col items-center leading-none">
          <div
            className={cn(
              "font-extrabold tracking-tight font-heading flex items-center gap-0.5",
              textMap[size]
            )}
          >
            {isCustomBrand ? (
              <span className="text-foreground tracking-normal">
                {brand.brandShort}
              </span>
            ) : (
              <>
                <span className="text-[#FF6A00] font-black">Woo</span>
                <span className="text-foreground font-black">Chat</span>
              </>
            )}
          </div>
          {showTagline && (
            <div className="flex items-center gap-1 mt-1 text-[10px] font-medium text-muted-foreground">
              {isCustomBrand ? (
                <span>{brand.tagline || "Soluções Comerciais"}</span>
              ) : (
                <span>
                  by <strong className="text-foreground font-semibold">Wootech</strong>
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Horizontal variant (Ideal for Sidebar, Header, Modals, Forms)
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div
        className={cn(
          "relative shrink-0 flex items-center justify-center aspect-[14/11]",
          sizeMap[size]
        )}
      >
        <WooChatMark />
      </div>
      <div className="flex flex-col justify-center leading-none">
        <div
          className={cn(
            "font-extrabold tracking-tight font-heading flex items-center",
            textMap[size]
          )}
        >
          {isCustomBrand ? (
            <span className="text-foreground tracking-normal">{brand.brandShort}</span>
          ) : (
            <>
              <span className="text-[#FF6A00] font-black">Woo</span>
              <span className="text-foreground font-black">Chat</span>
            </>
          )}
        </div>
        {showTagline && (
          <span className="text-[10px] font-medium text-muted-foreground mt-0.5 truncate max-w-[180px]">
            {isCustomBrand ? (
              brand.tagline || "Soluções Comerciais"
            ) : (
              <span>
                by <strong className="text-foreground font-semibold">Wootech</strong>
              </span>
            )}
          </span>
        )}
      </div>
    </div>
  );
}

// Backwards-compatible alias for existing components
export const WootechLogo = WooChatLogo;
export default WooChatLogo;
