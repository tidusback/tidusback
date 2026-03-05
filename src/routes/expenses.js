const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/schema');

const router = express.Router({ mergeParams: true });

const EXPENSE_CATEGORIES = [
  'purchase_price', 'transfer_tax', 'documentary_stamp', 'registration',
  'notary', 'title_transfer', 'broker_commission', 'legal_fees',
  'renovation', 'materials', 'labor', 'permits',
  'utilities', 'real_property_tax', 'insurance',
  'marketing', 'staging', 'photography', 'miscellaneous',
];

// GET /properties/:propertyId/expenses
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id, name FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const { category } = req.query;
    let query = 'SELECT * FROM expenses WHERE property_id = ?';
    const params = [req.params.propertyId];
    if (category) { query += ' AND category = ?'; params.push(category); }
    query += ' ORDER BY date DESC';

    const expenses = db.prepare(query).all(...params);

    const byCategory = expenses.reduce((acc, e) => {
      acc[e.category] = (acc[e.category] || 0) + e.amount;
      return acc;
    }, {});

    const total = expenses.reduce((sum, e) => sum + e.amount, 0);

    res.json({
      data: expenses,
      summary: { total, byCategory },
      count: expenses.length,
    });
  } catch (err) {
    next(err);
  }
});

// POST /properties/:propertyId/expenses
router.post('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const { category, description, amount, date, receipt_ref, notes } = req.body;

    if (!category || !description || !amount || !date) {
      return res.status(400).json({ error: 'category, description, amount, and date are required' });
    }
    if (!EXPENSE_CATEGORIES.includes(category)) {
      return res.status(400).json({
        error: `category must be one of: ${EXPENSE_CATEGORIES.join(', ')}`,
      });
    }
    if (typeof amount !== 'number' || amount <= 0) {
      return res.status(400).json({ error: 'amount must be a positive number (in PHP)' });
    }

    const id = uuidv4();
    db.prepare(`
      INSERT INTO expenses (id, property_id, category, description, amount, date, receipt_ref, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.params.propertyId, category, description, amount, date, receipt_ref || null, notes || null);

    const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
    res.status(201).json({ data: expense });
  } catch (err) {
    next(err);
  }
});

// PUT /properties/:propertyId/expenses/:expenseId
router.put('/:expenseId', (req, res, next) => {
  try {
    const db = getDb();
    const expense = db.prepare(
      'SELECT * FROM expenses WHERE id = ? AND property_id = ?'
    ).get(req.params.expenseId, req.params.propertyId);
    if (!expense) return res.status(404).json({ error: 'Expense not found' });

    const allowedFields = ['category', 'description', 'amount', 'date', 'receipt_ref', 'notes'];
    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    if (updates.category && !EXPENSE_CATEGORIES.includes(updates.category)) {
      return res.status(400).json({ error: `category must be one of: ${EXPENSE_CATEGORIES.join(', ')}` });
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE expenses SET ${setClauses} WHERE id = ?`).run(...Object.values(updates), req.params.expenseId);

    const updated = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.expenseId);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /properties/:propertyId/expenses/:expenseId
router.delete('/:expenseId', (req, res, next) => {
  try {
    const db = getDb();
    const expense = db.prepare(
      'SELECT id FROM expenses WHERE id = ? AND property_id = ?'
    ).get(req.params.expenseId, req.params.propertyId);
    if (!expense) return res.status(404).json({ error: 'Expense not found' });

    db.prepare('DELETE FROM expenses WHERE id = ?').run(req.params.expenseId);
    res.json({ message: 'Expense deleted' });
  } catch (err) {
    next(err);
  }
});

// GET /properties/:propertyId/expenses/categories
router.get('/categories/list', (req, res) => {
  res.json({ data: EXPENSE_CATEGORIES });
});

module.exports = router;
