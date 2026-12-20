'use strict';

// Register the admin login endpoint explicitly so Vercel routes this nested
// POST path consistently instead of relying on the root catch-all function.
module.exports = require('../../server');
