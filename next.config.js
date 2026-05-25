/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep server-side env vars off the client bundle
  serverRuntimeConfig: {
    SHOPIFY_CLIENT_SECRET: process.env.SHOPIFY_CLIENT_SECRET,
    SHOPIFY_ADMIN_ACCESS_TOKEN: process.env.SHOPIFY_ADMIN_ACCESS_TOKEN,
    SHOPIFY_WEBHOOK_SECRET: process.env.SHOPIFY_WEBHOOK_SECRET,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    API_SECRET_KEY: process.env.API_SECRET_KEY,
  },
  // Public runtime config — safe for the client (nothing secret here)
  publicRuntimeConfig: {
    SUPABASE_URL: process.env.SUPABASE_URL,
  },
};

module.exports = nextConfig;
