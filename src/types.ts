export interface User { id: number; email: string; full_name: string; is_admin: boolean }

export interface Flight {
  id: number
  flight_number: string
  origin: string
  destination: string
  departure_time: string
  arrival_time: string
  aircraft: string
  base_price: number
}

export type SeatStatus = 'AVAILABLE' | 'HELD' | 'BOOKED'
export type SeatClass = 'BUSINESS' | 'ECONOMY'

export interface Seat {
  id: number
  row: number
  col: string
  label: string
  seat_class: SeatClass
  price: number
  status: SeatStatus
}

export interface Ticket {
  ticket_no: string
  passenger_name: string
  seat: { id: number; label: string; seat_class: SeatClass; price: number }
}

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED'

export interface Booking {
  id: number
  pnr: string
  status: BookingStatus
  total_amount: number
  held_until: string
  created_at: string
  flight: Flight
  tickets: Ticket[]
}

export interface PassengerInput { name: string; seat_id: number }
