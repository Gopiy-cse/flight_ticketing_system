from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Flight, Seat
from ..schemas import SeatOut

router = APIRouter(prefix="/api/flights", tags=["seats"])


@router.get("/{flight_id}/seats", response_model=List[SeatOut])
async def get_seats(flight_id: int, db: Session = Depends(get_db)):
    flight = db.query(Flight).filter(Flight.id == flight_id).first()
    if not flight:
        raise HTTPException(status_code=404, detail="Flight not found")
    seats = (
        db.query(Seat)
        .filter(Seat.flight_id == flight_id)
        .order_by(Seat.row, Seat.column)
        .all()
    )
    return seats
