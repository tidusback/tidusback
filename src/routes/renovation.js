const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/schema');

const router = express.Router({ mergeParams: true });

const VALID_PROJECT_STATUSES = ['planned', 'in_progress', 'on_hold', 'completed', 'cancelled'];
const VALID_ITEM_STATUSES = ['pending', 'ordered', 'in_progress', 'completed', 'cancelled'];

const RENOVATION_CATEGORIES = [
  'kitchen', 'bathroom', 'flooring', 'painting', 'roofing',
  'electrical', 'plumbing', 'windows_doors', 'landscaping',
  'structural', 'hvac', 'lighting', 'security', 'general',
];

// ─── RENOVATION PROJECTS ─────────────────────────────────────────────────────

// GET /properties/:propertyId/renovations
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id, name FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const projects = db.prepare(`
      SELECT
        rp.*,
        COUNT(ri.id) AS item_count,
        COALESCE(SUM(ri.estimated_cost), 0) AS total_estimated,
        COALESCE(SUM(ri.actual_cost), 0) AS total_actual
      FROM renovation_projects rp
      LEFT JOIN renovation_items ri ON ri.project_id = rp.id
      WHERE rp.property_id = ?
      GROUP BY rp.id
      ORDER BY rp.created_at DESC
    `).all(req.params.propertyId);

    res.json({ data: projects, count: projects.length });
  } catch (err) {
    next(err);
  }
});

