require('dotenv').config();
const app = require('./app');
const prisma = require('./config/prisma');

const PORT = Number(process.env.PORT || 4000);

async function start() {
  try {
    await prisma.$connect();
    app.listen(PORT, () => {
      console.log(`PROTÉGÉ Backend API running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
