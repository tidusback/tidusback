const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/schema');

const router = express.Router({ mergeParams: true });

const VALID_CHANNELS = ['facebook', 'olx', 'lamudi', 'email', 'flyer', 'general'];

// ── Helpers ─────────────────────────────────────────────────────────────────

function getProperty(db, propertyId, userId) {
  return db.prepare('SELECT * FROM properties WHERE id = ? AND user_id = ?').get(propertyId, userId);
}

function phpFmt(n) {
  if (!n) return null;
  return '₱' + Number(n).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

// ── Listing generators ───────────────────────────────────────────────────────

function generateFacebook(prop) {
  const typeLabel = {
    house_and_lot: 'House & Lot',
    townhouse: 'Townhouse',
    condo: 'Condo Unit',
    lot_only: 'Lot Only',
    commercial: 'Commercial Property',
    foreclosed: 'Foreclosed Property',
  }[prop.property_type] || prop.property_type;

  const features = [];
  if (prop.bedrooms) features.push(`${prop.bedrooms} Bedroom${prop.bedrooms > 1 ? 's' : ''}`);
  if (prop.bathrooms) features.push(`${prop.bathrooms} Bathroom${prop.bathrooms > 1 ? 's' : ''}`);
  if (prop.lot_area) features.push(`${prop.lot_area} sqm Lot`);
  if (prop.floor_area) features.push(`${prop.floor_area} sqm Floor Area`);
  if (prop.flood_zone === 'safe') features.push('Safe Flood Zone');

  const price = prop.target_selling_price || prop.asking_price;
  const priceStr = price ? phpFmt(price) : 'Price Negotiable';

  return `🏠 FOR SALE: ${typeLabel} in ${prop.city}${prop.province ? ', ' + prop.province : ''}

📍 ${prop.address}
💰 Asking Price: ${priceStr}
${features.length ? '\n✅ ' + features.join('\n✅ ') : ''}

${prop.notes ? '\n' + prop.notes + '\n' : ''}
Interested? Drop a comment or send us a DM! 📩

#ForSale #RealEstate #${prop.city.replace(/\s+/g, '')} #Philippines #HouseForSale #FlipTrack`;
}

function generateOLX(prop) {
  const typeLabel = {
    house_and_lot: 'House & Lot',
    townhouse: 'Townhouse',
    condo: 'Condo',
    lot_only: 'Lot Only',
    commercial: 'Commercial',
    foreclosed: 'Foreclosed',
  }[prop.property_type] || prop.property_type;

  const price = prop.target_selling_price || prop.asking_price;
  const lines = [
    `PROPERTY TYPE: ${typeLabel}`,
    `LOCATION: ${prop.address}, ${prop.city}${prop.province ? ', ' + prop.province : ''}`,
    `ASKING PRICE: ${price ? phpFmt(price) : 'NEGOTIABLE'}`,
    '',
    'DETAILS:',
  ];
  if (prop.bedrooms) lines.push(`- Bedrooms: ${prop.bedrooms}`);
  if (prop.bathrooms) lines.push(`- Bathrooms: ${prop.bathrooms}`);
  if (prop.lot_area) lines.push(`- Lot Area: ${prop.lot_area} sqm`);
  if (prop.floor_area) lines.push(`- Floor Area: ${prop.floor_area} sqm`);
  if (prop.flood_zone) lines.push(`- Flood Zone: ${prop.flood_zone.charAt(0).toUpperCase() + prop.flood_zone.slice(1)}`);

  if (prop.notes) {
    lines.push('', 'ADDITIONAL INFORMATION:', prop.notes);
  }

  lines.push('', 'Contact us for viewing schedules and more details.');
  return lines.join('\n');
}

function generateEmail(prop) {
  const typeLabel = {
    house_and_lot: 'House & Lot',
    townhouse: 'Townhouse',
    condo: 'Condo Unit',
    lot_only: 'Lot Only',
    commercial: 'Commercial Property',
    foreclosed: 'Foreclosed Property',
  }[prop.property_type] || prop.property_type;

  const price = prop.target_selling_price || prop.asking_price;

  return `Subject: Property Listing — ${typeLabel} For Sale in ${prop.city}

Dear Buyer,

We are pleased to present an excellent real estate opportunity in ${prop.city}${prop.province ? ', ' + prop.province : ''}.

PROPERTY DETAILS
----------------
Type:        ${typeLabel}
Address:     ${prop.address}, ${prop.city}${prop.province ? ', ' + prop.province : ''}
Asking Price: ${price ? phpFmt(price) : 'Price Upon Request'}${prop.bedrooms ? '\nBedrooms:    ' + prop.bedrooms : ''}${prop.bathrooms ? '\nBathrooms:   ' + prop.bathrooms : ''}${prop.lot_area ? '\nLot Area:    ' + prop.lot_area + ' sqm' : ''}${prop.floor_area ? '\nFloor Area:  ' + prop.floor_area + ' sqm' : ''}
Flood Zone:  ${prop.flood_zone ? prop.flood_zone.charAt(0).toUpperCase() + prop.flood_zone.slice(1) : 'Not specified'}

${prop.notes ? 'ADDITIONAL NOTES\n----------------\n' + prop.notes + '\n\n' : ''}This property is being offered in good faith and at a competitive price. We welcome serious inquiries and are happy to arrange a site visit at your earliest convenience.

Please don't hesitate to reach out for more information.

Warm regards,
[Your Name]
[Contact Number]
[Company / Agency Name]`;
}

function generateFlyer(prop) {
  const typeLabel = {
    house_and_lot: 'HOUSE & LOT',
    townhouse: 'TOWNHOUSE',
    condo: 'CONDO UNIT',
    lot_only: 'LOT ONLY',
    commercial: 'COMMERCIAL PROPERTY',
    foreclosed: 'FORECLOSED PROPERTY',
  }[prop.property_type] || prop.property_type.toUpperCase();

  const price = prop.target_selling_price || prop.asking_price;

  const specs = [];
  if (prop.bedrooms) specs.push(`${prop.bedrooms} BR`);
  if (prop.bathrooms) specs.push(`${prop.bathrooms} BA`);
  if (prop.lot_area) specs.push(`${prop.lot_area} sqm LOT`);
  if (prop.floor_area) specs.push(`${prop.floor_area} sqm FLOOR`);

  return `═══════════════════════════════
     🏠 FOR SALE — ${typeLabel}
═══════════════════════════════

📍 ${prop.city}${prop.province ? ', ' + prop.province : ''}
   ${prop.address}

💰 ${price ? phpFmt(price) : 'PRICE NEGOTIABLE'}

${specs.length ? '📐 ' + specs.join(' | ') : ''}
${prop.flood_zone === 'safe' ? '✅ Safe from flooding' : ''}

${prop.notes ? prop.notes : ''}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📞 CONTACT US FOR VIEWING
═══════════════════════════════`;
}

function generateContent(channel, prop) {
  switch (channel) {
    case 'facebook': return generateFacebook(prop);
    case 'olx':
    case 'lamudi': return generateOLX(prop);
    case 'email': return generateEmail(prop);
    case 'flyer': return generateFlyer(prop);
    default: return generateFacebook(prop);
  }
}

// ── Routes ───────────────────────────────────────────────────────────────────

// GET /properties/:propertyId/marketing/listings
router.get('/listings', (req, res, next) => {
  try {
    const db = getDb();
    const prop = getProperty(db, req.params.propertyId, req.user.id);
    if (!prop) return res.status(404).json({ error: 'Property not found' });

    const listings = db.prepare(
      'SELECT * FROM marketing_listings WHERE property_id = ? ORDER BY created_at DESC'
    ).all(req.params.propertyId);

    res.json({ data: listings, count: listings.length });
  } catch (err) {
    next(err);
  }
});

// POST /properties/:propertyId/marketing/generate
// Generates listing text from property data without saving
router.post('/generate', (req, res, next) => {
  try {
    const db = getDb();
    const prop = getProperty(db, req.params.propertyId, req.user.id);
    if (!prop) return res.status(404).json({ error: 'Property not found' });

    const { channel = 'facebook' } = req.body;
    if (!VALID_CHANNELS.includes(channel)) {
      return res.status(400).json({ error: `channel must be one of: ${VALID_CHANNELS.join(', ')}` });
    }

    const content = generateContent(channel, prop);
    res.json({ data: { channel, content } });
  } catch (err) {
    next(err);
  }
});

// POST /properties/:propertyId/marketing/listings
// Save a listing (generated or custom)
router.post('/listings', (req, res, next) => {
  try {
    const db = getDb();
    const prop = getProperty(db, req.params.propertyId, req.user.id);
    if (!prop) return res.status(404).json({ error: 'Property not found' });

    const { channel = 'general', title, content } = req.body;
    if (!content) return res.status(400).json({ error: 'content is required' });
    if (!VALID_CHANNELS.includes(channel)) {
      return res.status(400).json({ error: `channel must be one of: ${VALID_CHANNELS.join(', ')}` });
    }

    const id = uuidv4();
    const listingTitle = title || `${channel.charAt(0).toUpperCase() + channel.slice(1)} Listing`;

    db.prepare(`
      INSERT INTO marketing_listings (id, property_id, channel, title, content)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, req.params.propertyId, channel, listingTitle, content);

    const listing = db.prepare('SELECT * FROM marketing_listings WHERE id = ?').get(id);
    res.status(201).json({ data: listing });
  } catch (err) {
    next(err);
  }
});

// PUT /properties/:propertyId/marketing/listings/:listingId
router.put('/listings/:listingId', (req, res, next) => {
  try {
    const db = getDb();
    const prop = getProperty(db, req.params.propertyId, req.user.id);
    if (!prop) return res.status(404).json({ error: 'Property not found' });

    const listing = db.prepare(
      'SELECT * FROM marketing_listings WHERE id = ? AND property_id = ?'
    ).get(req.params.listingId, req.params.propertyId);
    if (!listing) return res.status(404).json({ error: 'Listing not found' });

    const { title, content, channel } = req.body;
    const updates = {};
    if (title !== undefined) updates.title = title;
    if (content !== undefined) updates.content = content;
    if (channel !== undefined) {
      if (!VALID_CHANNELS.includes(channel)) {
        return res.status(400).json({ error: `channel must be one of: ${VALID_CHANNELS.join(', ')}` });
      }
      updates.channel = channel;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updates.updated_at = new Date().toISOString();
    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE marketing_listings SET ${setClauses} WHERE id = ?`).run(...Object.values(updates), req.params.listingId);

    const updated = db.prepare('SELECT * FROM marketing_listings WHERE id = ?').get(req.params.listingId);
    res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /properties/:propertyId/marketing/listings/:listingId
router.delete('/listings/:listingId', (req, res, next) => {
  try {
    const db = getDb();
    const prop = getProperty(db, req.params.propertyId, req.user.id);
    if (!prop) return res.status(404).json({ error: 'Property not found' });

    const listing = db.prepare(
      'SELECT * FROM marketing_listings WHERE id = ? AND property_id = ?'
    ).get(req.params.listingId, req.params.propertyId);
    if (!listing) return res.status(404).json({ error: 'Listing not found' });

    db.prepare('DELETE FROM marketing_listings WHERE id = ?').run(req.params.listingId);
    res.json({ message: 'Listing deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
