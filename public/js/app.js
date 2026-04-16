/* ═══════════════════════════════════════════════════════
   FlipTrack PH — Main SPA
════════════════════════════════════════════════════════ */

// ─── UTILS ───────────────────────────────────────────────────────────────────

function fmt(n) {
  if (n === null || n === undefined) return '—';
  return '₱' + Number(n).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
}

function statusBadge(status) {
  const map = {
    prospecting: ['badge-blue', 'Prospecting'],
    under_negotiation: ['badge-yellow', 'Negotiating'],
    purchased: ['badge-purple', 'Purchased'],
    renovating: ['badge-yellow', 'Renovating'],
    for_sale: ['badge-blue', 'For Sale'],
    sold: ['badge-green', 'Sold'],
    abandoned: ['badge-gray', 'Abandoned'],
  };
  const [cls, label] = map[status] || ['badge-gray', status];
  return `<span class="badge ${cls}">${label}</span>`;
}

function docIcon(mime) {
  if (!mime) return '📄';
  if (mime.startsWith('image/')) return '🖼️';
  if (mime === 'application/pdf') return '📕';
  return '📄';
}

function renovStatusBadge(s) {
  const map = { planned: 'badge-gray', in_progress: 'badge-yellow', on_hold: 'badge-blue', completed: 'badge-green', cancelled: 'badge-red' };
  return `<span class="badge ${map[s] || 'badge-gray'}">${s.replace('_', ' ')}</span>`;
}

// ─── TOAST ───────────────────────────────────────────────────────────────────

function toast(msg, type = 'info') {
  const c = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// ─── LOADING ─────────────────────────────────────────────────────────────────

function setLoading(on) {
  document.getElementById('loading').classList.toggle('hidden', !on);
}

// ─── MODAL ───────────────────────────────────────────────────────────────────

function openModal(title, bodyHtml, onConfirm, confirmText = 'Confirm', danger = false) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  document.getElementById('modal-overlay').classList.remove('hidden');

  const footer = document.createElement('div');
  footer.className = 'modal-footer';
  footer.innerHTML = `
    <button class="btn btn-secondary" id="modal-cancel-btn">Cancel</button>
    <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="modal-confirm-btn">${confirmText}</button>
  `;
  document.getElementById('modal-body').after(footer);

  document.getElementById('modal-cancel-btn').onclick = closeModal;
  document.getElementById('modal-confirm-btn').onclick = () => { closeModal(); onConfirm && onConfirm(); };
}

function openFormModal(title, bodyHtml) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  document.getElementById('modal-overlay').classList.remove('hidden');
  const old = document.querySelector('.modal-footer');
  if (old) old.remove();
}

function closeModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
  const footer = document.querySelector('.modal-footer');
  if (footer) footer.remove();
}

// ─── AUTH ─────────────────────────────────────────────────────────────────────

async function checkAuth() {
  const token = API.getToken();
  if (!token) return showAuthScreen();
  try {
    const res = await API.auth.me();
    API.setUser(res.data);
    showApp(res.data);
  } catch (_) {
    API.clearToken();
    showAuthScreen();
  }
}

function showAuthScreen() {
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('app').classList.add('hidden');
}

function showApp(user) {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  document.getElementById('user-name').textContent = user.name;
  document.getElementById('user-email').textContent = user.email;
  document.getElementById('user-avatar').textContent = user.name.charAt(0).toUpperCase();
  route();
}

function setupAuth() {
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('login-btn');
    btn.disabled = true; btn.textContent = 'Signing in…';
    try {
      const res = await API.auth.login(email, password);
      API.setToken(res.token);
      API.setUser(res.user);
      showApp(res.user);
      toast('Welcome back, ' + res.user.name + '!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false; btn.textContent = 'Sign In';
    }
  });

  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('reg-name').value;
    const email = document.getElementById('reg-email').value;
    const password = document.getElementById('reg-password').value;
    const btn = document.getElementById('register-btn');
    btn.disabled = true; btn.textContent = 'Creating account…';
    try {
      const res = await API.auth.register(name, email, password);
      API.setToken(res.token);
      API.setUser(res.user);
      showApp(res.user);
      toast('Account created! Welcome, ' + res.user.name + '!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false; btn.textContent = 'Create Account';
    }
  });

  document.getElementById('show-register').onclick = (e) => {
    e.preventDefault();
    document.getElementById('login-form').classList.add('hidden');
    document.getElementById('register-form').classList.remove('hidden');
  };
  document.getElementById('show-login').onclick = (e) => {
    e.preventDefault();
    document.getElementById('register-form').classList.add('hidden');
    document.getElementById('login-form').classList.remove('hidden');
  };
  document.getElementById('logout-btn').onclick = () => {
    API.clearToken();
    showAuthScreen();
    toast('Signed out', 'info');
  };
}

// ─── ROUTER ───────────────────────────────────────────────────────────────────

function route() {
  const hash = location.hash.replace('#', '') || 'dashboard';
  const parts = hash.split('/');
  const page = parts[0];
  const id = parts[1];
  const sub = parts[2];

  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });

  const titles = { dashboard: 'Dashboard', properties: 'My Properties', calculator: 'Calculator' };
  document.getElementById('topbar-title').textContent = titles[page] || 'FlipTrack PH';
  document.getElementById('topbar-actions').innerHTML = '';

  if (page === 'dashboard') renderDashboard();
  else if (page === 'properties' && !id) renderProperties();
  else if (page === 'properties' && id === 'new') renderPropertyForm();
  else if (page === 'properties' && id && sub === 'edit') renderPropertyForm(id);
  else if (page === 'properties' && id) renderPropertyDetail(id);
  else if (page === 'calculator') renderCalculator();
  else renderDashboard();
}

window.addEventListener('hashchange', () => {
  if (API.getToken()) route();
});

// ─── PAGE: DASHBOARD ──────────────────────────────────────────────────────────

