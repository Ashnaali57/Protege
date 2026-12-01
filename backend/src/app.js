const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { uploadDir } = require('./config/upload');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const pgRoutes = require('./routes/pg.routes');
const documentRoutes = require('./routes/documents.routes');
const depositRoutes = require('./routes/deposits.routes');
const reviewRoutes = require('./routes/reviews.routes');
const complaintRoutes = require('./routes/complaints.routes');
const emergencyRoutes = require('./routes/emergency.routes');
const ecoRoutes = require('./routes/eco.routes');
const adminRoutes = require('./routes/admin.routes');
const notificationRoutes = require('./routes/notifications.routes');

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || '*',
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Serve uploaded documents/media
app.use('/uploads', express.static(uploadDir));

app.get('/api/health', (_req, res) => {
  res.json({
    service: 'PROTÉGÉ API',
    tagline: 'Know the Safety Before You Rent.',
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/pgs', pgRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/deposits', depositRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/eco', ecoRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);

// Serve exported Expo Web app when mobile/dist exists (single-host cloud deployment)
const webDistDir = path.resolve(__dirname, '../../mobile/dist');
if (fs.existsSync(path.join(webDistDir, 'index.html'))) {
  app.use(express.static(webDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    return res.sendFile(path.join(webDistDir, 'index.html'));
  });
}

app.use((_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

app.use(errorHandler);

module.exports = app;
