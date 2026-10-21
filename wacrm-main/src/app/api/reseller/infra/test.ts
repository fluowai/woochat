import { NextResponse } from "next/server";

import { toErrorResponse } from "@/lib/auth/account";
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from "@/lib/rate-limit";
import { DataSourceError } from "@/lib/resellers/data-source";
import { runDataSourceTest } from "@/lib/resellers/data-source-test";
import { requireResellerSuperAdmin } from "@/lib/resellers/auth";

function toDataSourceErrorResponse(err: DataSourceError): NextResponse {
  if (err.status >= 500) {
    console.error("[/api/reseller/infra/test] data source error:", err);
    return NextResponse.json(
      { error: "Data source test failed", code: err.code },
      { status: err.status },
    );
  }
  return NextResponse.json(
    { error: err.message, code: err.code, ssrfCode: err.ssrfCode ?? null },
    { status: err.status },
  );
}

export async function handleInfraTest(): Promise<NextResponse> {
  try {
    const ctx = await requireResellerSuperAdmin();

    const limit = checkRateLimit(
      `reseller:infra-test:${ctx.userId}`,
      RATE_LIMITS.adminAction,
    );
    if (!limit.success) return rateLimitResponse(limit);

    const result = await runDataSourceTest(ctx.resellerId, ctx.userId);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof DataSourceError) {
      return toDataSourceErrorResponse(err);
    }
    return toErrorResponse(err);
  }
}
