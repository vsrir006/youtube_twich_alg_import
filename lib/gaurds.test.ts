import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rate-limit";
import { clientIp, isAllowedOrigin } from "./request-guard";

describe("createRateLimiter", () => {
  it("allows up to the limit, then blocks until the window slides", () => {
    let t = 0;
    const check = createRateLimiter({ limit: 3, windowMs: 60_000, now: () => t });
    expect([check("a").ok, check("a").ok, check("a").ok]).toEqual([true, true, true]);

    t = 10_000;
    const blocked = check("a");
    expect(blocked).toMatchObject({ ok: false, remaining: 0, retryAfter: 50 });

    expect(check("b").ok).toBe(true); // other visitors unaffected

    t = 60_001; // all three hits have left the window; blocked attempts don't count
    expect(check("a")).toMatchObject({ ok: true, remaining: 2 });
  });

  it("caps the number of tracked keys", () => {
    const check = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2, now: () => 0 });
    check("a");
    check("b");
    check("c"); // evicts "a"
    expect(check("a").ok).toBe(true);
    expect(check("c").ok).toBe(false);
  });
});

describe("isAllowedOrigin", () => {
  const h = (init: Record<string, string>) => new Headers(init);

  it("accepts same-site requests", () => {
    expect(isAllowedOrigin(h({ origin: "https://app.vercel.app", host: "app.vercel.app" }), true)).toBe(true);
    expect(
      isAllowedOrigin(
        h({ origin: "https://app.vercel.app", host: "internal", "x-forwarded-host": "app.vercel.app" }),
        true,
      ),
    ).toBe(true);
    expect(isAllowedOrigin(h({ origin: "http://localhost:3000", host: "localhost:3000" }), false)).toBe(true);
  });

  it("rejects other sites and junk", () => {
    expect(isAllowedOrigin(h({ origin: "https://evil.example", host: "app.vercel.app" }), true)).toBe(false);
    expect(isAllowedOrigin(h({ origin: "not a url", host: "app.vercel.app" }), true)).toBe(false);
  });

  it("allows missing Origin (curl) only outside production", () => {
    expect(isAllowedOrigin(h({ host: "localhost:3000" }), false)).toBe(true);
    expect(isAllowedOrigin(h({ host: "app.vercel.app" }), true)).toBe(false);
  });
});

describe("clientIp", () => {
  it("uses the first x-forwarded-for entry, then x-real-ip", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-real-ip": "5.6.7.8" }))).toBe("5.6.7.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});