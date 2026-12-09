import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

const WINDOW_MS = 15 * 60_000;
const MAX_PER_ACCOUNT = 10;
// Jaringan pabrik sering berbagi satu IP, jadi batasnya longgar.
const MAX_PER_IP = 100;

/** Membatasi percobaan login gagal. Disimpan di memori: cukup untuk satu instance API. */
@Injectable()
export class LoginThrottle {
  private readonly failures = new Map<string, { count: number; resetAt: number }>();

  private keys(ip: string, nik: string): [string, number][] {
    return [
      [`account:${ip}:${nik}`, MAX_PER_ACCOUNT],
      [`ip:${ip}`, MAX_PER_IP],
    ];
  }

  private current(key: string) {
    const entry = this.failures.get(key);
    if (entry && entry.resetAt <= Date.now()) {
      this.failures.delete(key);
      return undefined;
    }
    return entry;
  }

  assertAllowed(ip: string, nik: string): void {
    if (this.keys(ip, nik).some(([key, max]) => (this.current(key)?.count ?? 0) >= max)) {
      throw new HttpException(
        'Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  recordFailure(ip: string, nik: string): void {
    for (const [key] of this.keys(ip, nik)) {
      const entry = this.current(key) ?? { count: 0, resetAt: Date.now() + WINDOW_MS };
      entry.count += 1;
      this.failures.set(key, entry);
    }
  }

  recordSuccess(ip: string, nik: string): void {
    this.failures.delete(`account:${ip}:${nik}`);
  }
}
