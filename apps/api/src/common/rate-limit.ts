import { HttpException, Injectable } from '@nestjs/common';

/** Limite em memória: suficiente para uma instância (ver README). */
@Injectable()
export class RateLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>();

  hit(key: string, limit: number, windowMs = 15 * 60_000) {
    const now = Date.now();
    if (this.hits.size > 5000) {
      for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
    }
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + windowMs });
      return;
    }
    entry.count += 1;
    if (entry.count > limit) throw new HttpException('Muitas tentativas. Aguarde alguns minutos.', 429);
  }
}
