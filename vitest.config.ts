import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    // `URL.pathname` yields `/C:/...` on Windows (and percent-encodes
    // spaces/accents), which breaks module resolution. `fileURLToPath`
    // produces a native path on every platform.
    alias: { "@app-messages": fileURLToPath(new URL("./messages/en.json", import.meta.url)) },
  },
  test: {
    globalSetup: "./src/lib/licensing/test-state-setup.ts",
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    // Dummy secrets — encryption.ts / webhook-signature.ts read these
    // at module load. Tests never hit a real Meta/Supabase service, so
    // any 32-byte hex / non-empty string will do; keep them lexically
    // identical to the CI build env so behaviour matches.
    // TZ is pinned because dashboard date helpers bucket by LOCAL day;
    // without it weekday-boundary assertions flip on non-UTC machines.
    env: {
      TZ: "UTC",
      ENCRYPTION_KEY:
        "0000000000000000000000000000000000000000000000000000000000000000",
      META_APP_SECRET: "test-meta-app-secret",
    },
    testTimeout: 15000,
    clearMocks: true,
  },
});
