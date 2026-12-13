import axios from 'axios'

const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:9000',
  timeout: 10000,
})

export default {
  searchFlights: (params) => http.get('/api/flights/search', { params }),
  getFlight:     (id)     => http.get(`/api/flights/${id}`),
  getSeats:      (fid)    => http.get(`/api/flights/${fid}/seats`),
  createHold:    (data)   => http.post('/api/holds', data),
  getHold:       (id)     => http.get(`/api/holds/${id}`),
  releaseHold:   (id)     => http.delete(`/api/holds/${id}`),
  createBooking: (data)   => http.post('/api/bookings', data),
  getBooking:    (ref)    => http.get(`/api/bookings/${ref}`),
  getAddons:     ()       => http.get('/api/addons'),
}