async function renderDashboard() {
  const content = document.getElementById('page-content');
  const topActions = document.getElementById('topbar-actions');
  topActions.innerHTML = `<a href="#properties/new" class="btn btn-primary btn-sm">+ Add Property</a>`;

  content.innerHTML = `<div class="stats-grid" id="stats-grid">
    ${[1,2,3,4].map(() => `<div class="stat-card"><div class="stat-label">Loading…</div><div class="stat-value">—</div></div>`).join('')}
  </div>
  <div class="card" id="recent-card"><p style="color:var(--text-3)">Loading recent properties…</p></div>`;

  try {
    const [dashRes, propsRes] = await Promise.all([
      API.properties.dashboard(),
      API.properties.list(),
    ]);
    const d = dashRes.data;

    const statusCount = {};
    (d.byStatus || []).forEach(s => { statusCount[s.status] = s.count; });
    const totalProps = Object.values(statusCount).reduce((a, b) => a + b, 0);
    const totalInvested = (d.byStatus || []).reduce((s, r) => s + (r.total_invested || 0), 0);

    document.getElementById('stats-grid').innerHTML = `
      <div class="stat-card">
        <span class="stat-icon">🏠</span>
        <div class="stat-label">Total Properties</div>
        <div class="stat-value">${totalProps}</div>
        <div class="stat-sub">${statusCount.for_sale || 0} for sale · ${statusCount.renovating || 0} renovating</div>
      </div>
      <div class="stat-card">
        <span class="stat-icon">💰</span>
        <div class="stat-label">Total Invested</div>
        <div class="stat-value" style="font-size:18px">${fmt(totalInvested)}</div>
        <div class="stat-sub">${statusCount.purchased || 0} purchased · ${statusCount.prospecting || 0} prospecting</div>
      </div>
      <div class="stat-card">
        <span class="stat-icon">✅</span>
        <div class="stat-label">Flips Completed</div>
        <div class="stat-value">${d.sold?.count || 0}</div>
        <div class="stat-sub">Avg ROI: ${d.sold?.avg_roi ? d.sold.avg_roi.toFixed(1) + '%' : '—'}</div>
      </div>
      <div class="stat-card">
        <span class="stat-icon">📈</span>
        <div class="stat-label">Gross Profit</div>
        <div class="stat-value" style="font-size:18px;color:var(--success)">${fmt(d.sold?.gross_profit)}</div>
        <div class="stat-sub">From sold properties</div>
      </div>
    `;

    const recent = (propsRes.data || []).slice(0, 6);
    document.getElementById('recent-card').innerHTML = `
      <div class="section-header">
        <h3>Recent Properties</h3>
        <a href="#properties" class="btn btn-secondary btn-sm">View all</a>
      </div>
      ${recent.length === 0
        ? `<div class="empty-state"><div class="empty-icon">🏠</div><p>No properties yet</p><small>Add your first deal to get started</small><br><br><a href="#properties/new" class="btn btn-primary">+ Add Property</a></div>`
        : `<div class="properties-grid">${recent.map(propertyCard).join('')}</div>`
      }
    `;
    attachPropertyCardClicks();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ─── PAGE: PROPERTIES ─────────────────────────────────────────────────────────

async function renderProperties() {
  const content = document.getElementById('page-content');
  document.getElementById('topbar-actions').innerHTML = `<a href="#properties/new" class="btn btn-primary btn-sm">+ Add Property</a>`;

  content.innerHTML = `
    <div class="search-bar">
      <input type="text" id="search-input" placeholder="Search by name or city…" />
      <select id="filter-status">
        <option value="">All Statuses</option>
        <option value="prospecting">Prospecting</option>
        <option value="under_negotiation">Negotiating</option>
        <option value="purchased">Purchased</option>
        <option value="renovating">Renovating</option>
        <option value="for_sale">For Sale</option>
        <option value="sold">Sold</option>
        <option value="abandoned">Abandoned</option>
      </select>
      <select id="filter-type">
        <option value="">All Types</option>
        <option value="house_and_lot">House & Lot</option>
        <option value="townhouse">Townhouse</option>
        <option value="condo">Condo</option>
        <option value="foreclosed">Foreclosed</option>
      </select>
    </div>
    <div id="props-container"><p style="color:var(--text-3)">Loading…</p></div>
  `;

  let allProps = [];
  try {
    const res = await API.properties.list();
    allProps = res.data || [];
    renderPropsList(allProps);
    attachPropertyCardClicks();
  } catch (err) {
    toast(err.message, 'error');
  }

  function filterAndRender() {
    const q = document.getElementById('search-input').value.toLowerCase();
    const s = document.getElementById('filter-status').value;
    const t = document.getElementById('filter-type').value;
    const filtered = allProps.filter(p =>
      (!q || p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q)) &&
      (!s || p.status === s) &&
      (!t || p.property_type === t)
    );
    renderPropsList(filtered);
    attachPropertyCardClicks();
  }

  document.getElementById('search-input').addEventListener('input', filterAndRender);
  document.getElementById('filter-status').addEventListener('change', filterAndRender);
  document.getElementById('filter-type').addEventListener('change', filterAndRender);
}

function renderPropsList(props) {
  const c = document.getElementById('props-container');
  if (!props.length) {
    c.innerHTML = `<div class="empty-state"><div class="empty-icon">🏠</div><p>No properties found</p><br><a href="#properties/new" class="btn btn-primary">+ Add Property</a></div>`;
    return;
  }
  c.innerHTML = `<div class="properties-grid">${props.map(propertyCard).join('')}</div>`;
}

function propertyCard(p) {
  return `
    <div class="property-card" data-id="${p.id}">
      <div class="property-card-header">
        <div>
          <div class="property-name">${p.name}</div>
          <div class="property-address">📍 ${p.address}, ${p.city}</div>
        </div>
        ${statusBadge(p.status)}
      </div>
      <div class="property-meta">
        <span class="badge badge-gray">${p.property_type.replace('_', ' ')}</span>
        ${p.source ? `<span class="badge badge-gray">${p.source}</span>` : ''}
        ${p.bedrooms ? `<span class="badge badge-gray">🛏 ${p.bedrooms}BR</span>` : ''}
      </div>
      <div class="property-financials">
        <div class="fin-item"><div class="fin-label">Ask Price</div><div class="fin-value">${fmt(p.asking_price)}</div></div>
        <div class="fin-item"><div class="fin-label">Purchase</div><div class="fin-value">${fmt(p.purchase_price)}</div></div>
        <div class="fin-item"><div class="fin-label">ARV</div><div class="fin-value">${fmt(p.arv)}</div></div>
        <div class="fin-item"><div class="fin-label">Target Sell</div><div class="fin-value">${fmt(p.target_selling_price)}</div></div>
      </div>
    </div>
  `;
}

function attachPropertyCardClicks() {
  document.querySelectorAll('.property-card[data-id]').forEach(card => {
    card.onclick = () => { location.hash = `#properties/${card.dataset.id}`; };
  });
}

// ─── PAGE: PROPERTY FORM ──────────────────────────────────────────────────────

async function renderPropertyForm(id = null) {
  const content = document.getElementById('page-content');
  document.getElementById('topbar-title').textContent = id ? 'Edit Property' : 'Add Property';
  document.getElementById('topbar-actions').innerHTML = `<a href="${id ? '#properties/' + id : '#properties'}" class="btn btn-secondary btn-sm">← Back</a>`;

  let prop = {};
  if (id) {
    try {
      setLoading(true);
      const res = await API.properties.get(id);
      prop = res.data;
    } catch (err) {
      toast(err.message, 'error');
      location.hash = '#properties';
      return;
    } finally {
      setLoading(false);
    }
  }

  content.innerHTML = `
    <div class="card" style="max-width:720px">
      <form id="prop-form">
        <div class="form-section">
          <div class="form-section-title">Basic Information</div>
          <div class="form-group">
            <label>Property Name *</label>
            <input type="text" name="name" value="${prop.name || ''}" placeholder="e.g. Marikina Fixer Upper" required />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Property Type *</label>
              <select name="property_type">
                ${['house_and_lot','townhouse','condo','lot_only','commercial','foreclosed'].map(t =>
                  `<option value="${t}" ${prop.property_type === t ? 'selected' : ''}>${t.replace(/_/g,' ')}</option>`
                ).join('')}
              </select>
            </div>
            <div class="form-group">
              <label>Status *</label>
              <select name="status">
                ${['prospecting','under_negotiation','purchased','renovating','for_sale','sold','abandoned'].map(s =>
                  `<option value="${s}" ${prop.status === s ? 'selected' : ''}>${s.replace(/_/g,' ')}</option>`
                ).join('')}
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Address *</label>
            <input type="text" name="address" value="${prop.address || ''}" placeholder="Street address" required />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>City *</label>
              <input type="text" name="city" value="${prop.city || ''}" placeholder="e.g. Quezon City" required />
            </div>
            <div class="form-group">
              <label>Province</label>
              <input type="text" name="province" value="${prop.province || ''}" placeholder="e.g. Metro Manila" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Source</label>
              <input type="text" name="source" value="${prop.source || ''}" placeholder="e.g. foreclosed, Pag-IBIG" />
            </div>
            <div class="form-group">
              <label>Flood Zone</label>
              <select name="flood_zone">
                <option value="safe" ${prop.flood_zone === 'safe' ? 'selected' : ''}>Safe</option>
                <option value="low" ${prop.flood_zone === 'low' ? 'selected' : ''}>Low Risk</option>
                <option value="moderate" ${prop.flood_zone === 'moderate' ? 'selected' : ''}>Moderate Risk</option>
                <option value="high" ${prop.flood_zone === 'high' ? 'selected' : ''}>High Risk</option>
              </select>
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title">Property Details</div>
          <div class="form-row-3">
            <div class="form-group">
              <label>Lot Area (sqm)</label>
              <input type="number" name="lot_area" value="${prop.lot_area || ''}" placeholder="0" />
            </div>
            <div class="form-group">
              <label>Floor Area (sqm)</label>
              <input type="number" name="floor_area" value="${prop.floor_area || ''}" placeholder="0" />
            </div>
            <div class="form-group">
              <label>Bedrooms</label>
              <input type="number" name="bedrooms" value="${prop.bedrooms || ''}" placeholder="0" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Bathrooms</label>
              <input type="number" name="bathrooms" value="${prop.bathrooms || ''}" placeholder="0" />
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title">Financials</div>
          <div class="form-row">
            <div class="form-group">
              <label>Asking Price (₱)</label>
              <input type="number" name="asking_price" value="${prop.asking_price || ''}" placeholder="0" />
            </div>
            <div class="form-group">
              <label>ARV — After Repair Value (₱)</label>
              <input type="number" name="arv" value="${prop.arv || ''}" placeholder="0" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Purchase Price (₱)</label>
              <input type="number" name="purchase_price" value="${prop.purchase_price || ''}" placeholder="0" />
            </div>
            <div class="form-group">
              <label>Purchase Date</label>
              <input type="date" name="purchase_date" value="${prop.purchase_date ? prop.purchase_date.split('T')[0] : ''}" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Target Selling Price (₱)</label>
              <input type="number" name="target_selling_price" value="${prop.target_selling_price || ''}" placeholder="0" />
            </div>
            <div class="form-group">
              <label>Actual Selling Price (₱)</label>
              <input type="number" name="actual_selling_price" value="${prop.actual_selling_price || ''}" placeholder="0" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Selling Date</label>
              <input type="date" name="selling_date" value="${prop.selling_date ? prop.selling_date.split('T')[0] : ''}" />
            </div>
          </div>
        </div>

        <div class="form-group">
          <label>Notes</label>
          <textarea name="notes" placeholder="Any notes about this property…">${prop.notes || ''}</textarea>
        </div>

        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px">
          <a href="${id ? '#properties/' + id : '#properties'}" class="btn btn-secondary">Cancel</a>
          <button type="submit" class="btn btn-primary" id="save-btn">${id ? 'Save Changes' : 'Add Property'}</button>
        </div>
      </form>
    </div>
  `;

  document.getElementById('prop-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};
    fd.forEach((v, k) => { if (v !== '') data[k] = isNaN(v) || v === '' ? v : Number(v); });

    const btn = document.getElementById('save-btn');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      if (id) {
        await API.properties.update(id, data);
        toast('Property updated!', 'success');
        location.hash = `#properties/${id}`;
      } else {
        const res = await API.properties.create(data);
        toast('Property added!', 'success');
        location.hash = `#properties/${res.data.id}`;
      }
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false; btn.textContent = id ? 'Save Changes' : 'Add Property';
    }
  });
}

// ─── PAGE: PROPERTY DETAIL ────────────────────────────────────────────────────

let currentPropId = null;
let currentTab = 'overview';

async function renderPropertyDetail(id) {
  currentPropId = id;
  const content = document.getElementById('page-content');
  document.getElementById('topbar-actions').innerHTML = `
    <a href="#properties/${id}/edit" class="btn btn-secondary btn-sm">✏️ Edit</a>
    <button class="btn btn-danger btn-sm" id="delete-prop-btn">🗑 Delete</button>
  `;

  content.innerHTML = `<p style="color:var(--text-3)">Loading property…</p>`;
  setLoading(true);

  try {
    const res = await API.properties.get(id);
    const prop = res.data;
    document.getElementById('topbar-title').textContent = prop.name;

    content.innerHTML = `
      <div class="page-header" style="flex-wrap:wrap;gap:10px">
        <div>
          <h2>${prop.name} ${statusBadge(prop.status)}</h2>
          <p style="color:var(--text-2);margin-top:4px">📍 ${prop.address}, ${prop.city}${prop.province ? ', ' + prop.province : ''}</p>
        </div>
      </div>
      <div class="tabs" style="flex-wrap:wrap">
        ${['overview','due_diligence','renovations','expenses','comps','timeline','documents','marketing'].map(t =>
          `<button class="tab-btn ${t === currentTab ? 'active' : ''}" data-tab="${t}">${
            {overview:'Overview',due_diligence:'Due Diligence',renovations:'Renovations',expenses:'Expenses',comps:'Comps / ARV',timeline:'Timeline',documents:'Documents',marketing:'Marketing'}[t]
          }</button>`
        ).join('')}
      </div>
      <div id="tab-content"></div>
    `;

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentTab = btn.dataset.tab;
        renderTab(prop, currentTab);
      });
    });

    renderTab(prop, currentTab);

    document.getElementById('delete-prop-btn').onclick = () => {
      openModal('Delete Property', `<p>Are you sure you want to delete <strong>${prop.name}</strong>? This will delete all related data.</p>`,
        async () => {
          try {
            await API.properties.delete(id);
            toast('Property deleted', 'info');
            location.hash = '#properties';
          } catch (err) { toast(err.message, 'error'); }
        }, 'Delete', true
      );
    };
  } catch (err) {
    toast(err.message, 'error');
    location.hash = '#properties';
  } finally {
    setLoading(false);
  }
}

async function renderTab(prop, tab) {
  const tc = document.getElementById('tab-content');
  tc.innerHTML = `<p style="color:var(--text-3)">Loading…</p>`;

  if (tab === 'overview') renderTabOverview(prop, tc);
  else if (tab === 'due_diligence') renderTabDD(prop.id, tc);
  else if (tab === 'renovations') renderTabRenovations(prop.id, tc);
  else if (tab === 'expenses') renderTabExpenses(prop.id, tc);
  else if (tab === 'comps') renderTabComps(prop, tc);
  else if (tab === 'timeline') renderTabTimeline(prop.id, tc);
  else if (tab === 'documents') renderTabDocuments(prop.id, tc);
  else if (tab === 'marketing') renderTabMarketing(prop, tc);
}

