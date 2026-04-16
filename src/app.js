const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');

const authRouter = require('./routes/auth');
const propertiesRouter = require('./routes/properties');
const calculatorRouter = require('./routes/calculator');
const dueDiligenceRouter = require('./routes/dueDiligence');
const renovationRouter = require('./routes/renovation');
const expensesRouter = require('./routes/expenses');
const documentsRouter = require('./routes/documents');
const compsRouter = require('./routes/comps');
const milestonesRouter = require('./routes/milestones');
const marketingRouter = require('./routes/marketing');
const { requireAuth } = require('./middleware/auth');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:'],
    },
  },
}));
app.use(cors());
app.use(express.json());

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, '../data/uploads')));

// Serve frontend
app.use(express.static(path.join(__dirname, '../public')));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', app: 'PH House Flipping API', version: '2.0.0' });
});

// Auth routes (public)
app.use('/auth', authRouter);

// Calculator routes (public — no auth needed for calculations)
app.use('/calculator', calculatorRouter);

// Protected API routes
app.use('/properties', requireAuth, propertiesRouter);
app.use('/properties/:propertyId/due-diligence', requireAuth, dueDiligenceRouter);
app.use('/properties/:propertyId/renovations', requireAuth, renovationRouter);
app.use('/properties/:propertyId/expenses', requireAuth, expensesRouter);
app.use('/properties/:propertyId/documents', requireAuth, documentsRouter);
app.use('/properties/:propertyId/comps', requireAuth, compsRouter);
app.use('/properties/:propertyId/milestones', requireAuth, milestonesRouter);
app.use('/properties/:propertyId/marketing', requireAuth, marketingRouter);

// SPA fallback — serve index.html for any non-API route (Express 5 wildcard syntax)
app.get('/{*path}', (req, res, next) => {
  if (req.path.startsWith('/auth') || req.path.startsWith('/health') ||
      req.path.startsWith('/properties') || req.path.startsWith('/calculator') ||
      req.path.startsWith('/uploads')) {
    return next();
  }
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.use(notFound);
app.use(errorHandler);

module.exports = app;
