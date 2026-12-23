const dotenv = require('dotenv');
dotenv.config();

const app = require('./src/app');
const connectDB = require('./src/config/db');
const { releaseExpiredReservations } = require('./src/utils/inventory');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();

  // Sweep expired unpaid online-payment stock reservations every 60 seconds
  setInterval(() => {
    releaseExpiredReservations().catch((err) => {
      console.error('[Reservation Sweep Error]', err.message);
    });
  }, 60 * 1000);

  app.listen(PORT, () => {
    console.log(`Icon API server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  });
};

startServer();
