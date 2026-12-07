// Imported FIRST by every test file so config.js sees test settings.
process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.SESSION_SECRET = 'test-secret-only-for-automated-tests';
process.env.AUTO_EVALUATE_MINUTES = '0';
process.env.CACHE_TTL_MINUTES = '30';
