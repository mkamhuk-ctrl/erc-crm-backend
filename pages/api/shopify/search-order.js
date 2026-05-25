// pages/api/shopify/search-order.js
// GET /api/shopify/search-order?order_id=&mobile=&email=
// Search orders in Supabase by order_id, mobile, or email.
// Protected by Bearer token (API_SECRET_KEY).

const { withAuth } = require('../../../middleware/auth');
const supabase = require('../../../lib/supabase');
const { successResponse, errorResponse, methodNotAllowed } = require('../../../utils/apiResponse');
const logger = require('../../../lib/logger');

async function handler(req, res) {
  if (req.method !== 'GET') {
    return methodNotAllowed(res, ['GET']);
  }

  const { order_id, mobile, email } = req.query;

  // At least one search param is required
  if (!order_id && !mobile && !email) {
    return errorResponse(
      res,
      'Provide at least one search parameter: order_id, mobile, or email',
      400
    );
  }

  try {
    let query = supabase
      .from('orders')
      .select('*')
      .order('order_date', { ascending: false });

    // Build the filter — if multiple params given, combine with OR logic
    const filters = [];
    if (order_id) filters.push(`order_id.eq.${order_id.trim()}`);
    if (mobile)   filters.push(`mobile.eq.${mobile.trim().replace(/\s+/g, '')}`);
    if (email)    filters.push(`email.ilike.${email.trim().toLowerCase()}`);

    if (filters.length === 1) {
      // Single filter: use simple .eq / .ilike
      if (order_id) query = query.eq('order_id', order_id.trim());
      else if (mobile) query = query.eq('mobile', mobile.trim().replace(/\s+/g, ''));
      else if (email) query = query.ilike('email', email.trim().toLowerCase());
    } else {
      // Multiple filters: use PostgREST "or" syntax
      query = query.or(filters.join(','));
    }

    const { data, error } = await query;

    if (error) {
      logger.error('search-order Supabase error', { error });
      return errorResponse(res, 'Database query failed', 500, error.message);
    }

    if (!data || data.length === 0) {
      return successResponse(res, {
        message: 'No orders found matching the search criteria',
        orders: [],
        count: 0,
      });
    }

    logger.info('search-order results', { count: data.length, params: { order_id, mobile, email } });

    return successResponse(res, {
      message: `Found ${data.length} order row(s)`,
      orders: data,
      count: data.length,
    });
  } catch (err) {
    logger.error('search-order unexpected error', { error: err.message });
    return errorResponse(res, 'Search failed', 500, err.message);
  }
}

export default withAuth(handler);
