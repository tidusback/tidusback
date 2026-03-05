const express = require('express');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../db/schema');

const router = express.Router({ mergeParams: true });

const DOC_TYPES = [
  'title_ctc', 'tax_declaration', 'deed_of_sale',
  'certificate_of_no_encumbrance', 'real_property_tax_receipt',
  'id_owners', 'survey_plan', 'building_permit', 'occupancy_permit',
  'contractors_contract', 'deed_of_absolute_sale',
  'photo_before', 'photo_after', 'inspection_report',
  'appraisal_report', 'other',
];

const ALLOWED_MIME = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

function getStorage(propertyId) {
  return multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(__dirname, `../../data/uploads/${propertyId}`);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${uuidv4().slice(0, 8)}${ext}`);
    },
  });
}

function uploadMiddleware(req, res, next) {
  const upload = multer({
    storage: getStorage(req.params.propertyId),
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
    fileFilter: (req, file, cb) => {
      if (ALLOWED_MIME.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Only images and PDF/Word documents are allowed'));
      }
    },
  }).single('file');
  upload(req, res, next);
}

// GET /properties/:propertyId/documents
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id, name FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const docs = db.prepare(
      'SELECT * FROM documents WHERE property_id = ? ORDER BY uploaded_at DESC'
    ).all(req.params.propertyId);

    res.json({ data: docs, count: docs.length });
  } catch (err) {
    next(err);
  }
});

// POST /properties/:propertyId/documents/upload - file upload
router.post('/upload', uploadMiddleware, (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const { doc_type = 'other', description, notes } = req.body;
    if (!DOC_TYPES.includes(doc_type)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ error: `doc_type must be one of: ${DOC_TYPES.join(', ')}` });
    }

    const url = `/uploads/${req.params.propertyId}/${req.file.filename}`;
    const id = uuidv4();
    db.prepare(`
      INSERT INTO documents (id, property_id, doc_type, description, file_name, original_name, url, file_size, mime_type, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, req.params.propertyId, doc_type,
      description || null, req.file.filename, req.file.originalname,
      url, req.file.size, req.file.mimetype, notes || null
    );

    const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
    res.status(201).json({ data: doc });
  } catch (err) {
    next(err);
  }
});

// POST /properties/:propertyId/documents - register URL-based document (no file)
router.post('/', (req, res, next) => {
  try {
    const db = getDb();
    const property = db.prepare('SELECT id FROM properties WHERE id = ?').get(req.params.propertyId);
    if (!property) return res.status(404).json({ error: 'Property not found' });

    const { doc_type, description, file_name, url, notes } = req.body;

    if (!doc_type) return res.status(400).json({ error: 'doc_type is required' });
    if (!DOC_TYPES.includes(doc_type)) {
      return res.status(400).json({ error: `doc_type must be one of: ${DOC_TYPES.join(', ')}` });
    }

    const id = uuidv4();
    db.prepare(`
      INSERT INTO documents (id, property_id, doc_type, description, file_name, url, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.params.propertyId, doc_type, description || null, file_name || null, url || null, notes || null);

    const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
    res.status(201).json({ data: doc });
  } catch (err) {
    next(err);
  }
});

// DELETE /properties/:propertyId/documents/:docId
router.delete('/:docId', (req, res, next) => {
  try {
    const db = getDb();
    const doc = db.prepare(
      'SELECT * FROM documents WHERE id = ? AND property_id = ?'
    ).get(req.params.docId, req.params.propertyId);
    if (!doc) return res.status(404).json({ error: 'Document not found' });

    // Delete physical file if it exists
    if (doc.file_name) {
      const filePath = path.join(__dirname, `../../data/uploads/${req.params.propertyId}/${doc.file_name}`);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    db.prepare('DELETE FROM documents WHERE id = ?').run(req.params.docId);
    res.json({ message: 'Document deleted' });
  } catch (err) {
    next(err);
  }
});

// GET /properties/:propertyId/documents/required/checklist
router.get('/required/checklist', (req, res) => {
  const checklist = [
    { doc_type: 'title_ctc', label: 'Certified True Copy of Title (TCT/CCT)', critical: true, when: 'Before Purchase' },
    { doc_type: 'tax_declaration', label: 'Updated Tax Declaration', critical: true, when: 'Before Purchase' },
    { doc_type: 'real_property_tax_receipt', label: 'Real Property Tax Official Receipt', critical: true, when: 'Before Purchase' },
    { doc_type: 'certificate_of_no_encumbrance', label: 'Certificate of No Encumbrance', critical: true, when: 'Before Purchase' },
    { doc_type: 'survey_plan', label: 'Lot Survey Plan', critical: false, when: 'Before Purchase' },
    { doc_type: 'deed_of_sale', label: 'Deed of Absolute Sale', critical: true, when: 'During Purchase' },
    { doc_type: 'id_owners', label: 'Valid IDs of Seller and Buyer', critical: true, when: 'During Purchase' },
    { doc_type: 'building_permit', label: 'Building Permit (if with renovations)', critical: false, when: 'During Renovation' },
    { doc_type: 'contractors_contract', label: "Contractor's Contract and SOW", critical: false, when: 'During Renovation' },
    { doc_type: 'occupancy_permit', label: 'Occupancy Permit (for new structures)', critical: false, when: 'After Renovation' },
    { doc_type: 'photo_before', label: 'Before Renovation Photos', critical: false, when: 'During Renovation' },
    { doc_type: 'photo_after', label: 'After Renovation Photos', critical: false, when: 'For Sale' },
    { doc_type: 'appraisal_report', label: 'Property Appraisal Report', critical: false, when: 'For Sale' },
  ];
  res.json({ data: checklist });
});

module.exports = router;
