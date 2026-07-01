// migrate-mongo configuration (CommonJS — the project is ESM "type":"module",
// but migrate-mongo loads its config as CJS, hence the .cjs extension).

const url = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/novora';

// Parse the database name out of the connection string so migrate-mongo can
// connect to the right db regardless of how MONGO_URI is shaped.
function parseDbName(uri) {
  try {
    // Strip query string, then take the path segment after the last '/'.
    const withoutQuery = uri.split('?')[0];
    const afterHost = withoutQuery.replace(/^mongodb(\+srv)?:\/\//, '');
    const slashIdx = afterHost.indexOf('/');
    if (slashIdx === -1) return 'novora';
    const name = afterHost.slice(slashIdx + 1);
    return name || 'novora';
  } catch {
    return 'novora';
  }
}

const config = {
  mongodb: {
    url,
    databaseName: parseDbName(url),
    options: {},
  },
  migrationsDir: 'migrations',
  changelogCollectionName: 'changelog',
  migrationFileExtension: '.cjs',
  useFileHash: false,
  moduleSystem: 'commonjs',
};

module.exports = config;
