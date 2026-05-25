// middleware/auth.js
// Protects internal API routes using a Bearer token (API_SECRET_KEY)

const logger = require('../lib/logger');

/**
 * Wrap a Next.js API route handler with Bearer token authentication.
 * Usage:  export default withAuth(handler)
 */
function withAuth(handler) {
  return async function (req, res) {
    const apiSecretKey = process.env.API_SECRET_KEY;

    if (!apiSecretKey) {
      logger.error('API_SECRET_KEY is not set — refusing all requests');
      return res.status(500).json({ success: false, error: 'Server misconfiguration' });
    }

    const authHeader = req.headers['authorization'] || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : null;

    if (!token || token !== apiSecretKey) {
      logger.warn('Unauthorized API access attempt', {
        path: req.url,
        ip: req.headers['x-forwarded-for'] || req.socket?.remoteAddress,
      });
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    return handler(req, res);
  };
}

module.exports = { withAuth };
