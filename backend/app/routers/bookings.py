import json
import random
import string

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Booking, Flight, Seat
from ..schemas import BookingCreate, BookingOut

router = APIRouter(prefix="/api/bookings", tags=["bookings"])


def _generate_ref(db: Session) -> str:
    while True:
        ref = "BK" + "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
        if not db.query(Booking).filter(Booking.booking_ref == ref).first():
            return ref


@router.post("", response_model=BookingOut, status_code=201)
async def create_booking(payload: BookingCreate, db: Session = Depends(get_db)):
    flight = db.query(Flight).filter(Flight.id == payload.flight_id).first()
    if not flight:
        raise HTTPException(status_code=404, detail="Flight not found")

    seats = []
    total_price = 0.0
    for seat_num in payload.seat_numbers:
        seat = (
            db.query(Seat)
            .filter(
                Seat.flight_id == payload.flight_id,
                Seat.seat_number == seat_num,
                Seat.status == "available",
            )
            .with_for_update()
            .first()
        )
        if not seat:
            raise HTTPException(status_code=400, detail=f"Seat {seat_num} is unavailable")
        seats.append(seat)
        total_price += flight.price_business if seat.seat_class == "business" else flight.price_economy

    for seat in seats:
        seat.status = "booked"

    booking = Booking(
        booking_ref=_generate_ref(db),
        flight_id=payload.flight_id,
        passenger_name=payload.passenger_name,
        passenger_email=payload.passenger_email,
        passenger_phone=payload.passenger_phone,
        seat_numbers=json.dumps(payload.seat_numbers),
        total_price=total_price,
        status="confirmed",
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


@router.get("/{ref}", response_model=BookingOut)
async def get_booking(ref: str, db: Session = Depends(get_db)):
    booking = db.query(Booking).filter(Booking.booking_ref == ref).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    return booking
