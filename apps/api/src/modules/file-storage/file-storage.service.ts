import { randomUUID } from 'node:crypto';
import { createReadStream, type ReadStream } from 'node:fs';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { Env } from '../../config/env.validation.js';

export interface StoredImage {
  key: string;
  mimeType: string;
  size: number;
}

/** Jenis file ditentukan dari isinya, bukan dari nama atau header kiriman client. */
export function detectImage(data: Buffer): { mimeType: string; extension: string } | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mimeType: 'image/png', extension: 'png' };
  }
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') {
    return { mimeType: 'image/webp', extension: 'webp' };
  }
  return null;
}

@Injectable()
export class FileStorageService {
  private readonly logger = new Logger(FileStorageService.name);
  private readonly root: string;

  constructor(config: ConfigService<Env, true>) {
    this.root = resolve(config.get('STORAGE_LOCAL_PATH', { infer: true }));
  }

  async saveImage(data: Buffer): Promise<StoredImage> {
    const image = detectImage(data);
    if (!image) throw new UnprocessableEntityException('Foto harus berformat JPG, PNG, atau WEBP');

    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const key = `${now.getFullYear()}/${month}/${randomUUID()}.${image.extension}`;
    const path = resolve(this.root, key);

    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data, { flag: 'wx' });

    return { key, mimeType: image.mimeType, size: data.length };
  }

  async open(key: string): Promise<ReadStream> {
    const path = resolve(this.root, key);
    try {
      await access(path);
    } catch {
      throw new NotFoundException('Foto tidak ditemukan');
    }
    return createReadStream(path);
  }

  /** Kegagalan hapus hanya dicatat: data di database sudah terlanjur dihapus. */
  async remove(keys: string[]): Promise<void> {
    for (const key of keys) {
      await rm(resolve(this.root, key), { force: true }).catch((error: unknown) =>
        this.logger.warn(`Gagal menghapus ${key}: ${String(error)}`),
      );
    }
  }
}
