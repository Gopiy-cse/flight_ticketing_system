from datetime import datetime
from .database import engine, SessionLocal
from .models import Base, Booking, Flight, Seat


def _create_seats(db, flight_id: int):
    seats = []
    # Business: rows 1-5, 2+2 layout (A B _ D E)
    for row in range(1, 6):
        for col in ["A", "B", "D", "E"]:
            seats.append(
                Seat(
                    flight_id=flight_id,
                    row=row,
                    column=col,
                    seat_number=f"{row}{col}",
                    seat_class="business",
                    status="available",
                )
            )
    # Economy: rows 6-30, 3+3 layout (A B C _ D E F)
    for row in range(6, 31):
        for col in ["A", "B", "C", "D", "E", "F"]:
            seats.append(
                Seat(
                    flight_id=flight_id,
                    row=row,
                    column=col,
                    seat_number=f"{row}{col}",
                    seat_class="economy",
                    status="available",
                )
            )
    db.bulk_save_objects(seats)


FLIGHTS = [
    # ── DEL ↔ BOM ──────────────────────────────────────────────────────────
    dict(flight_number="AI-101", origin="DEL", origin_name="New Delhi",
         destination="BOM", destination_name="Mumbai",
         departure_time=datetime(2026, 12, 10, 6, 0),
         arrival_time=datetime(2026, 12, 10, 8, 10),
         price_economy=4999.0, price_business=13999.0),
    dict(flight_number="AI-103", origin="DEL", origin_name="New Delhi",
         destination="BOM", destination_name="Mumbai",
         departure_time=datetime(2026, 12, 10, 14, 30),
         arrival_time=datetime(2026, 12, 10, 16, 40),
         price_economy=5499.0, price_business=14999.0),
    dict(flight_number="AI-102", origin="BOM", origin_name="Mumbai",
         destination="DEL", destination_name="New Delhi",
         departure_time=datetime(2026, 12, 10, 9, 30),
         arrival_time=datetime(2026, 12, 10, 11, 40),
         price_economy=4999.0, price_business=13999.0),
    dict(flight_number="AI-105", origin="DEL", origin_name="New Delhi",
         destination="BOM", destination_name="Mumbai",
         departure_time=datetime(2026, 12, 11, 7, 30),
         arrival_time=datetime(2026, 12, 11, 9, 40),
         price_economy=4799.0, price_business=13499.0),
    # ── DEL ↔ BLR ──────────────────────────────────────────────────────────
    dict(flight_number="AI-201", origin="DEL", origin_name="New Delhi",
         destination="BLR", destination_name="Bengaluru",
         departure_time=datetime(2026, 12, 10, 7, 0),
         arrival_time=datetime(2026, 12, 10, 10, 0),
         price_economy=5499.0, price_business=15999.0),
    dict(flight_number="AI-202", origin="BLR", origin_name="Bengaluru",
         destination="DEL", destination_name="New Delhi",
         departure_time=datetime(2026, 12, 10, 11, 30),
         arrival_time=datetime(2026, 12, 10, 14, 30),
         price_economy=5499.0, price_business=15999.0),
    dict(flight_number="AI-203", origin="DEL", origin_name="New Delhi",
         destination="BLR", destination_name="Bengaluru",
         departure_time=datetime(2026, 12, 11, 10, 0),
         arrival_time=datetime(2026, 12, 11, 13, 0),
         price_economy=5299.0, price_business=15499.0),
    # ── BOM ↔ BLR ──────────────────────────────────────────────────────────
    dict(flight_number="AI-301", origin="BOM", origin_name="Mumbai",
         destination="BLR", destination_name="Bengaluru",
         departure_time=datetime(2026, 12, 10, 8, 0),
         arrival_time=datetime(2026, 12, 10, 9, 30),
         price_economy=3999.0, price_business=10999.0),
    # ── DEL ↔ HYD ──────────────────────────────────────────────────────────
    dict(flight_number="AI-401", origin="DEL", origin_name="New Delhi",
         destination="HYD", destination_name="Hyderabad",
         departure_time=datetime(2026, 12, 10, 12, 0),
         arrival_time=datetime(2026, 12, 10, 14, 30),
         price_economy=5199.0, price_business=14999.0),
    # ── BLR ↔ MAA ──────────────────────────────────────────────────────────
    dict(flight_number="AI-501", origin="BLR", origin_name="Bengaluru",
         destination="MAA", destination_name="Chennai",
         departure_time=datetime(2026, 12, 10, 15, 0),
         arrival_time=datetime(2026, 12, 10, 16, 0),
         price_economy=2499.0, price_business=6999.0),
    # ── CCU ↔ DEL ──────────────────────────────────────────────────────────
    dict(flight_number="AI-601", origin="CCU", origin_name="Kolkata",
         destination="DEL", destination_name="New Delhi",
         departure_time=datetime(2026, 12, 10, 9, 0),
         arrival_time=datetime(2026, 12, 10, 11, 30),
         price_economy=4799.0, price_business=13499.0),
    dict(flight_number="AI-602", origin="DEL", origin_name="New Delhi",
         destination="CCU", destination_name="Kolkata",
         departure_time=datetime(2026, 12, 10, 16, 0),
         arrival_time=datetime(2026, 12, 10, 18, 30),
         price_economy=4799.0, price_business=13499.0),
    # ── BOM ↔ HYD ──────────────────────────────────────────────────────────
    dict(flight_number="AI-701", origin="BOM", origin_name="Mumbai",
         destination="HYD", destination_name="Hyderabad",
         departure_time=datetime(2026, 12, 10, 13, 0),
         arrival_time=datetime(2026, 12, 10, 14, 30),
         price_economy=3499.0, price_business=9999.0),
    # ── HYD ↔ MAA ──────────────────────────────────────────────────────────
    dict(flight_number="AI-801", origin="HYD", origin_name="Hyderabad",
         destination="MAA", destination_name="Chennai",
         departure_time=datetime(2026, 12, 10, 10, 0),
         arrival_time=datetime(2026, 12, 10, 11, 15),
         price_economy=2999.0, price_business=7999.0),
    # ── BOM ↔ MAA ──────────────────────────────────────────────────────────
    dict(flight_number="AI-901", origin="BOM", origin_name="Mumbai",
         destination="MAA", destination_name="Chennai",
         departure_time=datetime(2026, 12, 10, 11, 0),
         arrival_time=datetime(2026, 12, 10, 12, 30),
         price_economy=3299.0, price_business=8999.0),
]


def seed_data():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(Flight).count() > 0:
            print("Already seeded — skipping.")
            return
        for fd in FLIGHTS:
            flight = Flight(**fd, aircraft_type="Boeing 737-800", status="scheduled")
            db.add(flight)
            db.flush()
            _create_seats(db, flight.id)
        db.commit()
        print(f"Seeded {len(FLIGHTS)} flights with 170 seats each.")
    except Exception as exc:
        db.rollback()
        raise exc
    finally:
        db.close()


if __name__ == "__main__":
    seed_data()
