/*
 Simple multi-user OTP concurrency smoke test (registration OTP)
 - Sends registration OTP for two unique users concurrently
 - Verifies both return success and distinct sessionIds
 - Useful to validate per-identifier rate limiting and session isolation

 Usage:
   npm run test:otp-multi

 Configure base URL via BASE_URL env var (default: http://localhost:3000)
*/

import http from 'http';
import https from 'https';
import { URL } from 'url';

type SendRegResult = { ok: boolean; sessionId?: string; message?: string };

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

function postJson<T>(endpoint: string, body: any): Promise<T> {
  return new Promise((resolve, reject) => {
    try {
      const url = new URL(endpoint);
      const isHttps = url.protocol === 'https:';
      const data = Buffer.from(JSON.stringify(body));

      const options: http.RequestOptions = {
        method: 'POST',
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: url.pathname + (url.search || ''),
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': data.length,
        },
      };

      const req = (isHttps ? https : http).request(options, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (d) => chunks.push(d));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            const json = JSON.parse(raw);
            resolve(json as T);
          } catch (e) {
            reject(new Error(`Invalid JSON response: ${raw}`));
          }
        });
      });

      req.on('error', (err) => reject(err));
      req.write(data);
      req.end();
    } catch (err) {
      reject(err);
    }
  });
}

async function sendRegistrationOTP(email: string, phone: string): Promise<SendRegResult> {
  try {
    const endpoint = `${BASE_URL}/api/otp/send-registration-otp`;
    const payload = {
      phoneNumber: phone,
      email,
      firstName: 'Test',
      lastName: 'User',
      password: 'Test@1234',
    };

    const res: any = await postJson(endpoint, payload);
    return {
      ok: Boolean(res?.success),
      sessionId: res?.sessionId,
      message: res?.message,
    };
  } catch (e: any) {
    return { ok: false, message: e?.message || String(e) };
  }
}

function rand(n = 6) {
  const d = '0123456789';
  let s = '';
  for (let i = 0; i < n; i++) s += d[Math.floor(Math.random() * d.length)];
  return s;
}

async function main() {
  const emailA = `userA_${Date.now()}_${rand()}@example.com`;
  const emailB = `userB_${Date.now()}_${rand()}@example.com`;
  const phoneA = `+1${Math.floor(2000000000 + Math.random() * 10000000)}`; // naive unique US-like number
  const phoneB = `+1${Math.floor(2000000000 + Math.random() * 10000000)}`;

  console.log('BASE_URL:', BASE_URL);
  console.log('Testing with:');
  console.log('  A:', emailA, phoneA);
  console.log('  B:', emailB, phoneB);

  const [a, b] = await Promise.all([
    sendRegistrationOTP(emailA, phoneA),
    sendRegistrationOTP(emailB, phoneB),
  ]);

  console.log('A result:', a);
  console.log('B result:', b);

  const ok = a.ok && b.ok && a.sessionId && b.sessionId && a.sessionId !== b.sessionId;
  if (!ok) {
    console.error('FAIL: Expected both OTP sends to succeed with distinct sessionIds');
    process.exit(1);
  }

  console.log('PASS: Both OTP sends succeeded with distinct sessionIds');
  console.log('Next: Copy OTP codes from backend console (dev) and verify via /api/otp/verify-otp using the sessionIds above.');
}

main().catch((e) => {
  console.error('Test errored:', e);
  process.exit(1);
});
