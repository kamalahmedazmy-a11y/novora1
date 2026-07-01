import pino from 'pino';

// Central application logger.
// Level defaults to LOG_LEVEL (or 'info'); under test it is silenced so the
// suite stays quiet. pino-pretty is intentionally not used (not installed) —
// plain newline-delimited JSON is fine for production aggregation.
const level = process.env.NODE_ENV === 'test'
    ? 'silent'
    : (process.env.LOG_LEVEL || 'info');

const logger = pino({ level });

export default logger;
