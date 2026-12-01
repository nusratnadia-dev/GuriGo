import crypto from 'crypto';
import type { GatewayInitInput, GatewayInitResult, GatewayVerifyResult } from './payment.types.ts';

function getNagadEnvironment(): 'sandbox' | 'live' {
  const env = (process.env.PAYMENT_ENVIRONMENT || 'sandbox').trim().toLowerCase();
  return env === 'live' || env === 'production' ? 'live' : 'sandbox';
}

function getNagadBaseUrl(): string {
  if (process.env.NAGAD_BASE_URL?.trim()) {
    return process.env.NAGAD_BASE_URL.trim().replace(/\/$/, '');
  }
  return getNagadEnvironment() === 'live'
    ? 'https://api.mynagad.com/api/dfs'
    : 'http://sandbox.mynagad.com:10060/remote-payment-gateway-1.0/api/dfs';
}

function formatPemKey(raw: string, type: 'PRIVATE KEY' | 'PUBLIC KEY'): string {
  const trimmed = raw.trim().replace(/\\n/g, '\n');
  if (trimmed.includes('BEGIN ')) return trimmed;
  return `-----BEGIN ${type}-----\n${trimmed}\n-----END ${type}-----`;
}

export function getNagadConfig(): {
  configured: boolean;
  merchantId: string;
  privateKey: string;
  pgPublicKey: string;
  environment: 'sandbox' | 'live';
  missingEnvVars: string[];
} {
  const merchantId = process.env.NAGAD_MERCHANT_ID?.trim() || '';
  const privateKey = process.env.NAGAD_MERCHANT_PRIVATE_KEY?.trim() || '';
  const pgPublicKey = process.env.NAGAD_PG_PUBLIC_KEY?.trim() || '';

  const missingEnvVars: string[] = [];
  if (!merchantId) missingEnvVars.push('NAGAD_MERCHANT_ID');
  if (!privateKey) missingEnvVars.push('NAGAD_MERCHANT_PRIVATE_KEY');
  if (!pgPublicKey) missingEnvVars.push('NAGAD_PG_PUBLIC_KEY');

  return {
    configured: missingEnvVars.length === 0,
    merchantId,
    privateKey,
    pgPublicKey,
    environment: getNagadEnvironment(),
    missingEnvVars,
  };
}

function nagadEncryptWithPublicKey(payload: Record<string, unknown>, pgPublicKey: string): string {
  const pem = formatPemKey(pgPublicKey, 'PUBLIC KEY');
  const encrypted = crypto.publicEncrypt(
    {
      key: pem,
      padding: crypto.constants.RSA_PKCS1_PADDING,
    },
    Buffer.from(JSON.stringify(payload), 'utf8')
  );
  return encrypted.toString('base64');
}

function nagadDecryptWithPrivateKey(cipherBase64: string, privateKey: string): Record<string, any> {
  const pem = formatPemKey(privateKey, 'PRIVATE KEY');
  const decrypted = crypto.privateDecrypt(
    {
      key: pem,
      padding: crypto.constants.RSA_PKCS1_PADDING,
    },
    Buffer.from(cipherBase64, 'base64')
  );
  return JSON.parse(decrypted.toString('utf8')) as Record<string, any>;
}

function nagadSignPayload(payload: Record<string, unknown>, privateKey: string): string {
  const pem = formatPemKey(privateKey, 'PRIVATE KEY');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(JSON.stringify(payload), 'utf8');
  return signer.sign(pem, 'base64');
}

function nagadDateTimeStamp(): string {
  const now = new Date();
  const dhaka = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  return dhaka.toISOString().replace(/[-:T]/g, '').slice(0, 14);
}

