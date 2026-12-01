import type { GatewayInitInput, GatewayInitResult, GatewayVerifyResult } from './payment.types.ts';

function getBkashEnvironment(): 'sandbox' | 'live' {
  const env = (process.env.PAYMENT_ENVIRONMENT || 'sandbox').trim().toLowerCase();
  return env === 'live' || env === 'production' ? 'live' : 'sandbox';
}

function getBkashBaseUrl(): string {
  return getBkashEnvironment() === 'live'
    ? 'https://tokenized.pay.bka.sh/v1.2.0-beta'
    : 'https://tokenized.sandbox.bka.sh/v1.2.0-beta';
}

export function getBkashConfig(): {
  configured: boolean;
  appKey: string;
  appSecret: string;
  username: string;
  password: string;
  environment: 'sandbox' | 'live';
  missingEnvVars: string[];
} {
  const appKey = process.env.BKASH_APP_KEY?.trim() || '';
  const appSecret = process.env.BKASH_APP_SECRET?.trim() || '';
  const username = process.env.BKASH_USERNAME?.trim() || '';
  const password = process.env.BKASH_PASSWORD?.trim() || '';

  const missingEnvVars: string[] = [];
  if (!appKey) missingEnvVars.push('BKASH_APP_KEY');
  if (!appSecret) missingEnvVars.push('BKASH_APP_SECRET');
  if (!username) missingEnvVars.push('BKASH_USERNAME');
  if (!password) missingEnvVars.push('BKASH_PASSWORD');

  return {
    configured: missingEnvVars.length === 0,
    appKey,
    appSecret,
    username,
    password,
    environment: getBkashEnvironment(),
    missingEnvVars,
  };
}

async function grantBkashToken(): Promise<string> {
  const cfg = getBkashConfig();
  if (!cfg.configured) {
    throw new Error(`bKash credentials missing (${cfg.missingEnvVars.join(', ')}).`);
  }

  const response = await fetch(`${getBkashBaseUrl()}/tokenized/checkout/token/grant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      username: cfg.username,
      password: cfg.password,
    },
    body: JSON.stringify({
      app_key: cfg.appKey,
      app_secret: cfg.appSecret,
    }),
    signal: AbortSignal.timeout(15000),
  });

  const data = (await response.json().catch(() => ({}))) as {
    id_token?: string;
    statusMessage?: string;
  };

  if (!response.ok || !data.id_token) {
    throw new Error(data.statusMessage || `bKash token grant failed (HTTP ${response.status}).`);
  }

  return data.id_token;
}

export async function initiateBkashPayment(input: GatewayInitInput): Promise<GatewayInitResult> {
  const cfg = getBkashConfig();
  const idToken = await grantBkashToken();

  const response = await fetch(`${getBkashBaseUrl()}/tokenized/checkout/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: idToken,
      'X-APP-Key': cfg.appKey,
    },
    body: JSON.stringify({
      mode: '0011',
      payerReference: input.customerPhone || input.customerEmail,
      callbackURL: input.bkashCallbackUrl,
      amount: input.amount.toFixed(2),
      currency: 'BDT',
      intent: 'sale',
      merchantInvoiceNumber: input.tranId,
    }),
    signal: AbortSignal.timeout(15000),
  });

  const data = (await response.json().catch(() => ({}))) as {
    paymentID?: string;
    bkashURL?: string;
    statusMessage?: string;
  };

  if (!response.ok || !data.paymentID || !data.bkashURL) {
    throw new Error(data.statusMessage || `bKash payment creation failed (HTTP ${response.status}).`);
  }

  return {
    gatewayProvider: 'BKASH_DIRECT',
    redirectUrl: data.bkashURL,
    gatewayTranId: data.paymentID,
    expiresAtIso: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  };
}

export async function executeOrQueryBkashPayment(params: {
  paymentId: string;
  expectedTranId: string;
}): Promise<GatewayVerifyResult> {
  const cfg = getBkashConfig();
  const idToken = await grantBkashToken();

  const execRes = await fetch(`${getBkashBaseUrl()}/tokenized/checkout/execute`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: idToken,
      'X-APP-Key': cfg.appKey,
    },
    body: JSON.stringify({ paymentID: params.paymentId }),
    signal: AbortSignal.timeout(15000),
  });

  let data = (await execRes.json().catch(() => ({}))) as Record<string, any>;

  // If execute timed out or returned ambiguous status, query official payment status endpoint
  if (!execRes.ok || !data.transactionStatus) {
    const queryRes = await fetch(`${getBkashBaseUrl()}/tokenized/checkout/payment/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: idToken,
        'X-APP-Key': cfg.appKey,
      },
      body: JSON.stringify({ paymentID: params.paymentId }),
      signal: AbortSignal.timeout(15000),
    });
    const queryData = (await queryRes.json().catch(() => ({}))) as Record<string, any>;
    if (queryRes.ok && queryData.transactionStatus) {
      data = queryData;
    }
  }

  const completed = String(data.transactionStatus || '') === 'Completed';
  return {
    verified: completed,
    status: completed ? 'PAID' : 'FAILED',
    tranId: String(data.merchantInvoiceNumber || params.expectedTranId),
    amount: Number(data.amount || 0),
    currency: String(data.currency || 'BDT').toUpperCase(),
    gatewayValId: params.paymentId,
    gatewayTranId: data.trxID ? String(data.trxID) : params.paymentId,
    cardType: 'bKash',
    cardIssuer: 'bKash',
    bankTranId: data.trxID ? String(data.trxID) : null,
    failureReason: completed ? null : String(data.statusMessage || 'bKash transaction not completed.'),
    rawPayload: data,
  };
}