function renderTabOverview(prop, tc) {
  const f = prop.financials || {};
  const bePrice = f.breakEvenSellingPrice;
  const target = prop.target_selling_price;
  const arvPct = prop.purchase_price && prop.arv ? ((prop.purchase_price / prop.arv) * 100).toFixed(1) : null;
  const maxBuy = f.maxBuyingPrice70Rule;
  const paidVsMax = prop.purchase_price && maxBuy
    ? prop.purchase_price <= maxBuy ? 'success' : 'danger'
    : null;

  tc.innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
      <div class="card">
        <div class="form-section-title" style="margin-bottom:12px">Property Details</div>
        <div class="info-grid">
          <div class="info-item"><div class="info-label">Type</div><div class="info-value">${prop.property_type.replace(/_/g,' ')}</div></div>
          <div class="info-item"><div class="info-label">Source</div><div class="info-value">${prop.source || '—'}</div></div>
          <div class="info-item"><div class="info-label">Lot Area</div><div class="info-value">${prop.lot_area ? prop.lot_area + ' sqm' : '—'}</div></div>
          <div class="info-item"><div class="info-label">Floor Area</div><div class="info-value">${prop.floor_area ? prop.floor_area + ' sqm' : '—'}</div></div>
          <div class="info-item"><div class="info-label">Bedrooms</div><div class="info-value">${prop.bedrooms || '—'}</div></div>
          <div class="info-item"><div class="info-label">Bathrooms</div><div class="info-value">${prop.bathrooms || '—'}</div></div>
          <div class="info-item"><div class="info-label">Flood Zone</div><div class="info-value">${prop.flood_zone}</div></div>
          <div class="info-item"><div class="info-label">Purchase Date</div><div class="info-value">${fmtDate(prop.purchase_date)}</div></div>
        </div>
      </div>
      <div class="card">
        <div class="form-section-title" style="margin-bottom:12px">Financial Summary</div>
        <div class="calc-row"><span>Asking Price</span><strong>${fmt(prop.asking_price)}</strong></div>
        <div class="calc-row"><span>Purchase Price</span><strong>${fmt(prop.purchase_price)}</strong></div>
        <div class="calc-row"><span>ARV</span><strong>${fmt(prop.arv)}</strong></div>
        <div class="calc-row"><span>Other Expenses</span><strong>${fmt(f.totalExpenses)}</strong></div>
        <div class="calc-row"><span>Renovation Cost</span><strong>${fmt(f.totalRenovationCost)}</strong></div>
        <div class="calc-row highlight"><span>Total Investment</span><strong>${fmt(f.totalInvestment)}</strong></div>
        ${bePrice ? `<div class="calc-row" style="background:var(--warning-bg,#fff8e1)"><span style="color:var(--warning,#f57c00)">⚠️ Break-even Price (min sell)</span><strong>${fmt(bePrice)}</strong></div>` : ''}
        ${f.projectedNetProfit !== null && f.projectedNetProfit !== undefined
          ? `<div class="calc-row ${f.projectedNetProfit >= 0 ? 'success' : 'danger'}"><span>Projected Net Profit</span><strong>${fmt(f.projectedNetProfit)}</strong></div>`
          : ''}
        ${f.realizedProfit !== null && f.realizedProfit !== undefined
          ? `<div class="calc-row ${f.realizedProfit >= 0 ? 'success' : 'danger'}"><span>Realized Profit</span><strong>${fmt(f.realizedProfit)}</strong></div>`
          : ''}
      </div>
    </div>

    <!-- Deal Scorecard -->
    <div class="card" style="margin-bottom:16px">
      <div class="form-section-title" style="margin-bottom:12px">Deal Scorecard</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px">
        ${maxBuy ? `
          <div class="scorecard-item">
            <div class="scorecard-label">70% Rule</div>
            <div class="scorecard-value ${paidVsMax}">${prop.purchase_price ? (prop.purchase_price <= maxBuy ? '✅ PASS' : '❌ FAIL') : '—'}</div>
            <div class="scorecard-detail">Max: ${fmt(maxBuy)}</div>
          </div>` : ''}
        ${arvPct ? `
          <div class="scorecard-item">
            <div class="scorecard-label">Buy Price / ARV</div>
            <div class="scorecard-value ${parseFloat(arvPct) <= 70 ? 'success' : 'danger'}">${arvPct}%</div>
            <div class="scorecard-detail">Target: ≤ 70%</div>
          </div>` : ''}
        ${bePrice && target ? `
          <div class="scorecard-item">
            <div class="scorecard-label">Selling Room</div>
            <div class="scorecard-value ${target > bePrice ? 'success' : 'danger'}">${fmt(target - bePrice)}</div>
            <div class="scorecard-detail">Target vs Break-even</div>
          </div>` : ''}
        ${prop.arv && target ? `
          <div class="scorecard-item">
            <div class="scorecard-label">Target vs ARV</div>
            <div class="scorecard-value">${((target / prop.arv) * 100).toFixed(0)}%</div>
            <div class="scorecard-detail">of ARV</div>
          </div>` : ''}
      </div>
      <p style="font-size:11px;color:var(--text-3);margin-top:10px">Break-even includes 6% CGT + 5% agent commission. Buyer pays DST (1.5%) + LTT (0.75%) separately.</p>
    </div>

    ${prop.notes ? `<div class="card"><div class="form-section-title">Notes</div><p style="color:var(--text-2);margin-top:8px">${prop.notes}</p></div>` : ''}
  `;
}

async function renderTabDD(pid, tc) {
  try {
    const res = await API.dd.checklist(pid);
    const { checks, summary } = res.data;
    const pct = summary.score.percent;
    const fillClass = pct >= 80 ? 'high' : pct >= 50 ? 'mid' : 'low';

    tc.innerHTML = `
      <div class="card">
        <div class="section-header">
          <h3>Due Diligence Checklist</h3>
          <div style="display:flex;gap:8px">
            <button class="btn btn-secondary btn-sm" id="dd-refresh-btn">🔄 Refresh</button>
            <button class="btn btn-primary btn-sm" id="dd-update-btn">Update Checklist</button>
          </div>
        </div>
        <div style="margin-bottom:16px">
          <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px">
            <span>Completion: <strong>${summary.score.passed}/${summary.score.total}</strong></span>
            <span style="font-weight:600;color:var(--${fillClass === 'high' ? 'success' : fillClass === 'mid' ? 'warning' : 'danger'})">${pct}%</span>
          </div>
          <div class="score-bar"><div class="score-fill ${fillClass}" style="width:${pct}%"></div></div>
        </div>
        <div class="verdict-box ${summary.safeToProceeed ? 'verdict-pass' : 'verdict-fail'}" style="margin-bottom:16px">
          ${summary.verdict}
        </div>
        <div class="checklist">
          ${checks.map(c => `
            <div class="check-item ${c.passed === true ? 'passed' : c.passed === false ? 'failed' : ''}">
              <div class="check-toggle">${c.passed === true ? '✓' : c.passed === false ? '✗' : '?'}</div>
              <div style="flex:1">
                <div class="check-label">${c.label} ${c.critical ? '<span class="check-critical">CRITICAL</span>' : ''}</div>
                <div class="check-desc">${c.description}</div>
                ${c.detail ? `<div style="font-size:12px;color:var(--primary);margin-top:2px">${c.detail}</div>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
      ${res.data.conditionReport && (res.data.conditionReport.structural || res.data.conditionReport.inspectionNotes) ? `
        <div class="card" style="margin-top:12px">
          <div class="section-header" style="margin-bottom:10px"><h4>Condition Report</h4></div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:12px">
            ${['structural','electrical','plumbing','roof'].map(k => {
              const val = res.data.conditionReport[k];
              if (!val) return '';
              const cls = {Good:'badge-green',Fair:'badge-yellow','Needs Work':'badge-red',Poor:'badge-red'}[val] || 'badge-gray';
              return `<div style="text-align:center;padding:10px;background:var(--bg);border-radius:8px;border:1px solid var(--border)">
                <div style="font-size:11px;color:var(--text-2);text-transform:uppercase;margin-bottom:4px">${k}</div>
                <span class="badge ${cls}">${val}</span>
              </div>`;
            }).join('')}
          </div>
          ${res.data.conditionReport.inspectionNotes ? `<p style="font-size:13px;color:var(--text-2)">${res.data.conditionReport.inspectionNotes}</p>` : ''}
        </div>
      ` : ''}
    `;

    document.getElementById('dd-refresh-btn').onclick = () => renderTabDD(pid, tc);
    document.getElementById('dd-update-btn').onclick = () => openDDForm(pid, checks, tc);
  } catch (err) {
    tc.innerHTML = `<div class="card"><p style="color:var(--danger)">${err.message}</p></div>`;
  }
}

async function openDDForm(pid, existingChecks, tc) {
  const boolChecks = [
    'clean_title','seller_verified','no_court_cases','no_undisclosed_liens',
    'updated_taxes','dar_clearance','building_permit_ok',
    'no_boundary_issues','no_occupants','right_of_way','safe_flood_score','physical_inspection',
  ];
  const labels = {
    clean_title:'✅ Clean Title (TCT/CCT verified)',
    seller_verified:'✅ Seller Identity Verified',
    no_court_cases:'✅ No Court Cases / Lis Pendens',
    no_undisclosed_liens:'✅ No Undisclosed Mortgages / Liens',
    updated_taxes:'✅ RPT Updated & Paid',
    dar_clearance:'✅ DAR Clearance (if agri land)',
    building_permit_ok:'✅ Building Permit & Occupancy Cert OK',
    no_boundary_issues:'✅ No Boundary Issues',
    no_occupants:'✅ No Illegal Occupants / Squatters',
    right_of_way:'✅ Right of Way Secured',
    safe_flood_score:'✅ Safe Flood / Hazard Zone',
    physical_inspection:'✅ Physical Inspection Done',
  };

  const ddRes = await API.dd.get(pid).catch(() => ({ data: null }));
  const dd = ddRes.data || {};

  const conditionOpts = ['','Good','Fair','Needs Work','Poor'];

  openFormModal('Update Due Diligence', `
    <form id="dd-form" style="max-height:70vh;overflow-y:auto;padding-right:4px">
      <div class="form-section">
        <div class="form-section-title">Title & Ownership (Critical)</div>
        ${['clean_title','seller_verified','no_court_cases','no_undisclosed_liens'].map(k => `
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
            <input type="checkbox" id="dd_${k}" name="${k}" ${dd[k] ? 'checked' : ''} style="width:18px;height:18px;cursor:pointer" />
            <label for="dd_${k}" style="cursor:pointer;font-weight:500">${labels[k]}</label>
          </div>
        `).join('')}
      </div>
      <div class="form-section">
        <div class="form-section-title">Tax & Compliance</div>
        ${['updated_taxes','dar_clearance','building_permit_ok'].map(k => `
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
            <input type="checkbox" id="dd_${k}" name="${k}" ${dd[k] ? 'checked' : ''} style="width:18px;height:18px;cursor:pointer" />
            <label for="dd_${k}" style="cursor:pointer;font-weight:500">${labels[k]}</label>
          </div>
        `).join('')}
      </div>
      <div class="form-section">
        <div class="form-section-title">Physical & Location</div>
        ${['no_boundary_issues','no_occupants','right_of_way','safe_flood_score','physical_inspection'].map(k => `
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
            <input type="checkbox" id="dd_${k}" name="${k}" ${dd[k] ? 'checked' : ''} style="width:18px;height:18px;cursor:pointer" />
            <label for="dd_${k}" style="cursor:pointer;font-weight:500">${labels[k]}</label>
          </div>
        `).join('')}
      </div>
      <div class="form-section">
        <div class="form-section-title">Title Details</div>
        <div class="form-row">
          <div class="form-group"><label>Title Number</label><input type="text" name="title_number" value="${dd.title_number || ''}" /></div>
          <div class="form-group">
            <label>Title Type</label>
            <select name="title_type">
              ${['','TCT','CCT','OCT','CLOA','Free Patent','Homestead Patent'].map(t => `<option value="${t}" ${dd.title_type === t ? 'selected' : ''}>${t || '— select —'}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Title Verified Date</label><input type="date" name="title_verified_date" value="${dd.title_verified_date ? dd.title_verified_date.split('T')[0] : ''}" /></div>
          <div class="form-group"><label>Tax Declaration No.</label><input type="text" name="tax_declaration_number" value="${dd.tax_declaration_number || ''}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>RPT Updated Year</label><input type="number" name="tax_updated_year" value="${dd.tax_updated_year || ''}" placeholder="e.g. 2025" /></div>
          <div class="form-group"><label>Zoning</label><input type="text" name="zoning" value="${dd.zoning || ''}" placeholder="e.g. R-1 Residential" /></div>
        </div>
        <div class="form-group"><label>Encumbrances / Annotations</label><textarea name="encumbrances" rows="2" placeholder="List any liens, mortgages, adverse claims…">${dd.encumbrances || ''}</textarea></div>
      </div>
      <div class="form-section">
        <div class="form-section-title">Property Condition (from Inspection)</div>
        <div class="form-row">
          <div class="form-group"><label>Structural</label>
            <select name="structural_condition">${conditionOpts.map(o => `<option value="${o}" ${dd.structural_condition === o ? 'selected' : ''}>${o || '— not assessed —'}</option>`).join('')}</select>
          </div>
          <div class="form-group"><label>Electrical</label>
            <select name="electrical_condition">${conditionOpts.map(o => `<option value="${o}" ${dd.electrical_condition === o ? 'selected' : ''}>${o || '— not assessed —'}</option>`).join('')}</select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Plumbing</label>
            <select name="plumbing_condition">${conditionOpts.map(o => `<option value="${o}" ${dd.plumbing_condition === o ? 'selected' : ''}>${o || '— not assessed —'}</option>`).join('')}</select>
          </div>
          <div class="form-group"><label>Roof</label>
            <select name="roof_condition">${conditionOpts.map(o => `<option value="${o}" ${dd.roof_condition === o ? 'selected' : ''}>${o || '— not assessed —'}</option>`).join('')}</select>
          </div>
        </div>
        <div class="form-group"><label>Inspection Notes</label><textarea name="inspection_notes" rows="3" placeholder="Structural issues, defects found, estimated repair needs…">${dd.inspection_notes || ''}</textarea></div>
      </div>
      <div class="modal-footer" style="margin-top:0;padding:0;border:none">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary" id="dd-save-btn">Save Checklist</button>
      </div>
    </form>
  `);

  document.getElementById('dd-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};
    boolChecks.forEach(k => { data[k] = fd.has(k); });
    ['title_number','title_type','title_verified_date','tax_declaration_number','tax_updated_year',
     'encumbrances','zoning','inspection_notes','structural_condition','electrical_condition',
     'plumbing_condition','roof_condition'].forEach(k => {
      const v = fd.get(k);
      if (v !== null && v !== '') data[k] = v;
    });

    const btn = document.getElementById('dd-save-btn');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      if (dd.id) await API.dd.update(pid, data);
      else await API.dd.create(pid, data);
      toast('Due diligence updated!', 'success');
      closeModal();
      renderTabDD(pid, tc);
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false; btn.textContent = 'Save Checklist';
    }
  });
}

async function renderTabRenovations(pid, tc) {
  try {
    const res = await API.renovations.list(pid);
    const projects = res.data || [];

    tc.innerHTML = `
      <div class="section-header">
        <h3>Renovation Projects</h3>
        <button class="btn btn-primary btn-sm" id="add-project-btn">+ Add Project</button>
      </div>
      <div id="projects-list">
        ${projects.length === 0
          ? `<div class="empty-state"><div class="empty-icon">🔨</div><p>No renovation projects yet</p></div>`
          : projects.map(projectCard).join('')
        }
      </div>
    `;

    document.getElementById('add-project-btn').onclick = () => openProjectForm(pid, null, () => renderTabRenovations(pid, tc));

    document.querySelectorAll('.proj-header[data-id]').forEach(el => {
      el.onclick = () => el.nextElementSibling.classList.toggle('hidden');
    });
    document.querySelectorAll('.proj-edit-btn').forEach(btn => {
      btn.onclick = (e) => { e.stopPropagation(); openProjectForm(pid, btn.dataset.id, () => renderTabRenovations(pid, tc)); };
    });
    document.querySelectorAll('.proj-del-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        openModal('Delete Project', `<p>Delete this renovation project?</p>`, async () => {
          try { await API.renovations.delete(pid, btn.dataset.id); toast('Deleted', 'info'); renderTabRenovations(pid, tc); }
          catch (err) { toast(err.message, 'error'); }
        }, 'Delete', true);
      };
    });
    document.querySelectorAll('.add-item-btn').forEach(btn => {
      btn.onclick = (e) => { e.stopPropagation(); openItemForm(pid, btn.dataset.rid, null, () => renderTabRenovations(pid, tc)); };
    });
    document.querySelectorAll('.item-del-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        openModal('Delete Item', `<p>Delete this item?</p>`, async () => {
          try { await API.renovations.deleteItem(pid, btn.dataset.rid, btn.dataset.iid); toast('Deleted', 'info'); renderTabRenovations(pid, tc); }
          catch (err) { toast(err.message, 'error'); }
        }, 'Delete', true);
      };
    });
  } catch (err) {
    tc.innerHTML = `<div class="card"><p style="color:var(--danger)">${err.message}</p></div>`;
  }
}

