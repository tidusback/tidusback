const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const propertiesRouter = require('./routes/properties');
const calculatorRouter = require('./routes/calculator');
const dueDiligenceRouter = require('./routes/dueDiligence');
const renovationRouter = require('./routes/renovation');
const expensesRouter = require('./routes/expenses');
const documentsRouter = require('./routes/documents');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', app: 'PH House Flipping API', version: '1.0.0' });
});

// API info
app.get('/', (req, res) => {
  res.json({
    name: 'Philippines House Flipping API',
    version: '1.0.0',
    description: 'Track, analyze, and manage your real estate flipping deals in the Philippines',
    endpoints: {
      properties: {
        'GET /properties': 'List all properties (filter by status, city, type)',
        'POST /properties': 'Add a new property',
        'GET /properties/stats/dashboard': 'Portfolio dashboard summary',
        'GET /properties/:id': 'Get full property details',
        'PUT /properties/:id': 'Update property',
        'DELETE /properties/:id': 'Delete property',
      },
      calculator: {
        'POST /calculator/70-rule': '70% Rule — compute max buying price',
        'POST /calculator/roi': 'Full ROI analysis with PH taxes',
        'POST /calculator/amortization': 'Pag-IBIG / bank loan amortization',
        'POST /calculator/holding-costs': 'Estimate holding/carrying costs',
        'POST /calculator/full-deal': 'All-in-one deal analyzer',
      },
      dueDiligence: {
        'GET /properties/:id/due-diligence': 'Get due diligence record',
        'POST /properties/:id/due-diligence': 'Create due diligence record',
        'PUT /properties/:id/due-diligence': 'Update checklist items',
        'GET /properties/:id/due-diligence/checklist': 'Full checklist with pass/fail verdict',
      },
      renovation: {
        'GET /properties/:id/renovations': 'List renovation projects',
        'POST /properties/:id/renovations': 'Create renovation project',
        'GET /properties/:id/renovations/:pid': 'Get project with items',
        'PUT /properties/:id/renovations/:pid': 'Update project',
        'DELETE /properties/:id/renovations/:pid': 'Delete project',
        'GET /properties/:id/renovations/:pid/items': 'List renovation items',
        'POST /properties/:id/renovations/:pid/items': 'Add item to project',
        'PUT /properties/:id/renovations/:pid/items/:iid': 'Update item',
        'DELETE /properties/:id/renovations/:pid/items/:iid': 'Delete item',
      },
      expenses: {
        'GET /properties/:id/expenses': 'List all expenses with category totals',
        'POST /properties/:id/expenses': 'Add expense',
        'PUT /properties/:id/expenses/:eid': 'Update expense',
        'DELETE /properties/:id/expenses/:eid': 'Delete expense',
        'GET /properties/:id/expenses/categories/list': 'List expense categories',
      },
      documents: {
        'GET /properties/:id/documents': 'List uploaded documents',
        'POST /properties/:id/documents': 'Add document record',
        'DELETE /properties/:id/documents/:did': 'Delete document',
        'GET /properties/:id/documents/required/checklist': 'Required documents checklist',
      },
    },
  });
});

app.use('/properties', propertiesRouter);
app.use('/calculator', calculatorRouter);
app.use('/properties/:propertyId/due-diligence', dueDiligenceRouter);
app.use('/properties/:propertyId/renovations', renovationRouter);
app.use('/properties/:propertyId/expenses', expensesRouter);
app.use('/properties/:propertyId/documents', documentsRouter);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