export async function initiateNagadPayment(input: GatewayInitInput): Promise<GatewayInitResult> {
  const cfg = getNagadConfig();
  if (!cfg.configured) {
    throw new Error(`Nagad credentials missing (${cfg.missingEnvVars.join(', ')}).`);
  }

  const orderId = input.tranId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20);
  const dateTime = nagadDateTimeStamp();
  const challenge = crypto.randomBytes(16).toString('hex');

  const initSensitive = {
    merchantId: cfg.merchantId,
    datetime: dateTime,
    orderId,
    challenge,
  };

  const initRes = await fetch(
    `${getNagadBaseUrl()}/check-out/initialize/${encodeURIComponent(cfg.merchantId)}/${encodeURIComponent(orderId)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-KM-Api-Version': 'v-0.2.0',
        'X-KM-IP-V4': '127.0.0.1',
        'X-KM-Client-Type': 'PC_WEB',
      },
      body: JSON.stringify({
        dateTime,
        sensitiveData: nagadEncryptWithPublicKey(initSensitive, cfg.pgPublicKey),
        signature: nagadSignPayload(initSensitive, cfg.privateKey),
      }),
      signal: AbortSignal.timeout(15000),
    }
  );

  const initData = (await initRes.json().catch(() => ({}))) as {
    sensitiveData?: string;
    message?: string;
  };
  if (!initRes.ok || !initData.sensitiveData) {
    throw new Error(initData.message || `Nagad initialization failed (HTTP ${initRes.status}).`);
  }

  const decryptedInit = nagadDecryptWithPrivateKey(initData.sensitiveData, cfg.privateKey);
  const paymentReferenceId = String(decryptedInit.paymentReferenceId || '');
  const challengeResp = String(decryptedInit.challenge || challenge);

  if (!paymentReferenceId) {
    throw new Error('Nagad initialization did not return a paymentReferenceId.');
  }

  const completeSensitive = {
    merchantId: cfg.merchantId,
    orderId,
    currencyCode: '050',
    amount: input.amount.toFixed(2),
    challenge: challengeResp,
  };

  const completeRes = await fetch(
    `${getNagadBaseUrl()}/check-out/complete/${encodeURIComponent(paymentReferenceId)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-KM-Api-Version': 'v-0.2.0',
        'X-KM-IP-V4': '127.0.0.1',
        'X-KM-Client-Type': 'PC_WEB',
      },
      body: JSON.stringify({
        sensitiveData: nagadEncryptWithPublicKey(completeSensitive, cfg.pgPublicKey),
        signature: nagadSignPayload(completeSensitive, cfg.privateKey),
        merchantCallbackURL: input.nagadCallbackUrl,
      }),
      signal: AbortSignal.timeout(15000),
    }
  );

  const completeData = (await completeRes.json().catch(() => ({}))) as {
    callBackUrl?: string;
    status?: string;
    message?: string;
  };

  if (!completeRes.ok || !completeData.callBackUrl) {
    throw new Error(completeData.message || `Nagad checkout completion failed (HTTP ${completeRes.status}).`);
  }

  return {
    gatewayProvider: 'NAGAD_DIRECT',
    redirectUrl: completeData.callBackUrl,
    gatewayTranId: paymentReferenceId,
    expiresAtIso: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  };
}

export async function verifyNagadPayment(params: {
  paymentRefId: string;
  expectedTranId: string;
}): Promise<GatewayVerifyResult> {
  const response = await fetch(
    `${getNagadBaseUrl()}/verify/payment/${encodeURIComponent(params.paymentRefId)}`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-KM-Api-Version': 'v-0.2.0',
        'X-KM-IP-V4': '127.0.0.1',
        'X-KM-Client-Type': 'PC_WEB',
      },
      signal: AbortSignal.timeout(15000),
    }
  );

  const data = (await response.json().catch(() => ({}))) as Record<string, any>;
  const ok = response.ok && String(data.status || '').toLowerCase() === 'success';
  return {
    verified: ok,
    status: ok ? 'PAID' : 'FAILED',
    tranId: params.expectedTranId,
    amount: Number(data.amount || 0),
    currency: 'BDT',
    gatewayValId: params.paymentRefId,
    gatewayTranId: data.issuerPaymentRefNo ? String(data.issuerPaymentRefNo) : params.paymentRefId,
    cardType: 'Nagad',
    cardIssuer: 'Nagad',
    bankTranId: data.issuerPaymentRefNo ? String(data.issuerPaymentRefNo) : null,
    failureReason: ok ? null : String(data.message || `Nagad status: ${data.status || 'FAILED'}`),
    rawPayload: data,
  };
}