function projectCard(p) {
  const pct = p.total_budget > 0 ? Math.min(100, (p.actual_spent / p.total_budget) * 100).toFixed(0) : 0;
  return `
    <div class="project-card">
      <div class="project-card-header proj-header" data-id="${p.id}">
        <div style="flex:1">
          <div style="font-weight:600">${p.name}</div>
          <div style="font-size:12px;color:var(--text-2);margin-top:2px">
            Budget: ${fmt(p.total_budget)} · Spent: ${fmt(p.actual_spent)}
            ${p.contractor_name ? ' · ' + p.contractor_name : ''}
          </div>
          <div class="progress-bar" style="width:160px;margin-top:6px"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          ${renovStatusBadge(p.status)}
          <button class="btn-icon proj-edit-btn" data-id="${p.id}" title="Edit">✏️</button>
          <button class="btn-icon proj-del-btn" data-id="${p.id}" title="Delete">🗑</button>
        </div>
      </div>
      <div class="project-card-body hidden" id="proj-body-${p.id}">
        <div class="section-header">
          <span style="font-size:13px;color:var(--text-2)">${p.item_count} items</span>
          <button class="btn btn-secondary btn-sm add-item-btn" data-rid="${p.id}">+ Add Item</button>
        </div>
        <div id="items-${p.id}">
          <p style="color:var(--text-3);font-size:13px">Click a project to expand…</p>
        </div>
      </div>
    </div>
  `;
}

function openProjectForm(pid, projId, onSave) {
  openFormModal(projId ? 'Edit Project' : 'Add Renovation Project', `
    <form id="proj-form">
      <div class="form-group"><label>Project Name *</label><input type="text" name="name" required placeholder="e.g. Kitchen Renovation" /></div>
      <div class="form-row">
        <div class="form-group">
          <label>Status</label>
          <select name="status">
            ${['planned','in_progress','on_hold','completed','cancelled'].map(s =>
              `<option value="${s}">${s.replace('_',' ')}</option>`
            ).join('')}
          </select>
        </div>
        <div class="form-group"><label>Budget (₱)</label><input type="number" name="total_budget" placeholder="0" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Start Date</label><input type="date" name="start_date" /></div>
        <div class="form-group"><label>Target End Date</label><input type="date" name="end_date" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Contractor Name</label><input type="text" name="contractor_name" placeholder="Full name" /></div>
        <div class="form-group"><label>Contractor Contact</label><input type="text" name="contractor_contact" placeholder="Phone / email" /></div>
      </div>
      <div class="form-group"><label>Notes</label><textarea name="notes" placeholder="Any notes…"></textarea></div>
      <div class="modal-footer" style="padding:0;border:none;margin-top:8px">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary" id="proj-save-btn">Save Project</button>
      </div>
    </form>
  `);

  document.getElementById('proj-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};
    fd.forEach((v, k) => { if (v !== '') data[k] = isNaN(v) || v === '' ? v : (k === 'total_budget' ? Number(v) : v); });
    const btn = document.getElementById('proj-save-btn');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      if (projId) await API.renovations.update(pid, projId, data);
      else await API.renovations.create(pid, data);
      toast('Project saved!', 'success');
      closeModal();
      onSave();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false; btn.textContent = 'Save Project';
    }
  });
}

function openItemForm(pid, rid, itemId, onSave) {
  const cats = ['kitchen','bathroom','flooring','painting','roofing','electrical','plumbing','windows_doors','landscaping','structural','hvac','lighting','security','general'];
  openFormModal('Add Renovation Item', `
    <form id="item-form">
      <div class="form-row">
        <div class="form-group">
          <label>Category *</label>
          <select name="category">
            ${cats.map(c => `<option value="${c}">${c.replace(/_/g,' ')}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Status</label>
          <select name="status">
            ${['pending','ordered','in_progress','completed','cancelled'].map(s => `<option value="${s}">${s.replace('_',' ')}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-group"><label>Description *</label><input type="text" name="description" required placeholder="e.g. Floor tiles 60x60" /></div>
      <div class="form-row-3">
        <div class="form-group"><label>Qty</label><input type="number" name="quantity" value="1" min="0.01" step="0.01" /></div>
        <div class="form-group"><label>Unit</label><input type="text" name="unit" value="pc" placeholder="pc, sqm, lot…" /></div>
        <div class="form-group"><label>Unit Cost (₱)</label><input type="number" name="unit_cost" value="0" step="0.01" /></div>
      </div>
      <div class="form-group"><label>Actual Cost (₱)</label><input type="number" name="actual_cost" value="0" step="0.01" /></div>
      <div class="form-group"><label>Notes</label><textarea name="notes" placeholder="Supplier, brand…"></textarea></div>
      <div class="modal-footer" style="padding:0;border:none;margin-top:8px">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary" id="item-save-btn">Add Item</button>
      </div>
    </form>
  `);

  document.getElementById('item-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};
    fd.forEach((v, k) => { data[k] = ['quantity','unit_cost','actual_cost'].includes(k) ? Number(v) : v; });
    const btn = document.getElementById('item-save-btn');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await API.renovations.createItem(pid, rid, data);
      toast('Item added!', 'success');
      closeModal();
      onSave();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false; btn.textContent = 'Add Item';
    }
  });
}

