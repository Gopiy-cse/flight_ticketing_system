from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from .database import Base


class Flight(Base):
    __tablename__ = "flights"

    id = Column(Integer, primary_key=True, index=True)
    flight_number = Column(String, unique=True, index=True)
    origin = Column(String, index=True)
    origin_name = Column(String)
    destination = Column(String, index=True)
    destination_name = Column(String)
    departure_time = Column(DateTime)
    arrival_time = Column(DateTime)
    aircraft_type = Column(String, default="Boeing 737-800")
    price_economy = Column(Float)
    price_business = Column(Float)
    status = Column(String, default="scheduled")

    seats = relationship("Seat", back_populates="flight", cascade="all, delete-orphan")
    bookings = relationship("Booking", back_populates="flight")


class Seat(Base):
    __tablename__ = "seats"

    id = Column(Integer, primary_key=True, index=True)
    flight_id = Column(Integer, ForeignKey("flights.id"))
    row = Column(Integer)
    column = Column(String)
    seat_number = Column(String)
    seat_class = Column(String)
    status = Column(String, default="available")

    flight = relationship("Flight", back_populates="seats")


class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True)
    booking_ref = Column(String, unique=True, index=True)
    flight_id = Column(Integer, ForeignKey("flights.id"))
    passenger_name = Column(String)
    passenger_email = Column(String)
    passenger_phone = Column(String)
    seat_numbers = Column(String)
    total_price = Column(Float)
    status = Column(String, default="confirmed")
    created_at = Column(DateTime, default=datetime.utcnow)

    flight = relationship("Flight", back_populates="bookings")