// GET /properties/:propertyId/renovations/:projectId
router.get('/:projectId', (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare(`
      SELECT * FROM renovation_projects WHERE id = ? AND property_id = ?
    `).get(req.params.projectId, req.params.propertyId);
    if (!project) return res.status(404).json({ error: 'Renovation project not found' });

    const items = db.prepare(
      'SELECT * FROM renovation_items WHERE project_id = ? ORDER BY category, created_at'
    ).all(req.params.projectId);

    const byCategory = items.reduce((acc, item) => {
      if (!acc[item.category]) acc[item.category] = [];
      acc[item.category].push(item);
      return acc;
    }, {});

    const totalEstimated = items.reduce((sum, i) => sum + i.estimated_cost, 0);
    const totalActual = items.reduce((sum, i) => sum + i.actual_cost, 0);
    const variance = totalActual - totalEstimated;

    res.json({
      data: {
        ...project,
        items,
        byCategory,
        summary: {
          itemCount: items.length,
          totalEstimated,
          totalActual,
          variance,
          overBudget: variance > 0,
          completedItems: items.filter(i => i.status === 'completed').length,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /properties/:propertyId/renovations
router.post('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const {
      name, description, status = 'planned', start_date, end_date,
      total_budget = 0, contractor_name, contractor_contact, notes,
    } = req.body;

    if (!name) return res.status(400).json({ error: 'name is required' });
    if (status && !VALID_PROJECT_STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${VALID_PROJECT_STATUSES.join(', ')}` });
    }

    const id = uuidv4();
    db.prepare(`
      INSERT INTO renovation_projects (
        id, property_id, name, description, status, start_date, end_date,
        total_budget, contractor_name, contractor_contact, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, req.params.propertyId, name, description || null, status,
      start_date || null, end_date || null, total_budget,
      contractor_name || null, contractor_contact || null, notes || null
    );

    const project = db.prepare('SELECT * FROM renovation_projects WHERE id = ?').get(id);
    res.status(201).json({ data: project });
  } catch (err) {
    next(err);
  }
});

// PUT /properties/:propertyId/renovations/:projectId
router.put('/:projectId', (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare(
      'SELECT * FROM renovation_projects WHERE id = ? AND property_id = ?'
    ).get(req.params.projectId, req.params.propertyId);
    if (!project) return res.status(404).json({ error: 'Renovation project not found' });

    const allowedFields = [
      'name', 'description', 'status', 'start_date', 'end_date',
      'actual_end_date', 'total_budget', 'total_spent',
      'contractor_name', 'contractor_contact', 'notes',
    ];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    if (updates.status && !VALID_PROJECT_STATUSES.includes(updates.status)) {
      return res.status(400).json({ error: `status must be one of: ${VALID_PROJECT_STATUSES.join(', ')}` });
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updates.updated_at = new Date().toISOString();
    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE renovation_projects SET ${setClauses} WHERE id = ?`).run(
      ...Object.values(updates), req.params.projectId
    );

    const updated = db.prepare('SELECT * FROM renovation_projects WHERE id = ?').get(req.params.projectId);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /properties/:propertyId/renovations/:projectId
router.delete('/:projectId', (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare(
      'SELECT * FROM renovation_projects WHERE id = ? AND property_id = ?'
    ).get(req.params.projectId, req.params.propertyId);
    if (!project) return res.status(404).json({ error: 'Renovation project not found' });

    db.prepare('DELETE FROM renovation_projects WHERE id = ?').run(req.params.projectId);
    res.json({ message: 'Renovation project deleted' });
  } catch (err) {
    next(err);
  }
});

// ─── RENOVATION ITEMS ─────────────────────────────────────────────────────────

// GET /properties/:propertyId/renovations/:projectId/items
router.get('/:projectId/items', (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare(
      'SELECT * FROM renovation_projects WHERE id = ? AND property_id = ?'
    ).get(req.params.projectId, req.params.propertyId);
    if (!project) return res.status(404).json({ error: 'Renovation project not found' });

    const { category, status } = req.query;
    let query = 'SELECT * FROM renovation_items WHERE project_id = ?';
    const params = [req.params.projectId];

    if (category) { query += ' AND category = ?'; params.push(category); }
    if (status) { query += ' AND status = ?'; params.push(status); }
    query += ' ORDER BY category, created_at';

    const items = db.prepare(query).all(...params);
    res.json({ data: items, count: items.length });
  } catch (err) {
    next(err);
  }
});

// POST /properties/:propertyId/renovations/:projectId/items
router.post('/:projectId/items', (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare(
      'SELECT * FROM renovation_projects WHERE id = ? AND property_id = ?'
    ).get(req.params.projectId, req.params.propertyId);
    if (!project) return res.status(404).json({ error: 'Renovation project not found' });

    const {
      category, description, quantity = 1, unit = 'pc',
      unit_cost = 0, actual_cost = 0, status = 'pending', notes,
    } = req.body;

    if (!category || !description) {
      return res.status(400).json({ error: 'category and description are required' });
    }
    if (!RENOVATION_CATEGORIES.includes(category)) {
      return res.status(400).json({
        error: `category must be one of: ${RENOVATION_CATEGORIES.join(', ')}`,
      });
    }

    const estimated_cost = quantity * unit_cost;
    const id = uuidv4();
    db.prepare(`
      INSERT INTO renovation_items (
        id, project_id, category, description, quantity, unit,
        unit_cost, estimated_cost, actual_cost, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, req.params.projectId, category, description, quantity, unit,
      unit_cost, estimated_cost, actual_cost, status, notes || null
    );

    const item = db.prepare('SELECT * FROM renovation_items WHERE id = ?').get(id);
    res.status(201).json({ data: item });
  } catch (err) {
    next(err);
  }
});

// PUT /properties/:propertyId/renovations/:projectId/items/:itemId
router.put('/:projectId/items/:itemId', (req, res, next) => {
  try {
    const db = getDb();
    const item = db.prepare(
      'SELECT ri.* FROM renovation_items ri JOIN renovation_projects rp ON rp.id = ri.project_id WHERE ri.id = ? AND rp.id = ? AND rp.property_id = ?'
    ).get(req.params.itemId, req.params.projectId, req.params.propertyId);
    if (!item) return res.status(404).json({ error: 'Renovation item not found' });

    const allowedFields = [
      'category', 'description', 'quantity', 'unit',
      'unit_cost', 'estimated_cost', 'actual_cost', 'status', 'notes',
    ];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    // Recalculate estimated_cost if quantity or unit_cost changed
    const newQuantity = updates.quantity ?? item.quantity;
    const newUnitCost = updates.unit_cost ?? item.unit_cost;
    if (updates.quantity !== undefined || updates.unit_cost !== undefined) {
      updates.estimated_cost = newQuantity * newUnitCost;
    }

    if (updates.status && !VALID_ITEM_STATUSES.includes(updates.status)) {
      return res.status(400).json({ error: `status must be one of: ${VALID_ITEM_STATUSES.join(', ')}` });
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updates.updated_at = new Date().toISOString();
    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE renovation_items SET ${setClauses} WHERE id = ?`).run(
      ...Object.values(updates), req.params.itemId
    );

    const updated = db.prepare('SELECT * FROM renovation_items WHERE id = ?').get(req.params.itemId);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /properties/:propertyId/renovations/:projectId/items/:itemId
router.delete('/:projectId/items/:itemId', (req, res, next) => {
  try {
    const db = getDb();
    const item = db.prepare(
      'SELECT ri.id FROM renovation_items ri JOIN renovation_projects rp ON rp.id = ri.project_id WHERE ri.id = ? AND rp.id = ? AND rp.property_id = ?'
    ).get(req.params.itemId, req.params.projectId, req.params.propertyId);
    if (!item) return res.status(404).json({ error: 'Renovation item not found' });

    db.prepare('DELETE FROM renovation_items WHERE id = ?').run(req.params.itemId);
    res.json({ message: 'Item deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
