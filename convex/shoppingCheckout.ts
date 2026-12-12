import {
  buildDirectCheckoutUrl,
  computeHmacSha256Hex,
  type OrderExecutor,
  type OrderStatus,
  type ShippingAddress,
  validateRetailerUrl,
} from "./shoppingHelpers";

const CHECKOUT_TIMEOUT_MS = 18_000;

export interface CheckoutExecutionEnv {
  PURCHASE_EXECUTOR_WEBHOOK_URL?: string;
  PURCHASE_EXECUTOR_API_KEY?: string;
  ZINC_API_KEY?: string;
  ZINC_RETAILER_CREDENTIALS_JSON?: string;
  SITE_URL?: string;
}

export interface CheckoutExecutionInput {
  orderId: string;
  idempotencyKey: string;
  userId: string;
  productName: string;
  merchantName: string;
  merchantDomain: string;
  productUrl: string;
  checkoutUrl?: string;
  asin?: string;
  quantity: number;
  unitPrice: number;
  shippingCost: number;
  totalAmount: number;
  currency: string;
  triggerReason: string;
  shippingAddress?: ShippingAddress;
  dryRun: boolean;
}

export interface CheckoutExecutionResult {
  executor: OrderExecutor;
  status: OrderStatus;
  checkoutUrl: string;
  externalOrderId?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  failureReason?: string;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = CHECKOUT_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Executes a purchase against the highest-priority configured real checkout backend:
 * 1. Dry-run simulator (when `dryRun: true`) — validates full pipeline without spending money.
 * 2. Signed Checkout Executor Webhook (`PURCHASE_EXECUTOR_WEBHOOK_URL`) — supports any
 *    automated purchasing backend / Rye / Playwright checkout worker / ERP fulfillment API.
 * 3. Zinc API (`ZINC_API_KEY`) — real programmatic Amazon ordering when offer has an ASIN.
 * 4. Direct Checkout Handoff — if no live executor env var is configured, never fakes an order;
 *    returns `awaiting_checkout_provider` with a ready-to-open checkout/add-to-cart link.
 */
export async function executePurchaseOrder(
  envCfg: CheckoutExecutionEnv,
  input: CheckoutExecutionInput,
): Promise<CheckoutExecutionResult> {
  const checkoutUrl = buildDirectCheckoutUrl({
    productUrl: input.productUrl,
    checkoutUrl: input.checkoutUrl,
    asin: input.asin,
    merchantDomain: input.merchantDomain,
    quantity: input.quantity,
  });

  if (input.dryRun) {
    return {
      executor: "dry_run_simulator",
      status: "dry_run_completed",
      checkoutUrl,
      externalOrderId: `dryrun_${input.idempotencyKey.slice(-16)}`,
    };
  }

  // 1. Generic signed Purchase Executor Webhook (works for any merchant / custom checkout agent)
  const webhookUrl = envCfg.PURCHASE_EXECUTOR_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    const validated = validateRetailerUrl(webhookUrl);
    if (!validated.ok) {
      return {
        executor: "purchase_webhook",
        status: "failed",
        checkoutUrl,
        failureReason: `Invalid PURCHASE_EXECUTOR_WEBHOOK_URL: ${validated.reason}`,
      };
    }

    const callbackUrl = envCfg.SITE_URL
      ? `${envCfg.SITE_URL.replace(/\/$/, "")}/api/shopping/orders/webhook`
      : undefined;

    const payloadObj = {
      orderId: input.orderId,
      idempotencyKey: input.idempotencyKey,
      userId: input.userId,
      product: {
        name: input.productName,
        asin: input.asin,
        url: input.productUrl,
        checkoutUrl,
      },
      merchant: {
        name: input.merchantName,
        domain: input.merchantDomain,
      },
      pricing: {
        quantity: input.quantity,
        unitPrice: input.unitPrice,
        shippingCost: input.shippingCost,
        maxAuthorizedTotal: input.totalAmount,
        currency: input.currency,
      },
      shippingAddress: input.shippingAddress ?? null,
      triggerReason: input.triggerReason,
      statusCallbackUrl: callbackUrl,
      requestedAt: new Date().toISOString(),
    };

    const bodyText = JSON.stringify(payloadObj);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Idempotency-Key": input.idempotencyKey,
    };

