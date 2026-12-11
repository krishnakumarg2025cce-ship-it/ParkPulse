require('dotenv').config();
const http = require('http');
const app = require('./app');
const connectDB = require('./config/db');

const server = http.createServer(app);

async function start() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters');
  }
  await connectDB();
  const port = Number(process.env.PORT || 5001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port');
  }
  await new Promise((resolve, reject) => {
    const onError = err => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port);
  });
  console.log(`ParkPulse API listening on port ${port}`);
}
if (require.main === module) start().catch(err => { console.error(err.message); process.exit(1); });
module.exports = { app, server };