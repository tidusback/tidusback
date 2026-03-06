const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/schema');

const router = express.Router({ mergeParams: true });

// GET /properties/:propertyId/comps
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id, name, lot_area, floor_area, arv FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const comps = db.prepare('SELECT * FROM comps WHERE property_id = ? ORDER BY sale_date DESC').all(req.params.propertyId);

    // Add price_per_sqm to each comp
    const compsWithPpsm = comps.map(c => ({
      ...c,
      price_per_sqm: c.floor_area ? Math.round(c.sale_price / c.floor_area) : (c.lot_area ? Math.round(c.sale_price / c.lot_area) : null),
    }));

    // Compute suggested ARV from comps
    let suggestedArv = null;
    if (compsWithPpsm.length > 0) {
      const avgPpsm = compsWithPpsm.filter(c => c.price_per_sqm).reduce((s, c) => s + c.price_per_sqm, 0) / compsWithPpsm.filter(c => c.price_per_sqm).length;
      const subjectArea = property.floor_area || property.lot_area;
      if (subjectArea && avgPpsm) suggestedArv = Math.round(avgPpsm * subjectArea);
    }

    res.json({
      data: compsWithPpsm,
      count: comps.length,
      analysis: {
        suggestedArv,
        currentArv: property.arv || null,
        note: suggestedArv
          ? `Based on ${compsWithPpsm.filter(c => c.price_per_sqm).length} comp(s) average price per sqm`
          : 'Add comps with floor/lot area to generate ARV suggestion',
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /properties/:propertyId/comps
router.post('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const {
      address, city, sale_price, lot_area, floor_area,
      bedrooms, property_type, condition, sale_date, distance_km, notes,
    } = req.body;

    if (!address || !sale_price) {
      return res.status(400).json({ error: 'address and sale_price are required' });
    }

    const id = uuidv4();
    db.prepare(`
      INSERT INTO comps (id, property_id, address, city, sale_price, lot_area, floor_area, bedrooms, property_type, condition, sale_date, distance_km, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, req.params.propertyId, address, city || null, Number(sale_price),
      lot_area ? Number(lot_area) : null, floor_area ? Number(floor_area) : null,
      bedrooms ? Number(bedrooms) : null, property_type || null,
      condition || null, sale_date || null, distance_km ? Number(distance_km) : null, notes || null
    );

    const comp = db.prepare('SELECT * FROM comps WHERE id = ?').get(id);
    res.status(201).json({ data: comp });
  } catch (err) {
    next(err);
  }
});

// DELETE /properties/:propertyId/comps/:compId
router.delete('/:compId', (req, res, next) => {
  try {
    const db = getDb();
    const comp = db.prepare('SELECT id FROM comps WHERE id = ? AND property_id = ?').get(req.params.compId, req.params.propertyId);
    if (!comp) return res.status(404).json({ error: 'Comp not found' });

    db.prepare('DELETE FROM comps WHERE id = ?').run(req.params.compId);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