    const apiKey = envCfg.PURCHASE_EXECUTOR_API_KEY?.trim();
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
      headers["X-Doolae-Signature"] = await computeHmacSha256Hex(
        apiKey,
        bodyText,
      );
    }

    try {
      const resp = await fetchWithTimeout(validated.normalizedUrl, {
        method: "POST",
        headers,
        body: bodyText,
      });

      const rawText = await resp.text();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        // Non-JSON response body
      }

      if (!resp.ok) {
        const msg =
          typeof parsed.error === "string"
            ? parsed.error
            : typeof parsed.message === "string"
              ? parsed.message
              : rawText.slice(0, 220) || `HTTP ${resp.status}`;
        return {
          executor: "purchase_webhook",
          status: "failed",
          checkoutUrl,
          failureReason: `Checkout executor rejected order (HTTP ${resp.status}): ${msg}`,
        };
      }

      const externalOrderId =
        typeof parsed.orderId === "string"
          ? parsed.orderId
          : typeof parsed.externalOrderId === "string"
            ? parsed.externalOrderId
            : typeof parsed.id === "string"
              ? parsed.id
              : undefined;

      const remoteStatus =
        typeof parsed.status === "string"
          ? parsed.status.toLowerCase()
          : "ordered";

      const mappedStatus: OrderStatus =
        remoteStatus === "processing" || remoteStatus === "pending"
          ? "processing"
          : remoteStatus === "shipped"
            ? "shipped"
            : remoteStatus === "delivered"
              ? "delivered"
              : remoteStatus === "failed"
                ? "failed"
                : "ordered";

      return {
        executor: "purchase_webhook",
        status: mappedStatus,
        checkoutUrl:
          typeof parsed.checkoutUrl === "string"
            ? parsed.checkoutUrl
            : checkoutUrl,
        externalOrderId,
        trackingNumber:
          typeof parsed.trackingNumber === "string"
            ? parsed.trackingNumber
            : undefined,
        trackingUrl:
          typeof parsed.trackingUrl === "string"
            ? parsed.trackingUrl
            : undefined,
        failureReason:
          mappedStatus === "failed" && typeof parsed.error === "string"
            ? parsed.error
            : undefined,
      };
    } catch (err) {
      return {
        executor: "purchase_webhook",
        status: "failed",
        checkoutUrl,
        failureReason:
          err instanceof Error
            ? `Checkout webhook error: ${err.message}`
            : "Checkout webhook request failed",
      };
    }
  }

  // 2. Zinc API (https://docs.zincapi.com/#create-an-order) for Amazon ASIN offers
  const zincKey = envCfg.ZINC_API_KEY?.trim();
  if (zincKey && input.asin && input.merchantDomain.includes("amazon.")) {
    if (!input.shippingAddress) {
      return {
        executor: "zinc_amazon",
        status: "failed",
        checkoutUrl,
        failureReason:
          "Shipping address is required in Auto-Purchase settings before placing a Zinc Amazon order.",
      };
    }

    const nameParts = input.shippingAddress.fullName.trim().split(/\s+/);
    const firstName = nameParts[0] || "Customer";
    const lastName = nameParts.slice(1).join(" ") || firstName;

    let retailerCredentials: Record<string, unknown> | undefined;
    if (envCfg.ZINC_RETAILER_CREDENTIALS_JSON?.trim()) {
      try {
        retailerCredentials = JSON.parse(
          envCfg.ZINC_RETAILER_CREDENTIALS_JSON.trim(),
        ) as Record<string, unknown>;
      } catch {
        return {
          executor: "zinc_amazon",
          status: "failed",
          checkoutUrl,
          failureReason:
            "ZINC_RETAILER_CREDENTIALS_JSON is not valid JSON in Convex env vars.",
        };
      }
    }

    const callbackUrl = envCfg.SITE_URL
      ? `${envCfg.SITE_URL.replace(/\/$/, "")}/api/shopping/orders/webhook`
      : undefined;

    const zincPayload: Record<string, unknown> = {
      idempotency_key: input.idempotencyKey,
      retailer: "amazon",
      products: [
        {
          product_id: input.asin,
          quantity: input.quantity,
        },
      ],
      max_price: Math.round(input.totalAmount * 100),
      shipping_method: "cheapest",
      shipping_address: {
        first_name: firstName,
        last_name: lastName,
        address_line1: input.shippingAddress.addressLine1,
        address_line2: input.shippingAddress.addressLine2 ?? "",
        zip_code: input.shippingAddress.postalCode,
        city: input.shippingAddress.city,
        state: input.shippingAddress.state ?? "",
        country: input.shippingAddress.country,
        phone_number: input.shippingAddress.phone ?? "",
      },
      is_gift: false,
      client_notes: {
        doolaeOrderId: input.orderId,
        userId: input.userId,
        triggerReason: input.triggerReason,
      },
    };

    if (retailerCredentials) {
      zincPayload.retailer_credentials = retailerCredentials;
    }
    if (callbackUrl) {
      zincPayload.webhooks = {
        request_succeeded: callbackUrl,
        request_failed: callbackUrl,
        tracking_obtained: callbackUrl,
      };
    }

    try {
      const authHeader = `Basic ${btoa(`${zincKey}:`)}`;
      const resp = await fetchWithTimeout("https://api.zinc.io/v1/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
        },
        body: JSON.stringify(zincPayload),
      });

      const parsed = (await resp.json().catch(() => ({}))) as {
        request_id?: string;
        message?: string;
        code?: string;
      };

      if (!resp.ok || !parsed.request_id) {
        return {
          executor: "zinc_amazon",
          status: "failed",
          checkoutUrl,
          failureReason: `Zinc API rejected order (HTTP ${resp.status}): ${parsed.message ?? parsed.code ?? "Unknown error"}`,
        };
      }

      return {
        executor: "zinc_amazon",
        status: "processing",
        checkoutUrl,
        externalOrderId: parsed.request_id,
      };
    } catch (err) {
      return {
        executor: "zinc_amazon",
        status: "failed",
        checkoutUrl,
        failureReason:
          err instanceof Error
            ? `Zinc API error: ${err.message}`
            : "Zinc API request failed",
      };
    }
  }

  // 3. No live checkout executor configured — never fake a real purchase!
  return {
    executor: "direct_checkout_handoff",
    status: "awaiting_checkout_provider",
    checkoutUrl,
    failureReason:
      "Auto-purchase criteria passed, but no live checkout executor (PURCHASE_EXECUTOR_WEBHOOK_URL or ZINC_API_KEY) is configured in Convex env vars. Open the direct checkout URL or configure a checkout executor for hands-free ordering.",
  };
}
