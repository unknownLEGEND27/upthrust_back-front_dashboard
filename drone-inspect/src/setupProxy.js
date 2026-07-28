const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = function(app) {
  app.use('/pi-stream', createProxyMiddleware({
    target: 'http://10.228.26.158:5000',
    changeOrigin: true,
    pathRewrite: { '^/pi-stream': '' },
  }));
};