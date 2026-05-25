// lib/shopify.js
// Shopify Admin GraphQL API client — backend only

const logger = require('./logger');

const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION || '2024-04';
const SHOPIFY_STORE_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN;
const SHOPIFY_ADMIN_ACCESS_TOKEN = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN;

if (!SHOPIFY_STORE_DOMAIN || !SHOPIFY_ADMIN_ACCESS_TOKEN) {
  logger.warn('Shopify environment variables not fully configured.');
}

const SHOPIFY_GRAPHQL_URL = `https://${SHOPIFY_STORE_DOMAIN}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`;

/**
 * Execute a Shopify Admin GraphQL query/mutation
 */
async function shopifyGraphQL(query, variables = {}) {
  const response = await fetch(SHOPIFY_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': SHOPIFY_ADMIN_ACCESS_TOKEN,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    const text = await response.text();
    logger.error('Shopify API HTTP error', { status: response.status, body: text });
    throw new Error(`Shopify API error: ${response.status} ${text}`);
  }

  const json = await response.json();

  if (json.errors) {
    logger.error('Shopify GraphQL errors', { errors: json.errors });
    throw new Error(`Shopify GraphQL error: ${JSON.stringify(json.errors)}`);
  }

  return json.data;
}

// ─── GraphQL Queries ────────────────────────────────────────────────────────

const ORDERS_QUERY = `
  query GetOrders($first: Int!, $after: String) {
    orders(first: $first, after: $after, sortKey: CREATED_AT, reverse: true) {
      pageInfo {
        hasNextPage
        endCursor
      }
      edges {
        node {
          id
          name
          createdAt
          displayFinancialStatus
          displayFulfillmentStatus
          totalPriceSet {
            shopMoney {
              amount
              currencyCode
            }
          }
          customer {
            firstName
            lastName
            email
            phone
          }
          shippingAddress {
            address1
            address2
            city
            province
            country
            zip
            phone
          }
          lineItems(first: 10) {
            edges {
              node {
                title
                sku
                quantity
                variant {
                  selectedOptions {
                    name
                    value
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

/**
 * Fetch a paginated batch of orders from Shopify
 * @param {number} first - number of orders per page (max 250)
 * @param {string|null} after - cursor for pagination
 */
async function fetchShopifyOrders(first = 50, after = null) {
  const data = await shopifyGraphQL(ORDERS_QUERY, { first, after });
  return data.orders;
}

/**
 * Fetch ALL orders by walking through all pages
 */
async function fetchAllShopifyOrders() {
  let allOrders = [];
  let hasNextPage = true;
  let cursor = null;

  while (hasNextPage) {
    const result = await fetchShopifyOrders(250, cursor);
    const orders = result.edges.map((e) => e.node);
    allOrders = allOrders.concat(orders);
    hasNextPage = result.pageInfo.hasNextPage;
    cursor = result.pageInfo.endCursor;
    logger.debug(`Fetched ${orders.length} orders, total so far: ${allOrders.length}`);
  }

  return allOrders;
}

module.exports = { shopifyGraphQL, fetchShopifyOrders, fetchAllShopifyOrders };