async function renderTabExpenses(pid, tc) {
  try {
    const res = await API.expenses.list(pid);
    const { data: expenses, summary } = res;

    tc.innerHTML = `
      <div class="section-header">
        <h3>Expenses <span style="color:var(--text-3);font-size:13px">(Total: ${fmt(summary.total)})</span></h3>
        <button class="btn btn-primary btn-sm" id="add-expense-btn">+ Add Expense</button>
      </div>
      ${Object.keys(summary.byCategory).length > 0 ? `
        <div class="card" style="margin-bottom:16px">
          <div class="form-section-title" style="margin-bottom:10px">By Category</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            ${Object.entries(summary.byCategory).map(([cat, amt]) =>
              `<div style="background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:8px 12px;font-size:13px">
                <div style="color:var(--text-2);font-size:11px;text-transform:uppercase">${cat.replace(/_/g,' ')}</div>
                <div style="font-weight:700">${fmt(amt)}</div>
              </div>`
            ).join('')}
          </div>
        </div>
      ` : ''}
      <div class="card">
        ${expenses.length === 0
          ? `<div class="empty-state"><div class="empty-icon">💸</div><p>No expenses recorded</p></div>`
          : `<div class="table-wrap"><table>
              <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Amount</th><th></th></tr></thead>
              <tbody>
                ${expenses.map(e => `
                  <tr>
                    <td>${fmtDate(e.date)}</td>
                    <td><span class="badge badge-gray">${e.category.replace(/_/g,' ')}</span></td>
                    <td>${e.description}</td>
                    <td><strong>${fmt(e.amount)}</strong></td>
                    <td><button class="btn-icon exp-del-btn" data-id="${e.id}" title="Delete">🗑</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>`
        }
      </div>
    `;

    document.getElementById('add-expense-btn').onclick = () => openExpenseForm(pid, () => renderTabExpenses(pid, tc));
    document.querySelectorAll('.exp-del-btn').forEach(btn => {
      btn.onclick = () => openModal('Delete Expense', '<p>Delete this expense?</p>', async () => {
        try { await API.expenses.delete(pid, btn.dataset.id); toast('Deleted', 'info'); renderTabExpenses(pid, tc); }
        catch (err) { toast(err.message, 'error'); }
      }, 'Delete', true);
    });
  } catch (err) {
    tc.innerHTML = `<div class="card"><p style="color:var(--danger)">${err.message}</p></div>`;
  }
}

function openExpenseForm(pid, onSave) {
  const cats = ['purchase_price','transfer_tax','documentary_stamp','registration','notary','title_transfer','broker_commission','legal_fees','renovation','materials','labor','permits','utilities','real_property_tax','insurance','marketing','staging','photography','miscellaneous'];
  const today = new Date().toISOString().split('T')[0];

  openFormModal('Add Expense', `
    <form id="expense-form">
      <div class="form-row">
        <div class="form-group">
          <label>Category *</label>
          <select name="category">
            ${cats.map(c => `<option value="${c}">${c.replace(/_/g,' ')}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Date *</label><input type="date" name="date" value="${today}" required /></div>
      </div>
      <div class="form-group"><label>Description *</label><input type="text" name="description" required placeholder="e.g. Cement bags, labor payment…" /></div>
      <div class="form-row">
        <div class="form-group"><label>Amount (₱) *</label><input type="number" name="amount" required placeholder="0" step="0.01" /></div>
        <div class="form-group"><label>Receipt / Ref No.</label><input type="text" name="receipt_ref" placeholder="OR-001…" /></div>
      </div>
      <div class="form-group"><label>Notes</label><textarea name="notes" placeholder="Additional notes…"></textarea></div>
      <div class="modal-footer" style="padding:0;border:none;margin-top:8px">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary" id="exp-save-btn">Add Expense</button>
      </div>
    </form>
  `);

  document.getElementById('expense-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};
    fd.forEach((v, k) => { if (v !== '') data[k] = k === 'amount' ? Number(v) : v; });
    const btn = document.getElementById('exp-save-btn');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await API.expenses.create(pid, data);
      toast('Expense added!', 'success');
      closeModal();
      onSave();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false; btn.textContent = 'Add Expense';
    }
  });
}

async function renderTabDocuments(pid, tc) {
  try {
    const res = await API.documents.list(pid);
    const docs = res.data || [];

    tc.innerHTML = `
      <div class="section-header">
        <h3>Documents & Photos</h3>
      </div>
      <div class="upload-zone" id="upload-zone">
        <div class="upload-icon">📎</div>
        <p><strong>Click to upload</strong> or drag & drop</p>
        <p>Images, PDF, Word documents · Max 10MB</p>
        <input type="file" id="file-input" style="display:none" accept="image/*,.pdf,.doc,.docx" multiple />
      </div>
      <div style="margin-top:12px;margin-bottom:16px" id="upload-type-row" class="hidden">
        <div class="form-row">
          <div class="form-group">
            <label>Document Type</label>
            <select id="doc-type-select">
              ${['photo_before','photo_after','title_ctc','tax_declaration','deed_of_sale','real_property_tax_receipt','building_permit','other'].map(t =>
                `<option value="${t}">${t.replace(/_/g,' ')}</option>`
              ).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Description (optional)</label>
            <input type="text" id="doc-desc" placeholder="e.g. Front view photo" />
          </div>
        </div>
        <button class="btn btn-primary btn-sm" id="upload-confirm-btn">Upload File</button>
        <button class="btn btn-secondary btn-sm" id="upload-cancel-btn" style="margin-left:8px">Cancel</button>
      </div>
      <div class="doc-list" id="doc-list">
        ${docs.length === 0
          ? `<div class="empty-state"><div class="empty-icon">📁</div><p>No documents uploaded yet</p></div>`
          : docs.map(docItem).join('')
        }
      </div>
    `;

    let pendingFile = null;

    const zone = document.getElementById('upload-zone');
    const fileInput = document.getElementById('file-input');
    const typeRow = document.getElementById('upload-type-row');

    zone.onclick = () => fileInput.click();
    fileInput.onchange = (e) => {
      if (e.target.files[0]) {
        pendingFile = e.target.files[0];
        zone.style.borderColor = 'var(--primary)';
        zone.querySelector('p').textContent = `📎 ${pendingFile.name} selected`;
        typeRow.classList.remove('hidden');
      }
    };

    zone.ondragover = (e) => { e.preventDefault(); zone.classList.add('dragging'); };
    zone.ondragleave = () => zone.classList.remove('dragging');
    zone.ondrop = (e) => {
      e.preventDefault();
      zone.classList.remove('dragging');
      if (e.dataTransfer.files[0]) {
        pendingFile = e.dataTransfer.files[0];
        zone.querySelector('p').textContent = `📎 ${pendingFile.name} selected`;
        typeRow.classList.remove('hidden');
      }
    };

    document.getElementById('upload-confirm-btn').onclick = async () => {
      if (!pendingFile) return;
      const fd = new FormData();
      fd.append('file', pendingFile);
      fd.append('doc_type', document.getElementById('doc-type-select').value);
      const desc = document.getElementById('doc-desc').value;
      if (desc) fd.append('description', desc);

      const btn = document.getElementById('upload-confirm-btn');
      btn.disabled = true; btn.textContent = 'Uploading…';
      try {
        await API.documents.upload(pid, fd);
        toast('File uploaded!', 'success');
        renderTabDocuments(pid, tc);
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false; btn.textContent = 'Upload File';
      }
    };

    document.getElementById('upload-cancel-btn').onclick = () => {
      pendingFile = null;
      typeRow.classList.add('hidden');
      zone.style.borderColor = '';
      zone.querySelector('p').textContent = 'Click to upload or drag & drop';
    };

    document.querySelectorAll('.doc-del-btn').forEach(btn => {
      btn.onclick = () => openModal('Delete Document', '<p>Delete this file?</p>', async () => {
        try { await API.documents.delete(pid, btn.dataset.id); toast('Deleted', 'info'); renderTabDocuments(pid, tc); }
        catch (err) { toast(err.message, 'error'); }
      }, 'Delete', true);
    });
  } catch (err) {
    tc.innerHTML = `<div class="card"><p style="color:var(--danger)">${err.message}</p></div>`;
  }
}

function docItem(d) {
  const isImage = d.mime_type && d.mime_type.startsWith('image/');
  const size = d.file_size ? (d.file_size > 1024*1024 ? (d.file_size/1024/1024).toFixed(1)+'MB' : (d.file_size/1024).toFixed(0)+'KB') : '';
  return `
    <div class="doc-item">
      ${isImage && d.url ? `<img src="${d.url}" style="width:48px;height:48px;object-fit:cover;border-radius:6px;flex-shrink:0" />` : `<span class="doc-icon">${docIcon(d.mime_type)}</span>`}
      <div class="doc-info">
        <div class="doc-name">${d.original_name || d.file_name || d.doc_type}</div>
        <div class="doc-meta">${d.doc_type.replace(/_/g,' ')} ${d.description ? '· ' + d.description : ''} ${size ? '· ' + size : ''} · ${fmtDate(d.uploaded_at)}</div>
      </div>
      ${d.url ? `<a href="${d.url}" target="_blank" class="btn btn-secondary btn-sm">View</a>` : ''}
      <button class="btn-icon doc-del-btn" data-id="${d.id}" title="Delete">🗑</button>
    </div>
  `;
}

// ─── TAB: COMPS / ARV ─────────────────────────────────────────────────────────

async function renderTabComps(prop, tc) {
  try {
    const res = await API.comps.list(prop.id);
    const comps = res.data || [];
    const analysis = res.analysis || {};

    tc.innerHTML = `
      <div class="card" style="margin-bottom:12px">
        <div class="section-header">
          <h3>Comparable Sales (Comps)</h3>
          <button class="btn btn-primary btn-sm" id="add-comp-btn">+ Add Comp</button>
        </div>
        <p style="font-size:13px;color:var(--text-2);margin-bottom:12px">
          Record similar recently-sold properties to justify your ARV. Use properties within 1-2km, same type, similar size sold in the last 6 months.
        </p>
        ${analysis.suggestedArv ? `
          <div style="display:flex;gap:16px;flex-wrap:wrap;margin-bottom:12px">
            <div style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:12px 16px">
              <div style="font-size:11px;color:var(--text-2);text-transform:uppercase">Comps-based ARV Estimate</div>
              <div style="font-size:20px;font-weight:700;color:var(--success)">${fmt(analysis.suggestedArv)}</div>
              <div style="font-size:12px;color:var(--text-3)">${analysis.note}</div>
            </div>
            ${prop.arv ? `
              <div style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:12px 16px">
                <div style="font-size:11px;color:var(--text-2);text-transform:uppercase">Your ARV on Record</div>
                <div style="font-size:20px;font-weight:700">${fmt(prop.arv)}</div>
                <div style="font-size:12px;color:${analysis.suggestedArv && Math.abs(analysis.suggestedArv - prop.arv) / prop.arv > 0.1 ? 'var(--warning)' : 'var(--text-3)'}">
                  ${analysis.suggestedArv ? (((analysis.suggestedArv - prop.arv) / prop.arv * 100).toFixed(1) + '% vs comps') : ''}
                </div>
              </div>
            ` : ''}
          </div>
        ` : `<div class="empty-state" style="padding:16px 0"><p>Add comps with floor/lot area to generate an ARV estimate</p></div>`}
      </div>
      <div id="comps-list">
        ${comps.length === 0
          ? `<div class="empty-state"><div class="empty-icon">🏘️</div><p>No comparable sales recorded yet</p><small>Add at least 3 comps for a reliable ARV estimate</small></div>`
          : `<div class="card"><div class="table-wrap"><table>
              <thead><tr><th>Address</th><th>Type</th><th>Sale Price</th><th>Area (sqm)</th><th>₱/sqm</th><th>Sale Date</th><th>Dist</th><th></th></tr></thead>
              <tbody>
                ${comps.map(c => `
                  <tr>
                    <td>${c.address}${c.city ? ', ' + c.city : ''}</td>
                    <td>${c.property_type || '—'}</td>
                    <td><strong>${fmt(c.sale_price)}</strong></td>
                    <td>${c.floor_area || c.lot_area || '—'} ${c.floor_area ? '(floor)' : c.lot_area ? '(lot)' : ''}</td>
                    <td>${c.price_per_sqm ? '₱' + c.price_per_sqm.toLocaleString() : '—'}</td>
                    <td>${c.sale_date ? fmtDate(c.sale_date) : '—'}</td>
                    <td>${c.distance_km ? c.distance_km + 'km' : '—'}</td>
                    <td><button class="btn-icon comp-del-btn" data-id="${c.id}" title="Delete">🗑</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div></div>`
        }
      </div>
    `;

    document.getElementById('add-comp-btn').onclick = () => openCompForm(prop.id, () => renderTabComps(prop, tc));

    document.querySelectorAll('.comp-del-btn').forEach(btn => {
      btn.onclick = () => openModal('Delete Comp', '<p>Delete this comparable sale?</p>', async () => {
        try { await API.comps.delete(prop.id, btn.dataset.id); toast('Deleted', 'info'); renderTabComps(prop, tc); }
        catch (err) { toast(err.message, 'error'); }
      }, 'Delete', true);
    });
  } catch (err) {
    tc.innerHTML = `<div class="card"><p style="color:var(--danger)">${err.message}</p></div>`;
  }
}

function openCompForm(pid, onSave) {
  openFormModal('Add Comparable Sale', `
    <form id="comp-form">
      <div class="form-group"><label>Address *</label><input type="text" name="address" required placeholder="e.g. 123 Rizal St, Brgy. San Jose" /></div>
      <div class="form-row">
        <div class="form-group"><label>City</label><input type="text" name="city" placeholder="e.g. Quezon City" /></div>
        <div class="form-group"><label>Property Type</label>
          <select name="property_type">
            ${['','house_and_lot','townhouse','condo','lot_only'].map(t => `<option value="${t}">${t ? t.replace(/_/g,' ') : '— select —'}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Sale Price (₱) *</label><input type="number" name="sale_price" required placeholder="e.g. 3500000" /></div>
        <div class="form-group"><label>Sale Date</label><input type="date" name="sale_date" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Floor Area (sqm)</label><input type="number" name="floor_area" step="0.01" placeholder="e.g. 80" /></div>
        <div class="form-group"><label>Lot Area (sqm)</label><input type="number" name="lot_area" step="0.01" placeholder="e.g. 100" /></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Bedrooms</label><input type="number" name="bedrooms" placeholder="e.g. 3" /></div>
        <div class="form-group"><label>Distance (km)</label><input type="number" name="distance_km" step="0.1" placeholder="e.g. 0.5" /></div>
      </div>
      <div class="form-group"><label>Condition</label>
        <select name="condition">
          ${['','Move-in Ready','Good','Needs Cosmetic Work','Needs Major Renovation'].map(c => `<option value="${c}">${c || '— select —'}</option>`).join('')}
        </select>
      </div>
      <div class="form-group"><label>Notes</label><textarea name="notes" placeholder="Source, unique features, etc."></textarea></div>
      <div class="modal-footer" style="padding:0;border:none;margin-top:8px">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary" id="comp-save-btn">Add Comp</button>
      </div>
    </form>
  `);

  document.getElementById('comp-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};
    fd.forEach((v, k) => { if (v !== '') data[k] = ['sale_price','floor_area','lot_area','bedrooms','distance_km'].includes(k) ? Number(v) : v; });
    const btn = document.getElementById('comp-save-btn');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await API.comps.create(pid, data);
      toast('Comp added!', 'success');
      closeModal();
      onSave();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false; btn.textContent = 'Add Comp';
    }
  });
}

// ─── TAB: TIMELINE / MILESTONES ───────────────────────────────────────────────

async function renderTabTimeline(pid, tc) {
  try {
    const res = await API.milestones.list(pid);
    const milestones = res.data || [];
    const summary = res.summary || {};
    const today = new Date().toISOString().split('T')[0];

    tc.innerHTML = `
      <div class="card">
        <div class="section-header">
          <h3>Deal Timeline & Milestones</h3>
          <div style="display:flex;gap:8px">
            ${milestones.length === 0 ? `<button class="btn btn-secondary btn-sm" id="seed-milestones-btn">⚡ Auto-fill PH Milestones</button>` : ''}
            <button class="btn btn-primary btn-sm" id="add-milestone-btn">+ Add</button>
          </div>
        </div>
        ${milestones.length > 0 ? `
          <div style="margin-bottom:16px">
            <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px">
              <span>Progress: <strong>${summary.completed}/${summary.total}</strong> milestones done</span>
              <span style="font-weight:600">${summary.progressPercent}%</span>
            </div>
            <div class="score-bar"><div class="score-fill high" style="width:${summary.progressPercent}%"></div></div>
            ${summary.overdue > 0 ? `<p style="color:var(--danger);font-size:12px;margin-top:6px">⚠️ ${summary.overdue} milestone(s) overdue</p>` : ''}
          </div>
        ` : ''}
        <div id="milestones-list">
          ${milestones.length === 0
            ? `<div class="empty-state"><div class="empty-icon">📅</div><p>No milestones yet</p><small>Click "Auto-fill PH Milestones" to add the standard 14-step house flipping timeline</small></div>`
            : milestones.map(m => {
                const isOverdue = m.status === 'pending' && m.target_date && m.target_date < today;
                const statusCls = m.status === 'done' ? 'badge-green' : isOverdue ? 'badge-red' : 'badge-gray';
                const statusLabel = m.status === 'done' ? 'Done' : isOverdue ? 'Overdue' : 'Pending';
                return `
                  <div class="milestone-item ${m.status === 'done' ? 'milestone-done' : ''} ${isOverdue ? 'milestone-overdue' : ''}">
                    <div class="milestone-indicator ${m.status === 'done' ? 'done' : isOverdue ? 'overdue' : ''}">
                      ${m.status === 'done' ? '✓' : isOverdue ? '!' : '○'}
                    </div>
                    <div style="flex:1">
                      <div class="milestone-name">${m.name}</div>
                      <div class="milestone-dates">
                        ${m.target_date ? `Target: ${fmtDate(m.target_date)}` : ''}
                        ${m.actual_date ? ` · Done: ${fmtDate(m.actual_date)}` : ''}
                        ${m.notes ? ` · ${m.notes}` : ''}
                      </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px">
                      <span class="badge ${statusCls}">${statusLabel}</span>
                      <button class="btn-icon milestone-edit-btn" data-id="${m.id}" data-name="${m.name}" data-target="${m.target_date || ''}" data-actual="${m.actual_date || ''}" data-status="${m.status}" data-notes="${m.notes || ''}" title="Edit">✏️</button>
                      <button class="btn-icon milestone-del-btn" data-id="${m.id}" title="Delete">🗑</button>
                    </div>
                  </div>
                `;
              }).join('')
          }
        </div>
      </div>
    `;

    if (document.getElementById('seed-milestones-btn')) {
      document.getElementById('seed-milestones-btn').onclick = async () => {
        try {
          await API.milestones.seed(pid);
          toast('Default milestones added!', 'success');
          renderTabTimeline(pid, tc);
        } catch (err) { toast(err.message, 'error'); }
      };
    }

    document.getElementById('add-milestone-btn').onclick = () => openMilestoneForm(pid, null, () => renderTabTimeline(pid, tc));

    document.querySelectorAll('.milestone-edit-btn').forEach(btn => {
      btn.onclick = () => openMilestoneForm(pid, {
        id: btn.dataset.id, name: btn.dataset.name, target_date: btn.dataset.target,
        actual_date: btn.dataset.actual, status: btn.dataset.status, notes: btn.dataset.notes,
      }, () => renderTabTimeline(pid, tc));
    });

    document.querySelectorAll('.milestone-del-btn').forEach(btn => {
      btn.onclick = () => openModal('Delete Milestone', '<p>Delete this milestone?</p>', async () => {
        try { await API.milestones.delete(pid, btn.dataset.id); toast('Deleted', 'info'); renderTabTimeline(pid, tc); }
        catch (err) { toast(err.message, 'error'); }
      }, 'Delete', true);
    });
  } catch (err) {
    tc.innerHTML = `<div class="card"><p style="color:var(--danger)">${err.message}</p></div>`;
  }
}

function openMilestoneForm(pid, milestone, onSave) {
  const isEdit = !!milestone;
  openFormModal(isEdit ? 'Edit Milestone' : 'Add Milestone', `
    <form id="milestone-form">
      <div class="form-group"><label>Milestone Name *</label><input type="text" name="name" value="${milestone?.name || ''}" required placeholder="e.g. Deed of Sale Signed" /></div>
      <div class="form-row">
        <div class="form-group"><label>Target Date</label><input type="date" name="target_date" value="${milestone?.target_date || ''}" /></div>
        <div class="form-group"><label>Actual Date (when done)</label><input type="date" name="actual_date" value="${milestone?.actual_date || ''}" /></div>
      </div>
      <div class="form-group"><label>Status</label>
        <select name="status">
          <option value="pending" ${(!milestone || milestone.status === 'pending') ? 'selected' : ''}>Pending</option>
          <option value="done" ${milestone?.status === 'done' ? 'selected' : ''}>Done</option>
          <option value="skipped" ${milestone?.status === 'skipped' ? 'selected' : ''}>Skipped</option>
        </select>
      </div>
      <div class="form-group"><label>Notes</label><textarea name="notes" placeholder="Any notes…">${milestone?.notes || ''}</textarea></div>
      <div class="modal-footer" style="padding:0;border:none;margin-top:8px">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary" id="milestone-save-btn">${isEdit ? 'Save' : 'Add Milestone'}</button>
      </div>
    </form>
  `);

  document.getElementById('milestone-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};
    fd.forEach((v, k) => { if (v !== '') data[k] = v; });
    const btn = document.getElementById('milestone-save-btn');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      if (isEdit) await API.milestones.update(pid, milestone.id, data);
      else await API.milestones.create(pid, data);
      toast(isEdit ? 'Milestone updated!' : 'Milestone added!', 'success');
      closeModal();
      onSave();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false; btn.textContent = isEdit ? 'Save' : 'Add Milestone';
    }
  });
}

