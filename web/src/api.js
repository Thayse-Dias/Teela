const BASE = '/admin/api';
const CSRF_HEADER = 'teela-admin';

async function request(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers['X-Requested-With'] = CSRF_HEADER;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    credentials: 'same-origin',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const err = new Error(data?.error?.message || 'Não foi possível concluir a requisição.');
    err.status = response.status;
    err.code = data?.error?.code || 'erro_requisicao';
    throw err;
  }

  return data;
}

export const getMe = () => request('/me');

export const login = (email, password) =>
  request('/login', { method: 'POST', body: { email, password } });

export const logout = () => request('/logout', { method: 'POST' });

export const getSummary = () => request('/tickets/summary');

export function listTickets(filters = {}) {
  const params = new URLSearchParams();
  for (const [chave, valor] of Object.entries(filters)) {
    if (valor !== undefined && valor !== null && String(valor).trim() !== '') {
      params.set(chave, String(valor).trim());
    }
  }
  const qs = params.toString();
  return request(`/tickets${qs ? `?${qs}` : ''}`);
}

export const getTicket = (id) => request(`/tickets/${id}`);

export const updateTicket = (id, payload) =>
  request(`/tickets/${id}`, { method: 'PATCH', body: payload });