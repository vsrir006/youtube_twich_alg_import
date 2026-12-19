// Request checks for the public API routes.

/**
 * Browsers always send an Origin header on POST and on cross-site fetches.
 * Accept requests from our own site only. A request with no Origin header
 * (curl, scripts) is allowed in development so local curl tests keep working,
 * and refused in production.
 */
export function isAllowedOrigin(headers: Headers, isProduction: boolean): boolean {
  const origin = headers.get("origin");
  if (!origin) return !isProduction;

  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Best guess at the visitor's IP (Vercel sets x-forwarded-for / x-real-ip). */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers.get("x-real-ip") ?? "unknown";
}