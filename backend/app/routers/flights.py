from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Flight, Seat
from ..schemas import FlightDetail, FlightSummary

router = APIRouter(prefix="/api/flights", tags=["flights"])


@router.get("/search", response_model=List[FlightSummary])
async def search_flights(
    from_code: str = Query(..., alias="from"),
    to: str = Query(...),
    date: str = Query(...),
    passengers: int = Query(1, ge=1, le=9),
    db: Session = Depends(get_db),
):
    try:
        search_date = datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date. Use YYYY-MM-DD.")

    start = search_date.replace(hour=0, minute=0, second=0, microsecond=0)
    end = search_date.replace(hour=23, minute=59, second=59, microsecond=999999)

    flights = (
        db.query(Flight)
        .filter(
            Flight.origin == from_code.upper(),
            Flight.destination == to.upper(),
            Flight.departure_time >= start,
            Flight.departure_time <= end,
            Flight.status != "cancelled",
        )
        .all()
    )

    result = []
    for f in flights:
        avail_eco = (
            db.query(func.count(Seat.id))
            .filter(Seat.flight_id == f.id, Seat.seat_class == "economy", Seat.status == "available")
            .scalar()
        )
        avail_biz = (
            db.query(func.count(Seat.id))
            .filter(Seat.flight_id == f.id, Seat.seat_class == "business", Seat.status == "available")
            .scalar()
        )
        if avail_eco + avail_biz >= passengers:
            duration = int((f.arrival_time - f.departure_time).total_seconds() / 60)
            result.append(
                FlightSummary(
                    id=f.id,
                    flight_number=f.flight_number,
                    origin=f.origin,
                    origin_name=f.origin_name,
                    destination=f.destination,
                    destination_name=f.destination_name,
                    departure_time=f.departure_time,
                    arrival_time=f.arrival_time,
                    aircraft_type=f.aircraft_type,
                    price_economy=f.price_economy,
                    price_business=f.price_business,
                    status=f.status,
                    available_economy=avail_eco,
                    available_business=avail_biz,
                    duration_minutes=duration,
                )
            )
    return result


@router.get("/{flight_id}", response_model=FlightDetail)
async def get_flight(flight_id: int, db: Session = Depends(get_db)):
    flight = db.query(Flight).filter(Flight.id == flight_id).first()
    if not flight:
        raise HTTPException(status_code=404, detail="Flight not found")
    return flight
