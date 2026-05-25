// utils/apiResponse.js
// Standardised API response helpers

function successResponse(res, data = {}, status = 200) {
  return res.status(status).json({
    success: true,
    timestamp: new Date().toISOString(),
    ...data,
  });
}

function errorResponse(res, message, status = 500, details = null) {
  const body = {
    success: false,
    error: message,
    timestamp: new Date().toISOString(),
  };
  if (details && process.env.NODE_ENV !== 'production') {
    body.details = details;
  }
  return res.status(status).json(body);
}

function methodNotAllowed(res, allowed = ['GET']) {
  res.setHeader('Allow', allowed);
  return errorResponse(res, `Method not allowed. Allowed: ${allowed.join(', ')}`, 405);
}

module.exports = { successResponse, errorResponse, methodNotAllowed };
