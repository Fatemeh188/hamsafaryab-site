import type { Env } from "../../lib/env";

export interface SmsProvider {
  /** کد OTP را به شماره‌ی E.164 می‌فرستد. در خطا SmsError پرتاب می‌کند (بدون کد/شماره در پیام). */
  sendOtp(phoneE164: string, code: string): Promise<void>;
}

export class SmsError extends Error {
  constructor(message = "ارسال پیامک ناموفق بود") {
    super(message);
    this.name = "SmsError";
  }
}

/** فقط local/test — پیام‌ها در حافظه می‌مانند و هیچ‌جا ارسال نمی‌شوند. */
export class MockSmsProvider implements SmsProvider {
  readonly outbox: Array<{ phone: string; code: string }> = [];
  failNext = false;
  async sendOtp(phone: string, code: string): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new SmsError();
    }
    this.outbox.push({ phone, code });
    if (this.outbox.length > 50) this.outbox.shift();
  }
}

type FetchLike = (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/**
 * کاوه‌نگار — verify/lookup (الگوی تأییدیه). ⚠️ تأییدنشده با سرویس واقعی؛ پیش از پایلوت با کلید سندباکس آزمایش شود.
 * مستندات: https://kavenegar.com/rest.html  (receptor = شماره‌ی ملی ۰۹…، token = کد، template = نام الگو)
 */
export class KavenegarSmsProvider implements SmsProvider {
  constructor(
    private readonly apiKey: string,
    private readonly template: string,
    private readonly fetchImpl: FetchLike = fetch as unknown as FetchLike,
  ) {}

  async sendOtp(phoneE164: string, code: string): Promise<void> {
    const receptor = "0" + phoneE164.replace(/^\+98/, "");
    const url =
      `https://api.kavenegar.com/v1/${encodeURIComponent(this.apiKey)}/verify/lookup.json` +
      `?receptor=${encodeURIComponent(receptor)}&token=${encodeURIComponent(code)}&template=${encodeURIComponent(this.template)}`;
    let status: number | undefined;
    try {
      const res = await this.fetchImpl(url);
      const body = (await res.json()) as { return?: { status?: number } };
      status = body.return?.status;
    } catch {
      throw new SmsError();
    }
    if (status !== 200) throw new SmsError();
  }
}

export function createSmsProvider(env: Env): SmsProvider {
  if (env.smsProvider === "mock") {
    if (!env.mockSmsEnabled) throw new Error("SMS ماک در این محیط مجاز نیست");
    return new MockSmsProvider();
  }
  if (env.smsProvider === "kavenegar") {
    if (!env.smsApiKey || !env.smsTemplate) throw new Error("SMS_API_KEY و SMS_TEMPLATE برای kavenegar لازم است");
    return new KavenegarSmsProvider(env.smsApiKey, env.smsTemplate);
  }
  throw new Error(`ارائه‌دهنده‌ی پیامک ناشناخته: ${env.smsProvider}`);
}
