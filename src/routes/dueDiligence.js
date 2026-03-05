const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/schema');

const router = express.Router({ mergeParams: true });

// GET /properties/:propertyId/due-diligence
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id, name FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const dd = db.prepare('SELECT * FROM due_diligence WHERE property_id = ?').get(req.params.propertyId);
    const score = dd ? computeScore(dd) : null;

    res.json({ data: dd ? { ...dd, score } : null, property });
  } catch (err) {
    next(err);
  }
});

// POST /properties/:propertyId/due-diligence - create or replace
router.post('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id, name FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const existing = db.prepare('SELECT id FROM due_diligence WHERE property_id = ?').get(req.params.propertyId);
    if (existing) {
      return res.status(409).json({
        error: 'Due diligence record already exists. Use PUT to update.',
        existingId: existing.id,
      });
    }

    const {
      clean_title = 0, updated_taxes = 0, no_boundary_issues = 0,
      no_occupants = 0, right_of_way = 0, safe_flood_score = 0,
      title_number, title_verified_date, tax_declaration_number,
      tax_updated_year, encumbrances, zoning, annotations,
    } = req.body;

    const id = uuidv4();
    db.prepare(`
      INSERT INTO due_diligence (
        id, property_id, clean_title, updated_taxes, no_boundary_issues,
        no_occupants, right_of_way, safe_flood_score, title_number,
        title_verified_date, tax_declaration_number, tax_updated_year,
        encumbrances, zoning, annotations
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, req.params.propertyId,
      clean_title ? 1 : 0, updated_taxes ? 1 : 0, no_boundary_issues ? 1 : 0,
      no_occupants ? 1 : 0, right_of_way ? 1 : 0, safe_flood_score ? 1 : 0,
      title_number || null, title_verified_date || null,
      tax_declaration_number || null, tax_updated_year || null,
      encumbrances || null, zoning || null, annotations || null
    );

    const dd = db.prepare('SELECT * FROM due_diligence WHERE id = ?').get(id);
    res.status(201).json({ data: { ...dd, score: computeScore(dd) } });
  } catch (err) {
    next(err);
  }
});

// PUT /properties/:propertyId/due-diligence - update checklist
router.put('/', (req, res, next) => {
  try {
    const db = getDb();
    const dd = db.prepare('SELECT * FROM due_diligence WHERE property_id = ?').get(req.params.propertyId);
    if (!dd) {
      return res.status(404).json({
        error: 'No due diligence record found. Use POST to create one first.',
      });
    }

    const allowedFields = [
      'clean_title', 'updated_taxes', 'no_boundary_issues', 'no_occupants',
      'right_of_way', 'safe_flood_score', 'title_number', 'title_verified_date',
      'tax_declaration_number', 'tax_updated_year', 'encumbrances', 'zoning', 'annotations',
    ];

    const booleanFields = [
      'clean_title', 'updated_taxes', 'no_boundary_issues',
      'no_occupants', 'right_of_way', 'safe_flood_score',
    ];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = booleanFields.includes(field) ? (req.body[field] ? 1 : 0) : req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updates.updated_at = new Date().toISOString();
    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE due_diligence SET ${setClauses} WHERE property_id = ?`).run(
      ...Object.values(updates), req.params.propertyId
    );

    const updated = db.prepare('SELECT * FROM due_diligence WHERE property_id = ?').get(req.params.propertyId);
    res.json({ data: { ...updated, score: computeScore(updated) } });
  } catch (err) {
    next(err);
  }
});

// GET /properties/:propertyId/due-diligence/checklist
// Returns checklist format with pass/fail status
router.get('/checklist', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const dd = db.prepare('SELECT * FROM due_diligence WHERE property_id = ?').get(req.params.propertyId);

    const checks = [
      {
        key: 'clean_title',
        label: 'Clean Title',
        description: 'TCT/CCT verified with no liens, encumbrances, or adverse claims',
        passed: dd ? Boolean(dd.clean_title) : null,
        detail: dd?.title_number ? `Title No: ${dd.title_number}` : null,
        critical: true,
      },
      {
        key: 'updated_taxes',
        label: 'Updated Real Property Tax',
        description: 'RPT is fully paid and tax declaration is current',
        passed: dd ? Boolean(dd.updated_taxes) : null,
        detail: dd?.tax_updated_year ? `Updated to: ${dd.tax_updated_year}` : null,
        critical: true,
      },
      {
        key: 'no_boundary_issues',
        label: 'No Boundary Issues',
        description: 'Lot boundaries match the title and no encroachments',
        passed: dd ? Boolean(dd.no_boundary_issues) : null,
        critical: true,
      },
      {
        key: 'no_occupants',
        label: 'No Illegal Occupants',
        description: 'Property is free of informal settlers or tenants with rights',
        passed: dd ? Boolean(dd.no_occupants) : null,
        critical: true,
      },
      {
        key: 'right_of_way',
        label: 'Right of Way Secured',
        description: 'Property has legal access to a public road',
        passed: dd ? Boolean(dd.right_of_way) : null,
        critical: false,
      },
      {
        key: 'safe_flood_score',
        label: 'Safe Flood Zone',
        description: 'Property is not in a flood-prone or hazard zone (check PAGASA/PHIVOLCS)',
        passed: dd ? Boolean(dd.safe_flood_score) : null,
        detail: property.flood_zone ? `Flood zone: ${property.flood_zone}` : null,
        critical: false,
      },
    ];

    const criticalPassed = checks.filter(c => c.critical && c.passed === true).length;
    const criticalTotal = checks.filter(c => c.critical).length;
    const allPassed = checks.filter(c => c.passed === true).length;
    const score = computeScore(dd || {});

    res.json({
      data: {
        property: { id: property.id, name: property.name, address: property.address },
        checks,
        summary: {
          score,
          allPassed,
          total: checks.length,
          criticalPassed,
          criticalTotal,
          safeToProceeed: dd ? criticalPassed === criticalTotal : false,
          verdict: !dd
            ? 'Due diligence not started'
            : criticalPassed === criticalTotal
            ? 'CLEAR - All critical checks passed. Safe to proceed.'
            : `RISK - ${criticalTotal - criticalPassed} critical check(s) failed. Do NOT purchase yet.`,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

function computeScore(dd) {
  const checks = [
    'clean_title', 'updated_taxes', 'no_boundary_issues',
    'no_occupants', 'right_of_way', 'safe_flood_score',
  ];
  const passed = checks.filter(k => dd[k]).length;
  return {
    passed,
    total: checks.length,
    percent: Math.round((passed / checks.length) * 100),
  };
}

module.exports = router;
