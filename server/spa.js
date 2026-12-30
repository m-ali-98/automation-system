'use strict';

const fs = require('fs');
const path = require('path');

const INDEX_PATH = path.join(process.cwd(), 'public', 'index.html');

/** Returns the single-page app shell. The Persian UI routes on the URL hash. */
function serveIndex() {
  return new Response(fs.readFileSync(INDEX_PATH), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

module.exports = { serveIndex };
