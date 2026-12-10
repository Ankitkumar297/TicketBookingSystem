from fastapi import FastAPI
from app.auth import router as auth_router
from app.events import router as events_router
from app.bookings import booking_router, event_router as booking_event_router

app = FastAPI(title="Event Ticket Booking API")
app.include_router(auth_router)
app.include_router(events_router)
app.include_router(booking_event_router)
app.include_router(booking_router)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
