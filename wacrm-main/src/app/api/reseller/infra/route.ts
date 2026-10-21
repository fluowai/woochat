import { NextResponse } from "next/server";

import { toErrorResponse } from "@/lib/auth/account";
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from "@/lib/rate-limit";
import {
  DataSourceError,
  getMaskedDataSource,
  maskDataSource,
  upsertDataSource,
  type DataSourceInput,
  type DataSourceStorageProvider,
} from "@/lib/resellers/data-source";
import { requireResellerSuperAdmin } from "@/lib/resellers/auth";

function readString(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new DataSourceError("VALIDATION", `${field} is required`, 400);
  }
  return value.trim();
}

function parseInput(body: unknown): DataSourceInput {
  if (typeof body !== "object" || body === null) {
    throw new DataSourceError("VALIDATION", "A JSON body is required", 400);
  }
  const raw = body as Record<string, unknown>;
  const storageProvider = raw.storageProvider;
  if (storageProvider !== "supabase" && storageProvider !== "minio") {
    throw new DataSourceError(
      "VALIDATION",
      'storageProvider must be "supabase" or "minio"',
      400,
    );
  }

  let minio: DataSourceInput["minio"] = null;
  if (storageProvider === "minio") {
    const rawMinio = raw.minio;
    if (typeof rawMinio !== "object" || rawMinio === null) {
      throw new DataSourceError(
        "VALIDATION",
        "minio configuration is required",
        400,
      );
    }
    const minioBody = rawMinio as Record<string, unknown>;
    minio = {
      endpoint: readString(minioBody, "endpoint"),
      region:
        typeof minioBody.region === "string" ? minioBody.region : null,
      bucket: readString(minioBody, "bucket"),
      accessKeyId: readString(minioBody, "accessKeyId"),
      secretAccessKey: readString(minioBody, "secretAccessKey"),
    };
  }

  return {
    supabaseUrl: readString(raw, "supabaseUrl"),
    supabaseAnonKey: readString(raw, "supabaseAnonKey"),
    supabaseServiceRoleKey: readString(raw, "supabaseServiceRoleKey"),
    storageProvider: storageProvider as DataSourceStorageProvider,
    minio,
  };
}

function toDataSourceErrorResponse(err: DataSourceError): NextResponse {
  if (err.status >= 500) {
    console.error("[/api/reseller/infra] data source error:", err);
    return NextResponse.json(
      { error: "Data source operation failed", code: err.code },
      { status: err.status },
    );
  }
  return NextResponse.json(
    { error: err.message, code: err.code, ssrfCode: err.ssrfCode ?? null },
    { status: err.status },
  );
}

export async function GET() {
  try {
    const ctx = await requireResellerSuperAdmin();
    const dataSource = await getMaskedDataSource(ctx.resellerId);
    return NextResponse.json({ dataSource });
  } catch (err) {
    if (err instanceof DataSourceError) {
      return toDataSourceErrorResponse(err);
    }
    return toErrorResponse(err);
  }
}

export async function PUT(request: Request) {
  try {
    const ctx = await requireResellerSuperAdmin();

    const limit = checkRateLimit(
      `reseller:infra:${ctx.userId}`,
      RATE_LIMITS.adminAction,
    );
    if (!limit.success) return rateLimitResponse(limit);

    const body = await request.json().catch(() => null);
    const input = parseInput(body);

    const dataSource = await upsertDataSource(ctx.resellerId, input, ctx.userId);
    return NextResponse.json({ dataSource: maskDataSource(dataSource) });
  } catch (err) {
    if (err instanceof DataSourceError) {
      return toDataSourceErrorResponse(err);
    }
    return toErrorResponse(err);
  }
}