// ─── PAGE: CALCULATOR ─────────────────────────────────────────────────────────

function renderCalculator() {
  document.getElementById('topbar-title').textContent = 'Calculator';
  const content = document.getElementById('page-content');

  content.innerHTML = `
    <div class="tabs" style="flex-wrap:wrap">
      <button class="tab-btn active" data-ctab="rule70">70% Rule</button>
      <button class="tab-btn" data-ctab="roi">ROI Analysis</button>
      <button class="tab-btn" data-ctab="fulldeal">Full Deal</button>
      <button class="tab-btn" data-ctab="closing">Closing Costs</button>
      <button class="tab-btn" data-ctab="amort">Amortization</button>
    </div>
    <div id="calc-content"></div>
  `;

  document.querySelectorAll('.tab-btn[data-ctab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn[data-ctab]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderCalcTab(btn.dataset.ctab);
    });
  });

  renderCalcTab('rule70');
}

function renderCalcTab(tab) {
  const c = document.getElementById('calc-content');

  if (tab === 'rule70') {
    c.innerHTML = `
      <div class="card" style="max-width:520px">
        <h3 style="margin-bottom:4px">70% Rule Calculator</h3>
        <p style="color:var(--text-2);font-size:13px;margin-bottom:20px">Max Buying Price = (ARV × 70%) − Renovation Cost</p>
        <form id="calc-form">
          <div class="form-group"><label>ARV — After Repair Value (₱) *</label><input type="number" id="c-arv" required placeholder="e.g. 3000000" /></div>
          <div class="form-group"><label>Estimated Renovation Cost (₱) *</label><input type="number" id="c-reno" required placeholder="e.g. 500000" /></div>
          <button type="submit" class="btn btn-primary">Calculate</button>
        </form>
        <div id="rule70-result"></div>
      </div>
    `;
    document.getElementById('calc-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await API.calculator.rule70({ arv: Number(document.getElementById('c-arv').value), renovationCost: Number(document.getElementById('c-reno').value) });
        const d = res.data;
        document.getElementById('rule70-result').innerHTML = `
          <div class="calc-result">
            <div class="calc-result-title">Result</div>
            <div class="calc-row"><span>ARV</span><span>${fmt(d.arv)}</span></div>
            <div class="calc-row"><span>Renovation Cost</span><span>${fmt(d.renovationCost)}</span></div>
            <div class="calc-row highlight"><span>Max Buying Price</span><span>${fmt(d.maxBuyingPrice)}</span></div>
            <div class="calc-row success"><span>Potential Profit</span><span>${fmt(d.potentialProfit)}</span></div>
            <div class="calc-row success"><span>Projected ROI</span><span>${d.roiPercent}%</span></div>
          </div>
          <p style="color:var(--text-3);font-size:12px;margin-top:10px">💡 ${res.explanation.tip}</p>
        `;
      } catch (err) { toast(err.message, 'error'); }
    };
  } else if (tab === 'roi') {
    c.innerHTML = `
      <div class="card" style="max-width:520px">
        <h3 style="margin-bottom:4px">ROI Analyzer</h3>
        <p style="color:var(--text-2);font-size:13px;margin-bottom:20px">Seller pays: 6% CGT + 5% agent commission. Buyer pays separately: 1.5% DST + 0.75% LTT</p>
        <form id="roi-form">
          <div class="form-row">
            <div class="form-group"><label>Purchase Price (₱) *</label><input type="number" id="roi-buy" required placeholder="e.g. 1600000" /></div>
            <div class="form-group"><label>Renovation Cost (₱) *</label><input type="number" id="roi-reno" required placeholder="e.g. 500000" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Selling Price (₱) *</label><input type="number" id="roi-sell" required placeholder="e.g. 3000000" /></div>
            <div class="form-group"><label>Holding Costs (₱)</label><input type="number" id="roi-hold" placeholder="e.g. 50000" /></div>
          </div>
          <button type="submit" class="btn btn-primary">Calculate ROI</button>
        </form>
        <div id="roi-result"></div>
      </div>
    `;
    document.getElementById('roi-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await API.calculator.roi({
          purchasePrice: Number(document.getElementById('roi-buy').value),
          renovationCost: Number(document.getElementById('roi-reno').value),
          sellingPrice: Number(document.getElementById('roi-sell').value),
          holdingCosts: Number(document.getElementById('roi-hold').value || 0),
        });
        const d = res.data;
        document.getElementById('roi-result').innerHTML = `
          <div class="calc-result">
            <div class="calc-result-title">ROI Breakdown</div>
            <div class="calc-row"><span>Purchase Price</span><span>${fmt(d.purchasePrice)}</span></div>
            <div class="calc-row"><span>Renovation + 10% Contingency</span><span>${fmt(d.totalRenovation)}</span></div>
            <div class="calc-row"><span>Holding Costs</span><span>${fmt(d.holdingCosts)}</span></div>
            <div class="calc-row highlight"><span>Total Investment</span><span>${fmt(d.totalInvestment)}</span></div>
            <div class="calc-row"><span>Gross Selling Price</span><span>${fmt(d.sellingPrice)}</span></div>
            <div style="font-size:11px;color:var(--text-3);margin:6px 0 2px 0">SELLER COSTS (deducted from your proceeds)</div>
            <div class="calc-row danger"><span>CGT (6%) — seller pays</span><span>-${fmt(d.sellerCosts ? d.sellerCosts.capitalGainsTax : d.sellingCosts.capitalGainsTax)}</span></div>
            <div class="calc-row danger"><span>Agent Commission (5%) — seller pays</span><span>-${fmt(d.sellerCosts ? d.sellerCosts.agentCommission : d.sellingCosts.agentCommission)}</span></div>
            <div class="calc-row"><span>Net Proceeds</span><span>${fmt(d.netProceeds)}</span></div>
            <div style="font-size:11px;color:var(--text-3);margin:6px 0 2px 0">BUYER COSTS (buyer pays separately)</div>
            <div class="calc-row" style="opacity:0.7"><span>DST (1.5%) — buyer pays</span><span>${fmt(d.buyerCosts ? d.buyerCosts.documentaryStampTax : d.sellingCosts.transferTax)}</span></div>
            <div class="calc-row" style="opacity:0.7"><span>Local Transfer Tax (0.75%) — buyer pays</span><span>${fmt(d.buyerCosts ? d.buyerCosts.localTransferTax : 0)}</span></div>
            <div class="calc-row ${d.isProfitable ? 'success' : 'danger'} highlight">
              <span>Net Profit</span><span>${fmt(d.netProfit)}</span>
            </div>
            <div class="calc-row ${d.isProfitable ? 'success' : 'danger'}">
              <span>ROI</span><span>${d.roiPercent}%</span>
            </div>
          </div>
          <div class="verdict-box ${d.isProfitable ? 'verdict-pass' : 'verdict-fail'}" style="margin-top:12px">
            ${d.isProfitable ? '✅ Profitable deal!' : '❌ Not profitable at this price'}
          </div>
        `;
      } catch (err) { toast(err.message, 'error'); }
    };
  } else if (tab === 'fulldeal') {
    c.innerHTML = `
      <div class="card" style="max-width:520px">
        <h3 style="margin-bottom:4px">Full Deal Analyzer</h3>
        <p style="color:var(--text-2);font-size:13px;margin-bottom:20px">70% Rule check + ROI + Holding costs all-in-one</p>
        <form id="fd-form">
          <div class="form-row">
            <div class="form-group"><label>Asking Price (₱) *</label><input type="number" id="fd-ask" required placeholder="e.g. 2000000" /></div>
            <div class="form-group"><label>ARV (₱) *</label><input type="number" id="fd-arv" required placeholder="e.g. 3500000" /></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Renovation Cost (₱) *</label><input type="number" id="fd-reno" required placeholder="e.g. 600000" /></div>
            <div class="form-group"><label>Months to Hold</label><input type="number" id="fd-months" value="6" min="1" /></div>
          </div>
          <button type="submit" class="btn btn-primary">Analyze Deal</button>
        </form>
        <div id="fd-result"></div>
      </div>
    `;
    document.getElementById('fd-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await API.calculator.fullDeal({
          askingPrice: Number(document.getElementById('fd-ask').value),
          arv: Number(document.getElementById('fd-arv').value),
          renovationCost: Number(document.getElementById('fd-reno').value),
          monthsHeld: Number(document.getElementById('fd-months').value),
        });
        const d = res.data;
        const pass = d.dealAnalysis.passesRule;
        document.getElementById('fd-result').innerHTML = `
          <div class="verdict-box ${pass ? 'verdict-pass' : 'verdict-fail'}" style="margin-top:16px">
            ${pass ? '✅' : '❌'} ${d.dealAnalysis.verdict}
          </div>
          <div class="calc-result" style="margin-top:12px">
            <div class="calc-result-title">70% Rule</div>
            <div class="calc-row"><span>Asking Price</span><span>${fmt(d.dealAnalysis.askingPrice)}</span></div>
            <div class="calc-row ${pass ? 'success' : 'danger'}"><span>Max Buying Price</span><span>${fmt(d.dealAnalysis.maxBuyingPrice)}</span></div>
            ${!pass ? `<div class="calc-row danger"><span>Overpaid</span><span>${fmt(d.dealAnalysis.overpaidAmount)}</span></div>` : ''}
          </div>
          <div class="calc-result" style="margin-top:12px">
            <div class="calc-result-title">Projected ROI (selling at 95% ARV)</div>
            <div class="calc-row"><span>Total Investment</span><span>${fmt(d.projectedROI.totalInvestment)}</span></div>
            <div class="calc-row"><span>Holding Costs (${document.getElementById('fd-months').value} mo)</span><span>${fmt(d.holdingCosts.totalHoldingCost)}</span></div>
            <div class="calc-row ${d.projectedROI.isProfitable ? 'success' : 'danger'} highlight">
              <span>Net Profit</span><span>${fmt(d.projectedROI.netProfit)}</span>
            </div>
            <div class="calc-row ${d.projectedROI.isProfitable ? 'success' : 'danger'}">
              <span>ROI</span><span>${d.projectedROI.roiPercent}%</span>
            </div>
          </div>
        `;
      } catch (err) { toast(err.message, 'error'); }
    };
  } else if (tab === 'closing') {
    c.innerHTML = `
      <div class="card" style="max-width:580px">
        <h3 style="margin-bottom:4px">PH Closing Costs Calculator</h3>
        <p style="color:var(--text-2);font-size:13px;margin-bottom:16px">Full breakdown of who pays what in a Philippine real estate transaction. Uses BIR zonal value when higher.</p>
        <div style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:12px;margin-bottom:16px;font-size:12px;color:var(--text-2)">
          <strong>📌 PH Tax Rules:</strong><br>
          SELLER pays: CGT (6%) + Agent Commission (5%)<br>
          BUYER pays: DST (1.5%) + Local Transfer Tax (0.75%) + Registration Fee + Notarial Fee<br>
          Tax base = HIGHER of selling price or BIR zonal value
        </div>
        <form id="closing-form">
          <div class="form-group"><label>Selling Price (₱) *</label><input type="number" id="cc-sell" required placeholder="e.g. 3500000" /></div>
          <div class="form-group">
            <label>BIR Zonal Value (₱) <span style="color:var(--text-3);font-weight:400">(optional — get from BIR or Registry of Deeds)</span></label>
            <input type="number" id="cc-zonal" placeholder="Leave blank if unknown — defaults to selling price" />
          </div>
          <div class="form-group">
            <label>Agent Commission (%)</label>
            <input type="number" id="cc-comm" value="5" step="0.5" min="0" max="10" />
          </div>
          <button type="submit" class="btn btn-primary">Calculate</button>
        </form>
        <div id="closing-result"></div>
      </div>
    `;
    document.getElementById('closing-form').onsubmit = async (e) => {
      e.preventDefault();
      const sell = Number(document.getElementById('cc-sell').value);
      const zonal = document.getElementById('cc-zonal').value ? Number(document.getElementById('cc-zonal').value) : undefined;
      const comm = Number(document.getElementById('cc-comm').value) / 100;
      try {
        const params = { sellingPrice: sell, agentCommissionRate: comm };
        if (zonal) params.zonalValue = zonal;
        const res = await API.calculator.closingCosts(params);
        const d = res.data;
        document.getElementById('closing-result').innerHTML = `
          <div style="background:var(--warning-bg,#fff8e1);border:1px solid var(--warning,#f57c00);border-radius:8px;padding:10px 12px;margin:14px 0;font-size:13px">
            ℹ️ ${d.taxBaseNote}
          </div>
          <div class="calc-result">
            <div class="calc-result-title" style="background:var(--danger-bg,#fff0f0);color:var(--danger)">Seller Pays (from your proceeds)</div>
            <div class="calc-row danger"><span>Capital Gains Tax (6% of ${fmt(d.taxBase)})</span><span>-${fmt(d.sellerPays.capitalGainsTax)}</span></div>
            <div class="calc-row danger"><span>Agent Commission (${(comm*100).toFixed(1)}%)</span><span>-${fmt(d.sellerPays.agentCommission)}</span></div>
            <div class="calc-row danger highlight"><span>Total Seller Costs</span><span>-${fmt(d.sellerPays.total)}</span></div>
            <div class="calc-row success highlight"><span>Net Proceeds to Seller</span><span>${fmt(d.netProceedsForSeller)}</span></div>
          </div>
          <div class="calc-result" style="margin-top:12px">
            <div class="calc-result-title" style="background:var(--blue-bg,#e8f4fd);color:var(--primary)">Buyer Pays (on top of purchase price)</div>
            <div class="calc-row"><span>Documentary Stamp Tax (1.5%)</span><span>${fmt(d.buyerPays.documentaryStampTax)}</span></div>
            <div class="calc-row"><span>Local Transfer Tax (0.75%)</span><span>${fmt(d.buyerPays.localTransferTax)}</span></div>
            <div class="calc-row"><span>Registration Fee (LRA est.)</span><span>${fmt(d.buyerPays.registrationFee)}</span></div>
            <div class="calc-row"><span>Notarial Fee (~0.1%)</span><span>${fmt(d.buyerPays.notarialFee)}</span></div>
            <div class="calc-row highlight"><span>Total Buyer Costs</span><span>${fmt(d.buyerPays.total)}</span></div>
          </div>
          <div class="calc-result" style="margin-top:12px">
            <div class="calc-row highlight"><span>Grand Total (All Transaction Costs)</span><span>${fmt(d.grandTotal)}</span></div>
          </div>
          <p style="font-size:11px;color:var(--text-3);margin-top:10px">* Registration fee is approximate based on LRA schedule. Actual rates may vary by LGU. Always confirm with a licensed broker or lawyer.</p>
        `;
      } catch (err) { toast(err.message, 'error'); }
    };
  } else if (tab === 'amort') {
    c.innerHTML = `
      <div class="card" style="max-width:520px">
        <h3 style="margin-bottom:4px">Loan Amortization</h3>
        <p style="color:var(--text-2);font-size:13px;margin-bottom:20px">Estimate monthly payment for Pag-IBIG or bank financing</p>
        <form id="amort-form">
          <div class="form-group"><label>Loan Amount (₱) *</label><input type="number" id="am-loan" required placeholder="e.g. 2000000" /></div>
          <div class="form-row">
            <div class="form-group"><label>Annual Interest Rate (%) *</label><input type="number" id="am-rate" required placeholder="e.g. 6.5" step="0.01" /></div>
            <div class="form-group"><label>Term (Years) *</label><input type="number" id="am-years" required placeholder="e.g. 20" /></div>
          </div>
          <p style="font-size:12px;color:var(--text-3);margin-bottom:12px">Pag-IBIG rate: ~6.5%-11.5% depending on term. Bank rates vary.</p>
          <button type="submit" class="btn btn-primary">Calculate</button>
        </form>
        <div id="amort-result"></div>
      </div>
    `;
    document.getElementById('amort-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await API.calculator.amortization({
          loanAmount: Number(document.getElementById('am-loan').value),
          annualInterestRate: Number(document.getElementById('am-rate').value),
          termYears: Number(document.getElementById('am-years').value),
        });
        const d = res.data;
        document.getElementById('amort-result').innerHTML = `
          <div class="calc-result">
            <div class="calc-result-title">Amortization Schedule</div>
            <div class="calc-row"><span>Loan Amount</span><span>${fmt(d.loanAmount)}</span></div>
            <div class="calc-row"><span>Annual Rate</span><span>${d.annualInterestRate}%</span></div>
            <div class="calc-row"><span>Term</span><span>${d.termYears} years (${d.termYears * 12} months)</span></div>
            <div class="calc-row highlight"><span>Monthly Payment</span><span>${fmt(d.monthlyAmortization)}</span></div>
            <div class="calc-row"><span>Total Payment</span><span>${fmt(d.totalPayment)}</span></div>
            <div class="calc-row danger"><span>Total Interest</span><span>${fmt(d.totalInterest)}</span></div>
          </div>
        `;
      } catch (err) { toast(err.message, 'error'); }
    };
  }
}

