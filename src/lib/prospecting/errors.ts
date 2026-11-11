/**
 * Typed domain error for B2B prospecting operations so API routes can surface
 * actionable HTTP status codes (400/404/422/429/502/503) instead of collapsing
 * configuration or upstream API failures into HTTP 500.
 */
export class ProspectingError extends Error {
  readonly status: number;

  constructor(message: string, status = 422) {
    super(message);
    this.name = 'ProspectingError';
    this.status = status;
  }
}

