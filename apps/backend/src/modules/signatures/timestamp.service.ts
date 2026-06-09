import crypto from 'crypto';
import https from 'https';
import http from 'http';
import { logger } from '../../common/utils/logger';

// ============================================================
// RFC 3161 Timestamp Service
// Phase 2: If TSA_URL env is set, calls real TSA server.
// Otherwise generates a local HMAC-SHA256 timestamp token
// that acts as a tamper-evident audit record.
//
// Phase 3 upgrade: configure TSA_URL to point to a
// production RFC 3161 TSA (e.g. FreeTSA, DigiCert, Sectigo).
// ============================================================

const TSA_URL = process.env.TSA_URL;
const TSA_SECRET = process.env.TSA_HMAC_SECRET ?? 'local-timestamp-secret-change-in-prod';

export interface TimestampResult {
  token:  string;      // Base64 encoded token (RFC 3161 or local HMAC)
  source: string;      // TSA_URL or 'LOCAL'
  time:   Date;
}

class TimestampService {

  // ── Get timestamp token for a document hash ─────────────────────
  async getToken(documentHash: string): Promise<TimestampResult> {
    const time = new Date();

    if (TSA_URL) {
      try {
        const token = await this.callTsa(documentHash, TSA_URL);
        return { token, source: TSA_URL, time };
      } catch (err) {
        logger.warn('TSA call failed — falling back to local HMAC timestamp', { err, tsaUrl: TSA_URL });
      }
    }

    // Local HMAC timestamp token (Phase 2 stub)
    return {
      token:  this.buildLocalToken(documentHash, time),
      source: 'LOCAL',
      time,
    };
  }

  // ── Build local HMAC-SHA256 timestamp token ─────────────────────
  private buildLocalToken(hash: string, time: Date): string {
    const payload = JSON.stringify({
      v:    1,
      hash,
      time: time.toISOString(),
      alg:  'SHA256',
    });
    const hmac = crypto
      .createHmac('sha256', TSA_SECRET)
      .update(payload)
      .digest('hex');

    return Buffer.from(JSON.stringify({ payload, hmac })).toString('base64');
  }

  // ── Verify local HMAC token ──────────────────────────────────────
  verifyLocalToken(token: string, expectedHash: string): boolean {
    try {
      const { payload, hmac } = JSON.parse(Buffer.from(token, 'base64').toString());
      const expectedHmac = crypto
        .createHmac('sha256', TSA_SECRET)
        .update(payload)
        .digest('hex');

      if (!crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(expectedHmac))) return false;

      const data = JSON.parse(payload);
      return data.hash === expectedHash;
    } catch {
      return false;
    }
  }

  // ── Call real RFC 3161 TSA ───────────────────────────────────────
  private callTsa(hash: string, tsaUrl: string): Promise<string> {
    // Build a minimal RFC 3161 TimeStampRequest (DER-encoded)
    // For Phase 2 simplicity we use a minimal binary TSQ
    // Phase 3: use a proper ASN.1 TSQ library
    const hashBuf = Buffer.from(hash, 'hex');

    // Minimal RFC 3161 TSQ: SEQUENCE { INTEGER 1, MessageImprint, BOOLEAN true }
    // Using a pre-built minimal DER for SHA-256 hash
    const tsqHex =
      '3037' +              // SEQUENCE
      '0201' + '01' +       // version INTEGER 1
      '3013' +              // MessageImprint SEQUENCE
      '300d' +              // AlgorithmIdentifier
      '0609' + '608648016503040201' + // SHA-256 OID
      '0500' +              // NULL
      '0420' + hashBuf.toString('hex') +  // hashMessage OCTET STRING
      '0101ff';             // certReq BOOLEAN TRUE

    const tsqBuf = Buffer.from(tsqHex, 'hex');

    return new Promise((resolve, reject) => {
      const url    = new URL(tsaUrl);
      const proto  = url.protocol === 'https:' ? https : http;
      const req    = proto.request({
        hostname: url.hostname,
        port:     url.port || (url.protocol === 'https:' ? 443 : 80),
        path:     url.pathname,
        method:   'POST',
        headers:  {
          'Content-Type':   'application/timestamp-query',
          'Content-Length': String(tsqBuf.length),
        },
        timeout: 8000,
      }, res => {
        const chunks: Buffer[] = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          if (res.statusCode !== 200) {
            reject(new Error(`TSA returned ${res.statusCode}`));
          } else {
            resolve(Buffer.concat(chunks).toString('base64'));
          }
        });
      });
      req.on('error',   reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('TSA timeout')); });
      req.write(tsqBuf);
      req.end();
    });
  }
}

export const timestampService = new TimestampService();
