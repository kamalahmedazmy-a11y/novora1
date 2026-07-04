/**
 * Provider-agnostic payment abstraction.
 *
 * Default provider is 'sandbox' — no external account required. It generates a
 * session id + a confirmation URL that points back at the finance webhook, so a
 * payment can be completed and fully tested with zero external accounts.
 *
 * To go live, run `npm i stripe` and set STRIPE_SECRET_KEY. The Stripe path is
 * loaded lazily inside try/catch and falls back to sandbox on any failure, so
 * nothing crashes when the SDK isn't installed or a call fails.
 */

import crypto from 'crypto';

function stripeConfigured() {
    return !!process.env.STRIPE_SECRET_KEY;
}

// Base URL used to build sandbox confirmation links. Defaults to localhost.
function apiBase() {
    return (process.env.API_BASE_URL || process.env.APP_URL || 'http://localhost:5000').replace(/\/$/, '');
}

/**
 * Create a checkout session for an invoice.
 * @returns {Promise<{ provider: string, sessionId: string, url: string, sandbox: boolean }>}
 */
export async function createCheckoutSession({ invoiceId, amount, currency = 'usd', schoolId, successUrl, cancelUrl } = {}) {
    if (stripeConfigured()) {
        try {
            const Stripe = (await import('stripe')).default;
            const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
            const session = await stripe.checkout.sessions.create({
                mode: 'payment',
                line_items: [{
                    quantity: 1,
                    price_data: {
                        currency,
                        unit_amount: Math.round(Number(amount) * 100), // smallest currency unit
                        product_data: { name: `Invoice ${invoiceId}` },
                    },
                }],
                // Carried back through the webhook to reconcile the invoice.
                client_reference_id: String(invoiceId),
                metadata: { invoiceId: String(invoiceId), schoolId: schoolId ? String(schoolId) : '' },
                success_url: successUrl || `${apiBase()}/api/finance/checkout/success`,
                cancel_url: cancelUrl || `${apiBase()}/api/finance/checkout/cancel`,
            });
            return { provider: 'stripe', sessionId: session.id, url: session.url, sandbox: false };
        } catch (err) {
            // Fall through to sandbox below.
        }
    }

    // SANDBOX: no external provider. The URL points back at the webhook driver so
    // a client can POST it to "complete" the payment.
    const sessionId = 'sbx_' + crypto.randomBytes(12).toString('hex');
    const url = `${apiBase()}/api/finance/webhook?session=${sessionId}&invoiceId=${encodeURIComponent(String(invoiceId))}`;
    return { provider: 'sandbox', sessionId, url, sandbox: true };
}

/**
 * Verify + normalise an incoming webhook payload.
 * @returns {{ type: string, invoiceId: string|null, paid: boolean }}
 *
 * Sandbox: we trust the JSON body. Stripe: signature verification is a
 * production TODO (see below).
 */
export function verifyAndParseWebhook(rawOrBody, signature) {
    if (stripeConfigured() && signature) {
        // TODO(production): verify the Stripe signature with
        // stripe.webhooks.constructEvent(rawBody, signature, STRIPE_WEBHOOK_SECRET)
        // and map event.type ('checkout.session.completed') → normalized shape.
        try {
            const body = typeof rawOrBody === 'string' ? JSON.parse(rawOrBody) : rawOrBody;
            const obj = body?.data?.object || {};
            const invoiceId = obj.client_reference_id || obj.metadata?.invoiceId || null;
            return {
                type: body?.type || 'unknown',
                invoiceId: invoiceId ? String(invoiceId) : null,
                paid: body?.type === 'checkout.session.completed' || obj.payment_status === 'paid',
            };
        } catch {
            return { type: 'unknown', invoiceId: null, paid: false };
        }
    }

    // SANDBOX: trust the JSON body.
    const body = typeof rawOrBody === 'string'
        ? (() => { try { return JSON.parse(rawOrBody); } catch { return {}; } })()
        : (rawOrBody || {});
    const invoiceId = body.invoiceId || body.invoice_id || null;
    return {
        type: body.type || 'checkout.session.completed',
        invoiceId: invoiceId ? String(invoiceId) : null,
        paid: body.paid !== undefined ? !!body.paid : true,
    };
}
