import json
from datetime import datetime
from typing import List
from pydantic import BaseModel, ConfigDict, field_validator


class SeatOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    row: int
    column: str
    seat_number: str
    seat_class: str
    status: str


class FlightOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    flight_number: str
    origin: str
    origin_name: str
    destination: str
    destination_name: str
    departure_time: datetime
    arrival_time: datetime
    aircraft_type: str
    price_economy: float
    price_business: float
    status: str


class FlightSummary(FlightOut):
    available_economy: int
    available_business: int
    duration_minutes: int


class FlightDetail(FlightOut):
    seats: List[SeatOut]


class BookingCreate(BaseModel):
    flight_id: int
    passenger_name: str
    passenger_email: str
    passenger_phone: str
    seat_numbers: List[str]


class BookingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    booking_ref: str
    flight_id: int
    passenger_name: str
    passenger_email: str
    passenger_phone: str
    seat_numbers: List[str]
    total_price: float
    status: str
    created_at: datetime
    flight: FlightOut

    @field_validator("seat_numbers", mode="before")
    @classmethod
    def parse_seat_numbers(cls, v):
        if isinstance(v, str):
            return json.loads(v)
        return v