// ─── TAB: MARKETING ───────────────────────────────────────────────────────────

const CHANNEL_LABELS = {
  facebook: 'Facebook / Social Media',
  olx: 'OLX Listing',
  lamudi: 'Lamudi Listing',
  email: 'Email Template',
  flyer: 'Flyer Text',
  general: 'General',
};

async function renderTabMarketing(prop, tc) {
  tc.innerHTML = `<p style="color:var(--text-3)">Loading…</p>`;
  try {
    const res = await API.marketing.list(prop.id);
    const listings = res.data || [];
    renderMarketingUI(prop, tc, listings);
  } catch (err) {
    tc.innerHTML = `<div class="card"><p style="color:var(--danger)">${err.message}</p></div>`;
  }
}

function renderMarketingUI(prop, tc, listings) {
  tc.innerHTML = `
    <div class="section-header" style="margin-bottom:16px">
      <h3>Marketing Materials</h3>
      <button class="btn btn-primary btn-sm" id="gen-listing-btn">+ Generate Listing</button>
    </div>
    <div id="marketing-listings">
      ${listings.length === 0
        ? `<div class="empty-state"><div class="empty-icon">📢</div><p>No marketing materials yet</p><small>Generate a listing for Facebook, OLX, email, or a flyer</small></div>`
        : listings.map(marketingListingCard).join('')
      }
    </div>
  `;

  document.getElementById('gen-listing-btn').onclick = () => openGenerateModal(prop, tc);

  document.querySelectorAll('.mkt-edit-btn').forEach(btn => {
    btn.onclick = () => openEditListingModal(prop, btn.dataset.id, tc);
  });

  document.querySelectorAll('.mkt-del-btn').forEach(btn => {
    btn.onclick = () => {
      openModal('Delete Listing', `<p>Delete this marketing listing?</p>`, async () => {
        try {
          await API.marketing.delete(prop.id, btn.dataset.id);
          toast('Listing deleted', 'info');
          renderTabMarketing(prop, tc);
        } catch (err) { toast(err.message, 'error'); }
      }, 'Delete', true);
    };
  });

  document.querySelectorAll('.mkt-copy-btn').forEach(btn => {
    btn.onclick = async () => {
      const textarea = document.getElementById('mkt-content-' + btn.dataset.id);
      if (!textarea) return;
      try {
        await navigator.clipboard.writeText(textarea.value);
        toast('Copied to clipboard!', 'success');
      } catch (_) {
        textarea.select();
        document.execCommand('copy');
        toast('Copied!', 'success');
      }
    };
  });
}

