import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { logger } from '../../../common/utils/logger';

// ============================================================
// Storage Service — Local Disk Adapter
// Swap this implementation for MinIO/S3 without changing callers
// ============================================================

const UPLOAD_ROOT = process.env.UPLOAD_DIR ?? path.resolve(process.cwd(), 'uploads');

// Ensure upload root exists at startup
if (!fs.existsSync(UPLOAD_ROOT)) {
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
}

class StorageService {

  // ── Upload a buffer, return the storage key (relative path) ───
  async upload(
    buffer:   Buffer,
    key:      string,   // e.g. "tenants/sg/docs/2024/01/abc123.pdf"
    _mimeType?: string,
  ): Promise<string> {
    const fullPath = path.join(UPLOAD_ROOT, key);
    const dir      = path.dirname(fullPath);

    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    fs.writeFileSync(fullPath, buffer);
    logger.debug('File stored', { key, bytes: buffer.length });
    return key;
  }

  // ── Get a readable stream for a stored file ───────────────────
  getStream(key: string): Readable {
    const fullPath = path.join(UPLOAD_ROOT, key);
    if (!fs.existsSync(fullPath)) {
      throw Object.assign(new Error(`File not found: ${key}`), { statusCode: 404, code: 'FILE_NOT_FOUND' });
    }
    return fs.createReadStream(fullPath);
  }

  // ── Get buffer (for small files / PDF generation) ─────────────
  async getBuffer(key: string): Promise<Buffer> {
    const fullPath = path.join(UPLOAD_ROOT, key);
    if (!fs.existsSync(fullPath)) {
      throw Object.assign(new Error(`File not found: ${key}`), { statusCode: 404, code: 'FILE_NOT_FOUND' });
    }
    return fs.readFileSync(fullPath);
  }

  // ── Delete a stored file ──────────────────────────────────────
  async delete(key: string): Promise<void> {
    const fullPath = path.join(UPLOAD_ROOT, key);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      logger.debug('File deleted', { key });
    }
  }

  // ── Generate a signed URL (local: just returns the API download URL) ─
  getSignedUrl(key: string, _expiresInSeconds = 3600): string {
    // In production, replace with MinIO presigned URL or S3 presigned URL
    const API_BASE = process.env.API_BASE_URL ?? 'http://localhost:4000';
    return `${API_BASE}/api/v1/documents/file/${encodeURIComponent(key)}`;
  }

  // ── Build a storage key from tenant + date + filename ─────────
  buildKey(tenantCode: string, originalName: string, prefix = 'docs'): string {
    const now  = new Date();
    const year = now.getFullYear();
    const mon  = String(now.getMonth() + 1).padStart(2, '0');
    const ext  = path.extname(originalName).toLowerCase();
    const uid  = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return `tenants/${tenantCode}/${prefix}/${year}/${mon}/${uid}${ext}`;
  }
}

export const storageService = new StorageService();
