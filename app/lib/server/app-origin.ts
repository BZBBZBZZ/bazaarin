import "server-only";

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;
const DEVTUNNEL = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.devtunnels\.ms$/i;

function normalize(value: string | null | undefined): string | null {
    if (!value) return null;
    try {
        return new URL(value).origin;
    } catch {
        return null;
    }
}

function isAllowed(origin: string): boolean {
    if (LOCAL.test(origin) || DEVTUNNEL.test(origin)) return true;
    // Domain produksi/staging: APP_ALLOWED_ORIGINS="https://boothify.id,https://staging.boothify.id"
    const extra = (process.env.APP_ALLOWED_ORIGINS || "")
        .split(",")
        .map((s) => normalize(s.trim()))
        .filter(Boolean);
    return extra.includes(origin);
}

/** Origin aplikasi yang sedang dipakai browser. Fallback ke NEXT_PUBLIC_APP_URL lalu localhost. */
export function getAppOrigin(request: Request): string {
    const forwardedHost = request.headers.get("x-forwarded-host");
    const forwardedProto = request.headers.get("x-forwarded-proto") || "https";
    const candidates = [
        normalize(request.headers.get("origin")),
        forwardedHost ? normalize(`${forwardedProto}://${forwardedHost}`) : null,
        normalize(process.env.NEXT_PUBLIC_APP_URL),
    ];
    for (const c of candidates) if (c && isAllowed(c)) return c;
    return "http://localhost:3000";
}