const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/schema');

const router = express.Router({ mergeParams: true });

const BOOL_FIELDS = [
  'clean_title', 'updated_taxes', 'no_boundary_issues', 'no_occupants',
  'right_of_way', 'safe_flood_score',
  'seller_verified', 'no_court_cases', 'no_undisclosed_liens',
  'dar_clearance', 'building_permit_ok', 'physical_inspection',
];

const TEXT_FIELDS = [
  'title_number', 'title_type', 'title_verified_date',
  'tax_declaration_number', 'tax_updated_year',
  'encumbrances', 'zoning', 'annotations',
  'inspection_notes', 'structural_condition', 'electrical_condition',
  'plumbing_condition', 'roof_condition',
];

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

// POST /properties/:propertyId/due-diligence - create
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

    const id = uuidv4();
    const body = req.body;

    const cols = ['id', 'property_id', ...BOOL_FIELDS, ...TEXT_FIELDS];
    const vals = [
      id, req.params.propertyId,
      ...BOOL_FIELDS.map(f => body[f] ? 1 : 0),
      ...TEXT_FIELDS.map(f => body[f] || null),
    ];

    db.prepare(`INSERT INTO due_diligence (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...vals);

    const dd = db.prepare('SELECT * FROM due_diligence WHERE id = ?').get(id);
    res.status(201).json({ data: { ...dd, score: computeScore(dd) } });
  } catch (err) {
    next(err);
  }
});

// PUT /properties/:propertyId/due-diligence - update
router.put('/', (req, res, next) => {
  try {
    const db = getDb();
    const dd = db.prepare('SELECT * FROM due_diligence WHERE property_id = ?').get(req.params.propertyId);
    if (!dd) {
      return res.status(404).json({
        error: 'No due diligence record found. Use POST to create one first.',
      });
    }

    const updates = {};
    for (const field of BOOL_FIELDS) {
      if (req.body[field] !== undefined) updates[field] = req.body[field] ? 1 : 0;
    }
    for (const field of TEXT_FIELDS) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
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
router.get('/checklist', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const dd = db.prepare('SELECT * FROM due_diligence WHERE property_id = ?').get(req.params.propertyId);

    const checks = [
      // ── TITLE & OWNERSHIP ──
      {
        key: 'clean_title',
        label: 'Clean Title (TCT/CCT)',
        description: 'Verified with Registry of Deeds — no liens, encumbrances, or adverse claims',
        passed: dd ? Boolean(dd.clean_title) : null,
        detail: dd?.title_number ? `Title No: ${dd.title_number}${dd.title_type ? ' (' + dd.title_type + ')' : ''}` : null,
        critical: true,
        category: 'Title & Ownership',
      },
      {
        key: 'seller_verified',
        label: 'Seller Identity Verified',
        description: 'Valid government ID presented; seller has authority to sell (not heir, attorney, or third party without proper docs)',
        passed: dd ? Boolean(dd.seller_verified) : null,
        critical: true,
        category: 'Title & Ownership',
      },
      {
        key: 'no_court_cases',
        label: 'No Pending Court Cases / Lis Pendens',
        description: 'No adverse claims, lis pendens, or active litigation found on the title',
        passed: dd ? Boolean(dd.no_court_cases) : null,
        critical: true,
        category: 'Title & Ownership',
      },
      {
        key: 'no_undisclosed_liens',
        label: 'No Undisclosed Mortgages / Liens',
        description: 'No hidden bank loans, REM, or HELOC using the property as collateral',
        passed: dd ? Boolean(dd.no_undisclosed_liens) : null,
        critical: true,
        category: 'Title & Ownership',
      },
      // ── TAX & COMPLIANCE ──
      {
        key: 'updated_taxes',
        label: 'Updated Real Property Tax',
        description: 'RPT is fully paid and tax declaration is current',
        passed: dd ? Boolean(dd.updated_taxes) : null,
        detail: dd?.tax_updated_year ? `Updated to: ${dd.tax_updated_year}` : null,
        critical: true,
        category: 'Tax & Compliance',
      },
      {
        key: 'dar_clearance',
        label: 'DAR Clearance (if applicable)',
        description: 'DAR clearance obtained for CLOA/agricultural lands. Not required for TCT residential properties.',
        passed: dd ? Boolean(dd.dar_clearance) : null,
        critical: false,
        category: 'Tax & Compliance',
      },
      {
        key: 'building_permit_ok',
        label: 'Building Permits & Occupancy Certificate',
        description: 'All structures have valid building permits and Certificate of Occupancy from LGU',
        passed: dd ? Boolean(dd.building_permit_ok) : null,
        critical: false,
        category: 'Tax & Compliance',
      },
      // ── PHYSICAL & LOCATION ──
      {
        key: 'no_boundary_issues',
        label: 'No Boundary Issues',
        description: 'Lot boundaries match the title — verified by a licensed geodetic engineer',
        passed: dd ? Boolean(dd.no_boundary_issues) : null,
        critical: true,
        category: 'Physical & Location',
      },
      {
        key: 'no_occupants',
        label: 'No Illegal Occupants / Squatters',
        description: 'Property is free of informal settlers or tenants with legal rights',
        passed: dd ? Boolean(dd.no_occupants) : null,
        critical: true,
        category: 'Physical & Location',
      },
      {
        key: 'right_of_way',
        label: 'Right of Way Secured',
        description: 'Property has legal, unobstructed access to a public road',
        passed: dd ? Boolean(dd.right_of_way) : null,
        critical: false,
        category: 'Physical & Location',
      },
      {
        key: 'safe_flood_score',
        label: 'Safe Flood / Hazard Zone',
        description: 'Property is not in a flood-prone, liquefaction, or landslide zone (verify with PAGASA & PHIVOLCS maps)',
        passed: dd ? Boolean(dd.safe_flood_score) : null,
        detail: property.flood_zone ? `Flood zone: ${property.flood_zone}` : null,
        critical: false,
        category: 'Physical & Location',
      },
      {
        key: 'physical_inspection',
        label: 'Physical Inspection Completed',
        description: 'Full structural, electrical, plumbing, and roofing inspection done',
        passed: dd ? Boolean(dd.physical_inspection) : null,
        detail: dd?.inspection_notes ? dd.inspection_notes : null,
        critical: false,
        category: 'Physical & Location',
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
        conditionReport: dd ? {
          structural: dd.structural_condition || null,
          electrical: dd.electrical_condition || null,
          plumbing: dd.plumbing_condition || null,
          roof: dd.roof_condition || null,
          inspectionNotes: dd.inspection_notes || null,
        } : null,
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
  const allChecks = [...BOOL_FIELDS];
  const passed = allChecks.filter(k => dd[k]).length;
  return {
    passed,
    total: allChecks.length,
    percent: Math.round((passed / allChecks.length) * 100),
  };
}

module.exports = router;
