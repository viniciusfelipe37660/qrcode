import { NextRequest, NextResponse } from "next/server";

/**
 * Limite de tentativas em memória (janela fixa).
 *
 * Em ambiente serverless cada instância tem o seu próprio contador, então isto
 * freia abuso simples, mas não é um limite global. Para isso seria preciso um
 * armazenamento compartilhado (Redis, por exemplo).
 */
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;

export function consume(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  // Descarta contadores vencidos para a memória não crescer sem limite
  if (buckets.size >= MAX_BUCKETS) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }
  if (bucket.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000),
    };
  }
  bucket.count++;
  return { allowed: true };
}

export function resetRateLimits() {
  buckets.clear();
}

/** IP de quem chama. Na Vercel este cabeçalho é definido pela plataforma. */
function clientIp(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

/** Devolve uma resposta 429 se o IP passou do limite; senão, null. */
export function rateLimit(
  request: NextRequest,
  name: string,
  limit: number,
  windowMs: number
): NextResponse | null {
  const result = consume(`${name}:${clientIp(request)}`, limit, windowMs);
  if (result.allowed) return null;

  return NextResponse.json(
    { error: "Muitas tentativas. Aguarde um pouco e tente de novo." },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } }
  );
}
