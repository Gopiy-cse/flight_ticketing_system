import type { Booking, Flight, PassengerInput, Seat, User } from '../types'

const TOKEN_KEY = 'skyline_token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  const token = tokenStore.get()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(`/api${path}`, { ...options, headers })
  if (!res.ok) {
    let detail = res.statusText
    try {
      const data = await res.json()
      if (typeof data.detail === 'string') detail = data.detail
      else if (Array.isArray(data.detail)) detail = data.detail.map((d: any) => d.msg).join('. ')
    } catch { /* non-JSON error body */ }
    throw new ApiError(res.status, detail)
  }
  return res.json() as Promise<T>
}

export const api = {
  register: (email: string, full_name: string, password: string) =>
    request<User>('/auth/register', { method: 'POST', body: JSON.stringify({ email, full_name, password }) }),

  login: (email: string, password: string) =>
    request<{ access_token: string }>('/auth/login', {
      method: 'POST',
      body: new URLSearchParams({ username: email, password }),
    }),

  me: () => request<User>('/auth/me'),

  searchFlights: (origin: string, destination: string, on?: string) => {
    const q = new URLSearchParams({ origin, destination })
    if (on) q.set('on', on)
    return request<Flight[]>(`/flights?${q}`)
  },
  getFlight: (id: number) => request<Flight>(`/flights/${id}`),
  getSeats: (id: number) => request<Seat[]>(`/flights/${id}/seats`),

  createBooking: (flight_id: number, passengers: PassengerInput[]) =>
    request<Booking>('/bookings', { method: 'POST', body: JSON.stringify({ flight_id, passengers }) }),
  getBooking: (id: number) => request<Booking>(`/bookings/${id}`),
  myBookings: () => request<Booking[]>('/bookings'),
}
