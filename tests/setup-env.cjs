// The integration tests send many requests from one "client"; disable the
// rate limiter and retry delays for them. api-hardening.test.cjs re-enables them explicitly.
process.env.RATE_LIMIT_PER_MINUTE = '0';
process.env.CF_API_RETRY_DELAY_MS = '0';
