const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/schema');

const router = express.Router({ mergeParams: true });

// Default PH house flipping milestones
const DEFAULT_MILESTONES = [
  { name: 'Letter of Intent (LOI) Sent', sort_order: 1 },
  { name: 'Price Negotiation Completed', sort_order: 2 },
  { name: 'Due Diligence Completed', sort_order: 3 },
  { name: 'Deed of Sale Signed', sort_order: 4 },
  { name: 'Down Payment / Full Payment Made', sort_order: 5 },
  { name: 'BIR Filing (CGT & DST)', sort_order: 6 },
  { name: 'Title Transfer Started', sort_order: 7 },
  { name: 'Title Transferred to New Owner', sort_order: 8 },
  { name: 'Renovation Started', sort_order: 9 },
  { name: 'Renovation Completed', sort_order: 10 },
  { name: 'Property Listed for Sale', sort_order: 11 },
  { name: 'Offer Received', sort_order: 12 },
  { name: 'Sale Deed Signed', sort_order: 13 },
  { name: 'Title Transferred to Buyer', sort_order: 14 },
];

// GET /properties/:propertyId/milestones
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id, purchase_date, selling_date FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const milestones = db.prepare('SELECT * FROM milestones WHERE property_id = ? ORDER BY sort_order ASC, created_at ASC').all(req.params.propertyId);

    const completed = milestones.filter(m => m.status === 'done').length;
    const overdue = milestones.filter(m => m.status === 'pending' && m.target_date && m.target_date < new Date().toISOString().split('T')[0]).length;

    res.json({
      data: milestones,
      summary: {
        total: milestones.length,
        completed,
        pending: milestones.filter(m => m.status === 'pending').length,
        overdue,
        progressPercent: milestones.length > 0 ? Math.round((completed / milestones.length) * 100) : 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /properties/:propertyId/milestones/seed - create default milestones
router.post('/seed', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const existing = db.prepare('SELECT COUNT(*) as cnt FROM milestones WHERE property_id = ?').get(req.params.propertyId);
    if (existing.cnt > 0) {
      return res.status(409).json({ error: 'Milestones already exist for this property. Delete them first.' });
    }

    const insert = db.prepare(`
      INSERT INTO milestones (id, property_id, name, sort_order, status)
      VALUES (?, ?, ?, ?, 'pending')
    `);

    const insertMany = db.transaction(() => {
      DEFAULT_MILESTONES.forEach(m => insert.run(uuidv4(), req.params.propertyId, m.name, m.sort_order));
    });
    insertMany();

    const milestones = db.prepare('SELECT * FROM milestones WHERE property_id = ? ORDER BY sort_order ASC').all(req.params.propertyId);
    res.status(201).json({ data: milestones, message: `${milestones.length} default milestones created` });
  } catch (err) {
    next(err);
  }
});

// POST /properties/:propertyId/milestones - create single milestone
router.post('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const { name, target_date, actual_date, status = 'pending', notes, sort_order = 99 } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });

    const id = uuidv4();
    db.prepare(`
      INSERT INTO milestones (id, property_id, name, target_date, actual_date, status, notes, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.params.propertyId, name, target_date || null, actual_date || null, status, notes || null, sort_order);

    const milestone = db.prepare('SELECT * FROM milestones WHERE id = ?').get(id);
    res.status(201).json({ data: milestone });
  } catch (err) {
    next(err);
  }
});

// PUT /properties/:propertyId/milestones/:milestoneId
router.put('/:milestoneId', (req, res, next) => {
  try {
    const db = getDb();
    const milestone = db.prepare('SELECT * FROM milestones WHERE id = ? AND property_id = ?').get(req.params.milestoneId, req.params.propertyId);
    if (!milestone) return res.status(404).json({ error: 'Milestone not found' });

    const allowedFields = ['name', 'target_date', 'actual_date', 'status', 'notes', 'sort_order'];
    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'No valid fields to update' });

    updates.updated_at = new Date().toISOString();
    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE milestones SET ${setClauses} WHERE id = ?`).run(...Object.values(updates), req.params.milestoneId);

    const updated = db.prepare('SELECT * FROM milestones WHERE id = ?').get(req.params.milestoneId);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /properties/:propertyId/milestones/:milestoneId
router.delete('/:milestoneId', (req, res, next) => {
  try {
    const db = getDb();
    const milestone = db.prepare('SELECT id FROM milestones WHERE id = ? AND property_id = ?').get(req.params.milestoneId, req.params.propertyId);
    if (!milestone) return res.status(404).json({ error: 'Milestone not found' });

    db.prepare('DELETE FROM milestones WHERE id = ?').run(req.params.milestoneId);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