function marketingListingCard(l) {
  const channelLabel = CHANNEL_LABELS[l.channel] || l.channel;
  const channelIcon = { facebook: '📘', olx: '🛒', lamudi: '🏡', email: '📧', flyer: '📄', general: '📝' }[l.channel] || '📝';
  return `
    <div class="card" style="margin-bottom:12px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">
        <div>
          <span style="font-weight:600">${l.title}</span>
          <span class="badge badge-blue" style="margin-left:8px">${channelIcon} ${channelLabel}</span>
          <div style="font-size:12px;color:var(--text-3);margin-top:2px">Saved ${fmtDate(l.created_at)}</div>
        </div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-secondary btn-sm mkt-copy-btn" data-id="${l.id}" title="Copy to clipboard">Copy</button>
          <button class="btn-icon mkt-edit-btn" data-id="${l.id}" title="Edit">✏️</button>
          <button class="btn-icon mkt-del-btn" data-id="${l.id}" title="Delete">🗑</button>
        </div>
      </div>
      <textarea id="mkt-content-${l.id}" style="width:100%;min-height:160px;font-family:monospace;font-size:13px;background:var(--bg-2,#f8f9fa);border:1px solid var(--border);border-radius:6px;padding:10px;resize:vertical" readonly>${escapeHtml(l.content)}</textarea>
    </div>
  `;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openGenerateModal(prop, tc) {
  openFormModal('Generate Marketing Listing', `
    <form id="gen-form">
      <div class="form-group">
        <label>Channel / Platform</label>
        <select name="channel" id="gen-channel">
          <option value="facebook">📘 Facebook / Social Media</option>
          <option value="olx">🛒 OLX Listing</option>
          <option value="lamudi">🏡 Lamudi Listing</option>
          <option value="email">📧 Email Template</option>
          <option value="flyer">📄 Flyer Text</option>
          <option value="general">📝 General</option>
        </select>
      </div>
      <div id="gen-preview" style="display:none">
        <div class="form-group">
          <label>Generated Content <small style="color:var(--text-3)">(editable)</small></label>
          <textarea id="gen-content" style="width:100%;min-height:200px;font-family:monospace;font-size:13px;background:var(--bg-2,#f8f9fa);border:1px solid var(--border);border-radius:6px;padding:10px;resize:vertical"></textarea>
        </div>
        <div class="form-group">
          <label>Listing Title</label>
          <input type="text" id="gen-title" placeholder="e.g. Facebook Post — Marikina Fixer Upper" />
        </div>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="button" class="btn btn-secondary" id="gen-preview-btn">Preview</button>
        <button type="button" class="btn btn-primary hidden" id="gen-save-btn">Save Listing</button>
      </div>
    </form>
  `);

  document.getElementById('gen-preview-btn').onclick = async () => {
    const channel = document.getElementById('gen-channel').value;
    const btn = document.getElementById('gen-preview-btn');
    btn.disabled = true; btn.textContent = 'Generating…';
    try {
      const res = await API.marketing.generate(prop.id, channel);
      document.getElementById('gen-content').value = res.data.content;
      document.getElementById('gen-title').value = (CHANNEL_LABELS[channel] || channel) + ' — ' + prop.name;
      document.getElementById('gen-preview').style.display = '';
      document.getElementById('gen-save-btn').classList.remove('hidden');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false; btn.textContent = 'Preview';
    }
  };

  document.getElementById('gen-save-btn').onclick = async () => {
    const channel = document.getElementById('gen-channel').value;
    const content = document.getElementById('gen-content').value.trim();
    const title = document.getElementById('gen-title').value.trim() || (CHANNEL_LABELS[channel] + ' — ' + prop.name);
    const btn = document.getElementById('gen-save-btn');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await API.marketing.save(prop.id, { channel, title, content });
      toast('Listing saved!', 'success');
      closeModal();
      renderTabMarketing(prop, tc);
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false; btn.textContent = 'Save Listing';
    }
  };
}

async function openEditListingModal(prop, listingId, tc) {
  // fetch all listings, find the one
  let listing;
  try {
    const res = await API.marketing.list(prop.id);
    listing = (res.data || []).find(l => l.id === listingId);
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  if (!listing) return;

  openFormModal('Edit Listing', `
    <form id="edit-mkt-form">
      <div class="form-group">
        <label>Title</label>
        <input type="text" id="edit-mkt-title" value="${escapeHtml(listing.title)}" />
      </div>
      <div class="form-group">
        <label>Channel</label>
        <select id="edit-mkt-channel">
          ${Object.entries(CHANNEL_LABELS).map(([v, l]) =>
            `<option value="${v}" ${listing.channel === v ? 'selected' : ''}>${l}</option>`
          ).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Content</label>
        <textarea id="edit-mkt-content" style="width:100%;min-height:200px;font-family:monospace;font-size:13px;background:var(--bg-2,#f8f9fa);border:1px solid var(--border);border-radius:6px;padding:10px;resize:vertical">${escapeHtml(listing.content)}</textarea>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" id="edit-mkt-save-btn">Save Changes</button>
      </div>
    </form>
  `);

  document.getElementById('edit-mkt-save-btn').onclick = async () => {
    const title = document.getElementById('edit-mkt-title').value.trim();
    const channel = document.getElementById('edit-mkt-channel').value;
    const content = document.getElementById('edit-mkt-content').value.trim();
    const btn = document.getElementById('edit-mkt-save-btn');
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      await API.marketing.update(prop.id, listingId, { title, channel, content });
      toast('Listing updated!', 'success');
      closeModal();
      renderTabMarketing(prop, tc);
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false; btn.textContent = 'Save Changes';
    }
  };
}

// ─── SIDEBAR TOGGLE ───────────────────────────────────────────────────────────

function setupSidebar() {
  document.getElementById('sidebar-toggle').onclick = () => {
    document.getElementById('sidebar').classList.toggle('open');
  };
  document.getElementById('sidebar-close').onclick = () => {
    document.getElementById('sidebar').classList.remove('open');
  };
  // Close on nav click (mobile)
  document.querySelectorAll('.nav-item').forEach(el => {
    el.addEventListener('click', () => document.getElementById('sidebar').classList.remove('open'));
  });
  // Close on outside click (mobile)
  document.getElementById('modal-close').onclick = closeModal;
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-overlay')) closeModal();
  });
}

// ─── INIT ─────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  setupAuth();
  setupSidebar();
  checkAuth();
});
