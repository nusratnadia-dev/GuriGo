import type { PaymentGatewayProvider, PaymentMethod, PaymentStatus } from '../../../shared/types.ts';

export interface PaymentMethodAvailability {
  method: PaymentMethod;
  label: string;
  subtitle: string;
  configured: boolean;
  provider: PaymentGatewayProvider | null;
  environment: 'sandbox' | 'live';
  missingEnvVars: string[];
}

export interface GatewayInitInput {
  tranId: string;
  amount: number;
  currency: 'BDT';
  paymentMethod: PaymentMethod;
  productName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerCity: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
  bkashCallbackUrl: string;
  nagadCallbackUrl: string;
}

export interface GatewayInitResult {
  gatewayProvider: PaymentGatewayProvider;
  redirectUrl: string;
  gatewaySessionKey?: string | null;
  gatewayTranId?: string | null;
  expiresAtIso: string;
}

export interface GatewayVerifyResult {
  verified: boolean;
  status: PaymentStatus;
  tranId: string;
  amount: number;
  currency: string;
  gatewayValId?: string | null;
  gatewayTranId?: string | null;
  cardType?: string | null;
  cardIssuer?: string | null;
  bankTranId?: string | null;
  failureReason?: string | null;
  rawPayload?: Record<string, unknown>;
}
