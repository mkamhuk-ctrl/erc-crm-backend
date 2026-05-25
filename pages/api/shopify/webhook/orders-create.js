// pages/api/shopify/webhook/orders-create.js
// POST /api/shopify/webhook/orders-create
// Receives Shopify "orders/create" webhook events and inserts into Supabase.
// Secured by HMAC signature verification — no Bearer token needed here.

import { buffer } from 'micro';
import { verifyShopifyWebhook } from '../../../../utils/webhookVerify';
import { upsertOrder } from '../../../../lib/ordersService';
import logger from '../../../../lib/logger';

// Disable Next.js body parsing — we need the raw body for HMAC verification
export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  // 1. Read the raw body buffer (required for HMAC verification)
  let rawBody;
  try {
    rawBody = (await buffer(req)).toString('utf8');
  } catch (err) {
    logger.error('Failed to read webhook body', { error: err.message });
    return res.status(400).json({ success: false, error: 'Could not read request body' });
  }

  // 2. Verify HMAC signature from Shopify
  const hmacHeader = req.headers['x-shopify-hmac-sha256'];
  if (!hmacHeader) {
    logger.warn('Webhook received without HMAC header');
    return res.status(401).json({ success: false, error: 'Missing HMAC signature' });
  }

  let isValid = false;
  try {
    isValid = verifyShopifyWebhook(rawBody, hmacHeader);
  } catch (err) {
    logger.error('HMAC verification threw', { error: err.message });
    return res.status(500).json({ success: false, error: 'Signature verification error' });
  }

  if (!isValid) {
    logger.warn('Webhook HMAC verification failed — possible spoofed request', {
      shop: req.headers['x-shopify-shop-domain'],
    });
    return res.status(401).json({ success: false, error: 'Invalid HMAC signature' });
  }

  // 3. Parse the payload
  let orderPayload;
  try {
    orderPayload = JSON.parse(rawBody);
  } catch (err) {
    logger.error('Failed to parse webhook JSON', { error: err.message });
    return res.status(400).json({ success: false, error: 'Invalid JSON payload' });
  }

  logger.info('Webhook received: orders/create', {
    shopifyOrderId: orderPayload.id,
    orderName: orderPayload.name,
    shop: req.headers['x-shopify-shop-domain'],
  });

  // 4. Transform Shopify REST webhook payload → shape expected by upsertOrder
  // Shopify webhooks send REST format; we normalise to match our GraphQL transformer
  const normalised = normaliseWebhookOrder(orderPayload);

  // 5. Upsert into Supabase
  try {
    const result = await upsertOrder(normalised);
    logger.info('Webhook order upserted', { orderId: orderPayload.id, rowCount: result.rowCount });
  } catch (err) {
    logger.error('Failed to upsert webhook order', {
      orderId: orderPayload.id,
      error: err.message,
    });
    // Return 200 to Shopify anyway — we don't want retries for DB errors
    // Log the issue and investigate in your monitoring dashboard
    return res.status(200).json({
      success: false,
      error: 'DB upsert failed — order logged for retry',
    });
  }

  // Shopify expects a fast 200 response
  return res.status(200).json({ success: true, message: 'Webhook processed' });
}

/**
 * Normalise a Shopify REST webhook order into the shape our transformer expects.
 * REST webhooks differ slightly from GraphQL responses.
 */
function normaliseWebhookOrder(payload) {
  return {
    id: `gid://shopify/Order/${payload.id}`,
    name: payload.name,
    createdAt: payload.created_at,
    displayFinancialStatus: payload.financial_status?.toUpperCase() || 'PENDING',
    displayFulfillmentStatus: payload.fulfillment_status?.toUpperCase() || 'UNFULFILLED',
    totalPriceSet: {
      shopMoney: {
        amount: payload.total_price || '0',
        currencyCode: payload.currency || 'INR',
      },
    },
    customer: payload.customer
      ? {
          firstName: payload.customer.first_name,
          lastName: payload.customer.last_name,
          email: payload.customer.email,
          phone: payload.customer.phone,
        }
      : null,
    shippingAddress: payload.shipping_address
      ? {
          address1: payload.shipping_address.address1,
          address2: payload.shipping_address.address2,
          city: payload.shipping_address.city,
          province: payload.shipping_address.province,
          country: payload.shipping_address.country,
          zip: payload.shipping_address.zip,
          phone: payload.shipping_address.phone,
        }
      : null,
    lineItems: {
      edges: (payload.line_items || []).map((item) => ({
        node: {
          title: item.title,
          sku: item.sku,
          quantity: item.quantity,
          variant: {
            selectedOptions: (item.variant_title || '')
              .split(' / ')
              .map((val, i) => ({
                name: i === 0 ? 'Size' : `Option${i + 1}`,
                value: val,
              }))
              .filter((o) => o.value),
          },
        },
      })),
    },
  };
}
