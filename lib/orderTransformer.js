// lib/orderTransformer.js
// Maps a raw Shopify GraphQL order node → Supabase orders table row

/**
 * Extract a "size" value from a line item's variant options
 */
function extractSize(selectedOptions = []) {
  if (!selectedOptions) return null;
  const sizeOption = selectedOptions.find(
    (o) => o.name?.toLowerCase() === 'size'
  );
  return sizeOption?.value || null;
}

/**
 * Strip the Shopify GID prefix: "gid://shopify/Order/12345" → "12345"
 */
function parseGID(gid) {
  if (!gid) return null;
  const parts = gid.split('/');
  return parts[parts.length - 1];
}

/**
 * Transform a Shopify order node into one or more Supabase rows.
 * Each line item becomes its own row (common ERC CRM pattern for per-SKU tracking).
 * If you want one row per order, use transformOrderSingleRow instead.
 *
 * @param {object} shopifyOrder - raw node from Shopify GraphQL
 * @returns {Array<object>} array of Supabase row objects
 */
function transformOrderToRows(shopifyOrder) {
  const {
    id,
    name,
    createdAt,
    displayFinancialStatus,
    displayFulfillmentStatus,
    totalPriceSet,
    customer,
    shippingAddress,
    lineItems,
  } = shopifyOrder;

  const orderId = parseGID(id);
  const customerName = customer
    ? `${customer.firstName || ''} ${customer.lastName || ''}`.trim()
    : 'Guest';
  const mobile =
    customer?.phone ||
    shippingAddress?.phone ||
    null;
  const email = customer?.email || null;
  const totalAmount = parseFloat(totalPriceSet?.shopMoney?.amount || 0);

  const addressParts = shippingAddress
    ? [
        shippingAddress.address1,
        shippingAddress.address2,
        shippingAddress.city,
        shippingAddress.province,
        shippingAddress.country,
        shippingAddress.zip,
      ].filter(Boolean)
    : [];
  const address = addressParts.join(', ') || null;

  const rows = lineItems.edges.map(({ node: item }) => ({
    order_id: orderId,
    shopify_order_name: name,                       // e.g. "#1001"
    customer_name: customerName,
    mobile: mobile ? mobile.replace(/\s+/g, '') : null,
    email: email ? email.toLowerCase() : null,
    product_name: item.title || null,
    sku: item.sku || null,
    size: extractSize(item.variant?.selectedOptions),
    quantity: item.quantity || 1,
    payment_status: (displayFinancialStatus || '').toLowerCase(),
    fulfillment_status: (displayFulfillmentStatus || 'unfulfilled').toLowerCase(),
    order_date: createdAt,
    address,
    total_amount: totalAmount,
    updated_at: new Date().toISOString(),
  }));

  // If the order has no line items, still insert a placeholder row
  if (rows.length === 0) {
    rows.push({
      order_id: orderId,
      shopify_order_name: name,
      customer_name: customerName,
      mobile: mobile ? mobile.replace(/\s+/g, '') : null,
      email: email ? email.toLowerCase() : null,
      product_name: null,
      sku: null,
      size: null,
      quantity: 0,
      payment_status: (displayFinancialStatus || '').toLowerCase(),
      fulfillment_status: (displayFulfillmentStatus || 'unfulfilled').toLowerCase(),
      order_date: createdAt,
      address,
      total_amount: totalAmount,
      updated_at: new Date().toISOString(),
    });
  }

  return rows;
}

module.exports = { transformOrderToRows };
