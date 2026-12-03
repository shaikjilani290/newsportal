import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
}

@Injectable()
export class RazorpayClient {
  private readonly logger = new Logger(RazorpayClient.name);

  constructor(private readonly config: AppConfigService) {}

  get mode(): 'test' | 'live' | 'mock' {
    return this.config.value.RAZORPAY_MODE;
  }

  get keyId(): string {
    return this.config.value.RAZORPAY_KEY_ID;
  }

  /** Mock mode is used for local acceptance when no live credentials exist. */
  get isMock(): boolean {
    const keyId = this.config.value.RAZORPAY_KEY_ID;
    return this.mode === 'mock' || !keyId || keyId.includes('placeholder');
  }

  async createOrder(input: { amount: number; currency: string; receipt: string; notes: Record<string, string> }): Promise<RazorpayOrder> {
    if (this.isMock) {
      return { id: 'order_mock_' + input.receipt, amount: input.amount, currency: input.currency, status: 'created' };
    }
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { ...this.authHeaders(), 'content-type': 'application/json' },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(15000),
    });
    const body = await response.json() as RazorpayOrder & { error?: { description?: string } };
    if (!response.ok) {
      this.logger.error('Razorpay order failed: ' + (body.error?.description ?? response.status));
      throw new Error('Payment provider rejected the order');
    }
    return body;
  }

  async fetchPayment(paymentId: string): Promise<{ id: string; order_id: string; amount: number; status: string; method?: string }> {
    const response = await fetch('https://api.razorpay.com/v1/payments/' + encodeURIComponent(paymentId), {
      headers: this.authHeaders(), signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Unable to fetch payment from provider');
    return response.json() as Promise<{ id: string; order_id: string; amount: number; status: string; method?: string }>;
  }

  private authHeaders(): Record<string, string> {
    const token = Buffer.from(this.config.value.RAZORPAY_KEY_ID + ':' + this.config.value.RAZORPAY_KEY_SECRET, 'utf8').toString('base64');
    return { authorization: 'Basic ' + token };
  }
}
