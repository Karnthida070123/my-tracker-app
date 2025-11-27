const http = require('http');
const fs = require('fs');
const path = require('path');
const port = process.env.PORT || 8080;
const root = process.cwd();

const mimeTypes = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg':'image/svg+xml'
};

function send404(res){ res.writeHead(404, {'Content-Type':'text/plain'}); res.end('404 Not Found'); }

const server = http.createServer((req, res) => {
  let filePath = decodeURI(req.url.split('?')[0]);
  if (filePath === '/' || filePath === '') filePath = '/index.html';
  const fullPath = path.join(root, filePath);
  fs.stat(fullPath, (err, stat) => {
    if (err) return send404(res);
    if (stat.isDirectory()) {
      const index = path.join(fullPath, 'index.html');
      fs.stat(index, (ie, istat) => { if (ie) return send404(res); fs.createReadStream(index).pipe(res); });
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    const mime = mimeTypes[ext] || 'text/plain';
    res.writeHead(200, {'Content-Type': mime});
    fs.createReadStream(fullPath).pipe(res);
  });
});

server.listen(port, () => {
  console.log(`Local static server running at http://localhost:${port}/ (root: ${root})`);
});
