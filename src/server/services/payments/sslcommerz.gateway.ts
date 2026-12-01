import type { PaymentMethod } from '../../../shared/types.ts';
import type { GatewayInitInput, GatewayInitResult, GatewayVerifyResult } from './payment.types.ts';

function getSslcommerzEnvironment(): 'sandbox' | 'live' {
  const env = (process.env.PAYMENT_ENVIRONMENT || 'sandbox').trim().toLowerCase();
  return env === 'live' || env === 'production' ? 'live' : 'sandbox';
}

function getSslcommerzBaseUrl(): string {
  return getSslcommerzEnvironment() === 'live'
    ? 'https://securepay.sslcommerz.com'
    : 'https://sandbox.sslcommerz.com';
}

export function getSslcommerzConfig(): {
  configured: boolean;
  storeId: string;
  storePassword: string;
  environment: 'sandbox' | 'live';
  missingEnvVars: string[];
} {
  const storeId = process.env.SSLCOMMERZ_STORE_ID?.trim() || '';
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD?.trim() || '';
  const missingEnvVars: string[] = [];
  if (!storeId) missingEnvVars.push('SSLCOMMERZ_STORE_ID');
  if (!storePassword) missingEnvVars.push('SSLCOMMERZ_STORE_PASSWORD');

  return {
    configured: missingEnvVars.length === 0,
    storeId,
    storePassword,
    environment: getSslcommerzEnvironment(),
    missingEnvVars,
  };
}

function resolveMultiCardChannel(method: PaymentMethod): string {
  if (method === 'BKASH') return 'bkash';
  if (method === 'NAGAD') return 'nagad';
  return 'visacard,mastercard';
}

export async function initiateSslcommerzPayment(input: GatewayInitInput): Promise<GatewayInitResult> {
  const cfg = getSslcommerzConfig();
  if (!cfg.configured) {
    throw new Error(`SSLCOMMERZ is not configured (${cfg.missingEnvVars.join(', ')} missing).`);
  }

  const form = new URLSearchParams({
    store_id: cfg.storeId,
    store_passwd: cfg.storePassword,
    total_amount: input.amount.toFixed(2),
    currency: input.currency,
    tran_id: input.tranId,
    success_url: input.successUrl,
    fail_url: input.failUrl,
    cancel_url: input.cancelUrl,
    ipn_url: input.ipnUrl,
    multi_card_name: resolveMultiCardChannel(input.paymentMethod),
    cus_name: input.customerName || 'GhuriGo Traveler',
    cus_email: input.customerEmail,
    cus_add1: input.customerCity || 'Dhaka',
    cus_city: input.customerCity || 'Dhaka',
    cus_postcode: '1205',
    cus_country: 'Bangladesh',
    cus_phone: input.customerPhone || '01700000000',
    shipping_method: 'NO',
    num_of_item: '1',
    product_name: input.productName.slice(0, 250),
    product_category: 'Domestic Travel',
    product_profile: 'general',
  });

  const response = await fetch(`${getSslcommerzBaseUrl()}/gwprocess/v4/api.php`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: form.toString(),
    signal: AbortSignal.timeout(15000),
  });

  const data = (await response.json().catch(() => ({}))) as {
    status?: string;
    failedreason?: string;
    sessionkey?: string;
    GatewayPageURL?: string;
  };

  if (!response.ok || data.status !== 'SUCCESS' || !data.GatewayPageURL) {
    throw new Error(data.failedreason || `SSLCOMMERZ session initialization failed (HTTP ${response.status}).`);
  }

  return {
    gatewayProvider: 'SSLCOMMERZ',
    redirectUrl: data.GatewayPageURL,
    gatewaySessionKey: data.sessionkey || null,
    expiresAtIso: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  };
}

export async function validateSslcommerzPayment(params: {
  valId: string;
  expectedTranId: string;
}): Promise<GatewayVerifyResult> {
  const cfg = getSslcommerzConfig();
  if (!cfg.configured) {
    throw new Error('SSLCOMMERZ credentials are not configured.');
  }

  const query = new URLSearchParams({
    val_id: params.valId,
    store_id: cfg.storeId,
    store_passwd: cfg.storePassword,
    v: '1',
    format: 'json',
  });

  const response = await fetch(
    `${getSslcommerzBaseUrl()}/validator/api/validationserverAPI.php?${query.toString()}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    }
  );

  const data = (await response.json().catch(() => ({}))) as Record<string, any>;
  if (!response.ok) {
    return {
      verified: false,
      status: 'FAILED',
      tranId: params.expectedTranId,
      amount: 0,
      currency: 'BDT',
      failureReason: `SSLCOMMERZ validation HTTP ${response.status}.`,
      rawPayload: data,
    };
  }

  const gatewayStatus = String(data.status || '').toUpperCase();
  const isValid = gatewayStatus === 'VALID' || gatewayStatus === 'VALIDATED';
  const amount = Number(data.amount || 0);
  const currency = String(data.currency || 'BDT').toUpperCase();
  const tranId = String(data.tran_id || params.expectedTranId);

  return {
    verified: isValid,
    status: isValid ? 'PAID' : 'FAILED',
    tranId,
    amount,
    currency,
    gatewayValId: data.val_id ? String(data.val_id) : params.valId,
    gatewayTranId: data.bank_tran_id ? String(data.bank_tran_id) : null,
    cardType: data.card_type ? String(data.card_type) : null,
    cardIssuer: data.card_issuer ? String(data.card_issuer) : null,
    bankTranId: data.bank_tran_id ? String(data.bank_tran_id) : null,
    failureReason: isValid ? null : `Gateway validation returned status: ${gatewayStatus || 'UNKNOWN'}`,
    rawPayload: data,
  };
}
