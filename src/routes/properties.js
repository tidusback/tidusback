const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/schema');

const router = express.Router();

const VALID_STATUSES = [
  'prospecting',
  'under_negotiation',
  'purchased',
  'renovating',
  'for_sale',
  'sold',
  'abandoned',
];

const VALID_TYPES = [
  'house_and_lot',
  'townhouse',
  'condo',
  'lot_only',
  'commercial',
  'foreclosed',
];

// GET /properties - list all properties with summary financials
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const { status, city, type } = req.query;

    let query = `
      SELECT
        p.*,
        COALESCE(SUM(e.amount), 0) AS total_expenses,
        (p.actual_selling_price - p.purchase_price - COALESCE(SUM(e.amount), 0)) AS realized_profit
      FROM properties p
      LEFT JOIN expenses e ON e.property_id = p.id
    `;
    const conditions = ['p.user_id = ?'];
    const params = [req.user.id];

    if (status) { conditions.push('p.status = ?'); params.push(status); }
    if (city) { conditions.push('p.city LIKE ?'); params.push(`%${city}%`); }
    if (type) { conditions.push('p.property_type = ?'); params.push(type); }

    query += ' WHERE ' + conditions.join(' AND ');
    query += ' GROUP BY p.id ORDER BY p.created_at DESC';

    const properties = db.prepare(query).all(...params);
    res.json({ data: properties, count: properties.length });
  } catch (err) {
    next(err);
  }
});

// GET /properties/:id - single property with full details
router.get('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT * FROM properties WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const due_diligence = db.prepare('SELECT * FROM due_diligence WHERE property_id = ?').get(req.params.id);
    const renovation_projects = db.prepare(`
      SELECT rp.*, COALESCE(SUM(ri.actual_cost), 0) AS actual_spent
      FROM renovation_projects rp
      LEFT JOIN renovation_items ri ON ri.project_id = rp.id
      WHERE rp.property_id = ?
      GROUP BY rp.id
    `).all(req.params.id);
    const expenses = db.prepare('SELECT * FROM expenses WHERE property_id = ? ORDER BY date DESC').all(req.params.id);
    const documents = db.prepare('SELECT * FROM documents WHERE property_id = ?').all(req.params.id);

    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
    const totalRenovationCost = renovation_projects.reduce((sum, p) => sum + p.actual_spent, 0);
    const totalInvestment = (property.purchase_price || 0) + totalExpenses + totalRenovationCost;

    // Break-even: minimum selling price to cover all costs + taxes the seller pays
    // Seller pays CGT (6%) + agent commission (5%) = 11% of selling price
    // So: sellingPrice - 0.11 * sellingPrice = totalInvestment
    //     sellingPrice * 0.89 = totalInvestment
    //     sellingPrice = totalInvestment / 0.89
    const breakEvenSellingPrice = totalInvestment > 0 ? Math.ceil(totalInvestment / 0.89) : null;
    const projectedNetProfit = property.target_selling_price
      ? property.target_selling_price * 0.89 - totalInvestment
      : null;

    res.json({
      data: {
        ...property,
        due_diligence,
        renovation_projects,
        expenses,
        documents,
        financials: {
          totalExpenses,
          totalRenovationCost,
          totalInvestment,
          breakEvenSellingPrice,
          projectedNetProfit,
          realizedProfit: property.actual_selling_price
            ? property.actual_selling_price - (property.purchase_price || 0) - totalExpenses - totalRenovationCost
            : null,
          // 70% rule check
          maxBuyingPrice70Rule: property.arv
            ? property.arv * 0.7 - (totalRenovationCost || 0)
            : null,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /properties - create new property
router.post('/', (req, res, next) => {
  try {
    const db = getDb();
    const {
      name, address, city, province, property_type = 'house_and_lot',
      status = 'prospecting', source, asking_price, purchase_price,
      purchase_date, arv, target_selling_price, lot_area, floor_area,
      bedrooms, bathrooms, notes, flood_zone = 'safe',
    } = req.body;

    if (!name || !address || !city) {
      return res.status(400).json({ error: 'name, address, and city are required' });
    }
    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${VALID_STATUSES.join(', ')}` });
    }
    if (property_type && !VALID_TYPES.includes(property_type)) {
      return res.status(400).json({ error: `property_type must be one of: ${VALID_TYPES.join(', ')}` });
    }

    const id = uuidv4();
    db.prepare(`
      INSERT INTO properties (
        id, user_id, name, address, city, province, property_type, status, source,
        asking_price, purchase_price, purchase_date, arv, target_selling_price,
        lot_area, floor_area, bedrooms, bathrooms, notes, flood_zone
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, req.user.id, name, address, city, province || null, property_type, status, source || null,
      asking_price || null, purchase_price || null, purchase_date || null,
      arv || null, target_selling_price || null,
      lot_area || null, floor_area || null, bedrooms || null, bathrooms || null,
      notes || null, flood_zone
    );

    const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(id);
    res.status(201).json({ data: property });
  } catch (err) {
    next(err);
  }
});

// PUT /properties/:id - update property
router.put('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT * FROM properties WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const allowedFields = [
      'name', 'address', 'city', 'province', 'property_type', 'status', 'source',
      'asking_price', 'purchase_price', 'purchase_date', 'arv', 'target_selling_price',
      'actual_selling_price', 'selling_date', 'lot_area', 'floor_area',
      'bedrooms', 'bathrooms', 'notes', 'flood_zone',
    ];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    if (updates.status && !VALID_STATUSES.includes(updates.status)) {
      return res.status(400).json({ error: `status must be one of: ${VALID_STATUSES.join(', ')}` });
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updates.updated_at = new Date().toISOString();
    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE properties SET ${setClauses} WHERE id = ?`).run(...Object.values(updates), req.params.id);

    const updated = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /properties/:id
router.delete('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT * FROM properties WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    db.prepare('DELETE FROM properties WHERE id = ?').run(req.params.id);
    res.json({ message: 'Property deleted successfully' });
  } catch (err) {
    next(err);
  }
});

// GET /properties/stats/dashboard - dashboard summary
router.get('/stats/dashboard', (req, res, next) => {
  try {
    const db = getDb();

    const byStatus = db.prepare(`
      SELECT status, COUNT(*) as count, SUM(purchase_price) as total_invested
      FROM properties WHERE user_id = ? GROUP BY status
    `).all(req.user.id);

    const sold = db.prepare(`
      SELECT
        COUNT(*) as count,
        SUM(actual_selling_price - purchase_price) as gross_profit,
        AVG((actual_selling_price - purchase_price) / purchase_price * 100) as avg_roi
      FROM properties WHERE status = 'sold' AND actual_selling_price IS NOT NULL AND user_id = ?
    `).get(req.user.id);

    const active = db.prepare(`
      SELECT COUNT(*) as count, SUM(purchase_price) as total_value
      FROM properties WHERE status IN ('purchased', 'renovating', 'for_sale') AND user_id = ?
    `).get(req.user.id);

    res.json({
      data: {
        byStatus,
        sold,
        active,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
