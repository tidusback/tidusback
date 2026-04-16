/* ═══════════════════════════════════════════════════════
   FlipTrack PH — API Client
   Thin fetch wrapper with JWT auth + error handling
════════════════════════════════════════════════════════ */

const API = (() => {
  function getToken() {
    return localStorage.getItem('ft_token');
  }

  function setToken(token) {
    localStorage.setItem('ft_token', token);
  }

  function clearToken() {
    localStorage.removeItem('ft_token');
    localStorage.removeItem('ft_user');
  }

  function getUser() {
    try {
      return JSON.parse(localStorage.getItem('ft_user'));
    } catch (_) {
      return null;
    }
  }

  function setUser(user) {
    localStorage.setItem('ft_user', JSON.stringify(user));
  }

  async function request(method, path, body, isFormData = false) {
    const headers = {};
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (!isFormData) headers['Content-Type'] = 'application/json';

    const opts = { method, headers };
    if (body) opts.body = isFormData ? body : JSON.stringify(body);

    const res = await fetch(path, opts);

    if (res.status === 204) return null;

    const data = await res.json().catch(() => ({ error: 'Invalid server response' }));

    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const get = (path) => request('GET', path);
  const post = (path, body) => request('POST', path, body);
  const put = (path, body) => request('PUT', path, body);
  const del = (path) => request('DELETE', path);

  async function upload(path, formData) {
    return request('POST', path, formData, true);
  }

  return {
    getToken, setToken, clearToken, getUser, setUser,

    // Auth
    auth: {
      login: (email, password) => post('/auth/login', { email, password }),
      register: (name, email, password) => post('/auth/register', { name, email, password }),
      me: () => get('/auth/me'),
      updateProfile: (data) => put('/auth/profile', data),
    },

    // Properties
    properties: {
      list: (params = {}) => {
        const q = new URLSearchParams(params).toString();
        return get(`/properties${q ? '?' + q : ''}`);
      },
      get: (id) => get(`/properties/${id}`),
      create: (data) => post('/properties', data),
      update: (id, data) => put(`/properties/${id}`, data),
      delete: (id) => del(`/properties/${id}`),
      dashboard: () => get('/properties/stats/dashboard'),
    },

    // Due Diligence
    dd: {
      get: (pid) => get(`/properties/${pid}/due-diligence`),
      checklist: (pid) => get(`/properties/${pid}/due-diligence/checklist`),
      create: (pid, data) => post(`/properties/${pid}/due-diligence`, data),
      update: (pid, data) => put(`/properties/${pid}/due-diligence`, data),
    },

    // Renovations
    renovations: {
      list: (pid) => get(`/properties/${pid}/renovations`),
      get: (pid, rid) => get(`/properties/${pid}/renovations/${rid}`),
      create: (pid, data) => post(`/properties/${pid}/renovations`, data),
      update: (pid, rid, data) => put(`/properties/${pid}/renovations/${rid}`, data),
      delete: (pid, rid) => del(`/properties/${pid}/renovations/${rid}`),
      // Items
      listItems: (pid, rid) => get(`/properties/${pid}/renovations/${rid}/items`),
      createItem: (pid, rid, data) => post(`/properties/${pid}/renovations/${rid}/items`, data),
      updateItem: (pid, rid, iid, data) => put(`/properties/${pid}/renovations/${rid}/items/${iid}`, data),
      deleteItem: (pid, rid, iid) => del(`/properties/${pid}/renovations/${rid}/items/${iid}`),
    },

    // Expenses
    expenses: {
      list: (pid) => get(`/properties/${pid}/expenses`),
      create: (pid, data) => post(`/properties/${pid}/expenses`, data),
      update: (pid, eid, data) => put(`/properties/${pid}/expenses/${eid}`, data),
      delete: (pid, eid) => del(`/properties/${pid}/expenses/${eid}`),
      categories: () => get('/properties/x/expenses/categories/list').catch(() => ({ data: [] })),
    },

    // Documents
    documents: {
      list: (pid) => get(`/properties/${pid}/documents`),
      upload: (pid, formData) => upload(`/properties/${pid}/documents/upload`, formData),
      delete: (pid, did) => del(`/properties/${pid}/documents/${did}`),
      checklist: () => get('/properties/x/documents/required/checklist').catch(() => ({ data: [] })),
    },

    // Calculator
    calculator: {
      rule70: (data) => post('/calculator/70-rule', data),
      roi: (data) => post('/calculator/roi', data),
      fullDeal: (data) => post('/calculator/full-deal', data),
      amortization: (data) => post('/calculator/amortization', data),
      holdingCosts: (data) => post('/calculator/holding-costs', data),
      closingCosts: (data) => post('/calculator/closing-costs', data),
    },

    // Comparable Sales (Comps)
    comps: {
      list: (pid) => get(`/properties/${pid}/comps`),
      create: (pid, data) => post(`/properties/${pid}/comps`, data),
      delete: (pid, cid) => del(`/properties/${pid}/comps/${cid}`),
    },

    // Milestones / Timeline
    milestones: {
      list: (pid) => get(`/properties/${pid}/milestones`),
      create: (pid, data) => post(`/properties/${pid}/milestones`, data),
      seed: (pid) => post(`/properties/${pid}/milestones/seed`, {}),
      update: (pid, mid, data) => put(`/properties/${pid}/milestones/${mid}`, data),
      delete: (pid, mid) => del(`/properties/${pid}/milestones/${mid}`),
    },

    // Marketing Plugin
    marketing: {
      list: (pid) => get(`/properties/${pid}/marketing/listings`),
      generate: (pid, channel) => post(`/properties/${pid}/marketing/generate`, { channel }),
      save: (pid, data) => post(`/properties/${pid}/marketing/listings`, data),
      update: (pid, lid, data) => put(`/properties/${pid}/marketing/listings/${lid}`, data),
      delete: (pid, lid) => del(`/properties/${pid}/marketing/listings/${lid}`),
    },
  };
})();
