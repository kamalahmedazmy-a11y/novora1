// Default-discovery shim for migrate-mongo.
//
// migrate-mongo looks for `migrate-mongo-config.js` by default, but the real
// config lives in `migrate-mongo-config.cjs` (the task mandates CJS for the
// config, and this project is ESM "type":"module"). This thin ESM wrapper lets
// the bare `npm run migrate:up|down|status` scripts resolve the config without
// needing a `-f migrate-mongo-config.cjs` flag.
//
// migrate-mongo's config loader require()s this file; that throws
// ERR_REQUIRE_ESM, after which it falls back to dynamic import() and reads the
// default export below.
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const config = require('./migrate-mongo-config.cjs');

export default config;
