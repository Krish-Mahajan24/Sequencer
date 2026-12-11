// Vercel's Express entry point; local development still uses CE2/server.js.
const express = require('express');
const app = express();
app.use(require('./CE2/server'));
module.exports = app;
