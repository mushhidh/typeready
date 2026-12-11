const { createServer } = require('node:http');
const next = require('next');

const port = Number(process.env.PORT ?? '3000');
const hostname = process.env.HOST ?? '127.0.0.1';

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

process.chdir(__dirname);
process.env.NODE_ENV ??= 'production';

const app = next({ dev: false, dir: __dirname, hostname, port });
const handle = app.getRequestHandler();

async function start() {
  await app.prepare();
  const server = createServer((request, response) => {
    handle(request, response).catch((error) => {
      console.error('TypeReady request failed:', error);
      if (response.headersSent) {
        response.destroy();
        return;
      }
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Internal server error');
    });
  });

  server.on('error', (error) => {
    console.error('TypeReady could not listen:', error);
    process.exit(1);
  });
  server.listen(port, hostname, () => console.log('TypeReady listening on ' + hostname + ':' + port));
}

start().catch((error) => {
  console.error('TypeReady could not start:', error);
  process.exit(1);
});
