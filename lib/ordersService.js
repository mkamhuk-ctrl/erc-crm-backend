// lib/ordersService.js
// Handles upsert (insert or update) of orders into Supabase

const supabase = require('./supabase');
const { transformOrderToRows } = require('./orderTransformer');
const logger = require('./logger');

/**
 * Upsert a single Shopify order (all its line items) into Supabase.
 * Uses (order_id, sku) as the conflict key — update if exists, insert if new.
 *
 * @param {object} shopifyOrder - raw Shopify order node
 * @returns {{ inserted: number, updated: number, errors: Array }}
 */
async function upsertOrder(shopifyOrder) {
  const rows = transformOrderToRows(shopifyOrder);

  const { data, error } = await supabase
    .from('orders')
    .upsert(rows, {
      onConflict: 'order_id,sku',   // composite unique key — see SQL setup
      ignoreDuplicates: false,       // always UPDATE if conflict (not skip)
    })
    .select();

  if (error) {
    logger.error('Supabase upsert error', { orderId: shopifyOrder.id, error });
    throw error;
  }

  logger.info('Upserted order', {
    orderId: shopifyOrder.id,
    rowCount: data?.length ?? rows.length,
  });

  return { rowCount: data?.length ?? rows.length };
}

/**
 * Upsert a batch of Shopify orders.
 * Processes in chunks to avoid hitting Supabase row limits.
 *
 * @param {Array} shopifyOrders - array of raw Shopify order nodes
 */
async function upsertOrders(shopifyOrders) {
  let totalRows = 0;
  let totalErrors = 0;
  const errors = [];

  for (const order of shopifyOrders) {
    try {
      const result = await upsertOrder(order);
      totalRows += result.rowCount;
    } catch (err) {
      totalErrors++;
      errors.push({ orderId: order.id, error: err.message });
      logger.error('Failed to upsert order', { orderId: order.id, error: err.message });
    }
  }

  return { totalRows, totalErrors, errors };
}

module.exports = { upsertOrder, upsertOrders };
