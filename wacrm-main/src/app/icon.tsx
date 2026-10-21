import { ImageResponse } from "next/og";

// Woodesk favicon — brand mark rendered at build time and auto-injected
// as <link rel="icon"> into <head>. Blue rounded square (#2563eb) with
// the Woodesk "W" glyph, matching the sidebar logo in
// `src/components/layout/sidebar.tsx`.
//
// Replace the "W" glyph with the official Woodesk logo asset when the
// vector/PNG mark is available.

export const runtime = "edge";
export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #FF7A00 0%, #E64A00 100%)",
          color: "#ffffff",
          borderRadius: 6,
          fontSize: 20,
          fontWeight: 900,
          fontFamily: "sans-serif",
          boxShadow: "0 2px 8px rgba(230, 74, 0, 0.4)",
          lineHeight: 1,
        }}
      >
        W
      </div>
    ),
    { ...size },
  );
}
