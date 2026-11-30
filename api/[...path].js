// Vercel Serverless Function entry point for catch-all /api/* routes
const handler = require('../server');

module.exports = (req, res) => {
  return handler(req, res);
};
