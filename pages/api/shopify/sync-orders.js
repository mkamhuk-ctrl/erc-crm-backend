// pages/api/shopify/sync-orders.js
// POST /api/shopify/sync-orders
// Fetches all (or recent) Shopify orders and upserts them into Supabase.
// Protected by Bearer token (API_SECRET_KEY).

const { withAuth } = require('../../../middleware/auth');
const { fetchAllShopifyOrders, fetchShopifyOrders } = require('../../../lib/shopify');
const { upsertOrders } = require('../../../lib/ordersService');
const { successResponse, errorResponse, methodNotAllowed } = require('../../../utils/apiResponse');
const logger = require('../../../lib/logger');

async function handler(req, res) {
  if (req.method !== 'POST') {
    return methodNotAllowed(res, ['POST']);
  }

  // Optional: pass { "mode": "recent", "limit": 50 } in the request body
  // to sync only the latest N orders instead of the full catalog.
  const { mode = 'recent', limit = 50 } = req.body || {};

  logger.info('sync-orders started', { mode, limit });
  const startTime = Date.now();

  try {
    let orders;

    if (mode === 'full') {
      logger.info('Fetching ALL Shopify orders (full sync)');
      orders = await fetchAllShopifyOrders();
    } else {
      logger.info(`Fetching latest ${limit} Shopify orders`);
      const result = await fetchShopifyOrders(Math.min(limit, 250));
      orders = result.edges.map((e) => e.node);
    }

    logger.info(`Fetched ${orders.length} orders from Shopify`);

    const { totalRows, totalErrors, errors } = await upsertOrders(orders);

    const duration = Date.now() - startTime;
    logger.info('sync-orders completed', { totalRows, totalErrors, duration });

    return successResponse(res, {
      message: `Sync complete. ${totalRows} rows upserted.`,
      ordersProcessed: orders.length,
      rowsUpserted: totalRows,
      errors: totalErrors,
      errorDetails: totalErrors > 0 ? errors : undefined,
      durationMs: duration,
    });
  } catch (err) {
    logger.error('sync-orders failed', { error: err.message, stack: err.stack });
    return errorResponse(res, 'Sync failed', 500, err.message);
  }
}

export default withAuth(handler);
