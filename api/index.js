// Vercel Serverless Function entry point
const handler = require('../server');

module.exports = (req, res) => {
  return handler(req, res);
};
