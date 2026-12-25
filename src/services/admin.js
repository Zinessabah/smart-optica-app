/**
 * Smart Optica — Service Admin (gestion des comptes)
 * Nécessite un token d'admin.
 */

const headers = () => ({
  Authorization: `Bearer ${localStorage.getItem('so_token')}`,
  'Content-Type': 'application/json',
})

import { fetchWithTimeout } from '../core/http'

// Une erreur non JSON (proxy, page HTML 502…) ne doit pas lever un SyntaxError
// à la place du message métier : on retombe sur le libellé fourni.
async function erreurDe(res, fallback) {
  try {
    const body = await res.json()
    return body?.detail || fallback
  } catch {
    return fallback
  }
}
export async function listUsers({ page = 1, per_page = 20, search = '' } = {}) {
  const params = new URLSearchParams({ page, per_page })
  if (search) params.set('search', search)
  const res = await fetchWithTimeout(`/api/admin/users?${params}`, { headers: headers() })
  if (!res.ok) throw new Error(await erreurDe(res, 'Erreur liste'))
  return res.json()
}

export async function createUser(data) {
  const res = await fetchWithTimeout('/api/admin/users', {
    method: 'POST', headers: headers(), body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(await erreurDe(res, 'Erreur création'))
  return res.json()
}

export async function updateUser(id, data) {
  const res = await fetchWithTimeout(`/api/admin/users/${id}`, {
    method: 'PATCH', headers: headers(), body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(await erreurDe(res, 'Erreur modification'))
  return res.json()
}

export async function resetPassword(id, newPassword) {
  const res = await fetchWithTimeout(`/api/admin/users/${id}/reset-password`, {
    method: 'POST', headers: headers(), body: JSON.stringify({ new_password: newPassword }),
  })
  if (!res.ok) throw new Error(await erreurDe(res, 'Erreur reset'))
  return res.json()
}

export async function deleteUser(id) {
  const res = await fetchWithTimeout(`/api/admin/users/${id}`, {
    method: 'DELETE', headers: headers(),
  })
  if (!res.ok) throw new Error(await erreurDe(res, 'Erreur suppression'))
  return true
}
