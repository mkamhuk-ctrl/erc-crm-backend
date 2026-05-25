// utils/webhookVerify.js
// Verifies Shopify webhook HMAC signature to ensure requests are genuine

const crypto = require('crypto');

/**
 * Verify the HMAC-SHA256 signature on an incoming Shopify webhook.
 *
 * @param {string} rawBody - raw request body as a string
 * @param {string} hmacHeader - value of X-Shopify-Hmac-Sha256 header
 * @returns {boolean}
 */
function verifyShopifyWebhook(rawBody, hmacHeader) {
  const secret = process.env.SHOPIFY_WEBHOOK_SECRET;

  if (!secret) {
    throw new Error('SHOPIFY_WEBHOOK_SECRET is not configured');
  }

  const digest = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('base64');

  // Constant-time comparison to prevent timing attacks
  return crypto.timingSafeEqual(
    Buffer.from(digest),
    Buffer.from(hmacHeader || '')
  );
}

module.exports = { verifyShopifyWebhook };
