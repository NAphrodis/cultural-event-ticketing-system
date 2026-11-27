
"""
Business services for Cultural Event Ticketing System.

Responsibilities:
- Event management
- Ticket purchasing
- Ticket retrieval
- Ticket scanning
- Ticket cancellation
- Event analytics

All business data is stored in Supabase PostgreSQL.
"""

import logging
from typing import Any
from uuid import uuid4

import httpx

from ticketing.supabase_client import get_supabase_client

logger = logging.getLogger(__name__)


# =========================================================
# 1. SERVICE EXCEPTIONS
# =========================================================

class ServiceError(Exception):
    """Base exception for application service errors."""

    def __init__(
        self,
        message: str,
        code: str = "SERVICE_ERROR",
        status_code: int = 500,
    ):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


class ResourceNotFound(ServiceError):
    """Raised when a requested resource does not exist."""

    def __init__(
        self,
        message: str = "Requested record was not found.",
    ):
        super().__init__(message, "NOT_FOUND", 404)


class ResourceConflict(ServiceError):
    """Raised when an operation conflicts with current data."""

    def __init__(self, message: str, code: str = "CONFLICT"):
        super().__init__(message, code, 409)


class InvalidOperation(ServiceError):
    """Raised when a business operation has invalid input."""

    def __init__(self, message: str, code: str = "INVALID_OPERATION"):
        super().__init__(message, code, 400)


# =========================================================
# 2. DATABASE RESPONSE HELPERS
# =========================================================

def _execute(query: Any, operation: str = "database operation"):
    """
    Execute a Supabase query and translate database errors
    into safe application-level exceptions.
    """

    try:
        return query.execute()

    except httpx.RequestError as exc:
        logger.exception(
            "Supabase network request failed. "
            "Operation: %s | Exception: %s",
            operation,
            type(exc).__name__,
        )
        raise ServiceError(
            "Database service is temporarily unavailable.",
            "DATABASE_UNAVAILABLE",
            503,
        ) from exc

    except Exception as exc:
        error_code = getattr(exc, "code", None)

        if error_code == "P0002":
            if operation in {"cancel_ticket", "scan_ticket"}:
                raise ResourceNotFound(
                    "Ticket or its event was not found."
                ) from exc

            raise ResourceNotFound("Event was not found.") from exc

        if error_code == "P0003":
            raise ResourceConflict(
                "Capacity cannot be lower than the number of tickets already sold.",
                "CAPACITY_BELOW_TICKETS_SOLD",
            ) from exc

        if error_code == "P0004":
            raise ResourceConflict(
                "Ticket sales are closed because this event has ended.",
                "EVENT_ALREADY_ENDED",
            ) from exc

        if error_code == "P0005":
            raise ResourceConflict(
                "This ticket can no longer be cancelled because the event has started.",
                "CANCELLATION_CUTOFF_REACHED",
            ) from exc

        if error_code == "P0006":
            raise ResourceConflict(
                "This ticket has already been scanned or used.",
                "TICKET_ALREADY_SCANNED",
            ) from exc

        if error_code == "P0007":
            raise ResourceConflict(
                "This ticket has already been cancelled and cannot be reused.",
                "TICKET_ALREADY_CANCELLED",
            ) from exc

        if error_code == "P0008":
            raise ResourceNotFound(
                "Ticket was not found."
            ) from exc

        if error_code == "22023":
            raise InvalidOperation(
                "Event details are invalid. Check the date and time range.",
                "INVALID_EVENT_DETAILS",
            ) from exc

        if error_code == "P0001":
            raise ResourceConflict(
                "This event has reached its ticket capacity.",
                "EVENT_SOLD_OUT",
            ) from exc

        if error_code == "22004":
            raise InvalidOperation(
                "Required identifiers cannot be empty.",
                "REQUIRED_IDENTIFIER",
            ) from exc

        if error_code == "23505":
            raise ResourceConflict(
                "A record with this unique value already exists.",
                "DUPLICATE_RECORD",
            ) from exc

        if error_code == "23503":
            if operation == "delete_event":
                raise ResourceConflict(
                    "This event cannot be deleted because tickets exist.",
                    "EVENT_HAS_TICKETS",
                ) from exc

            raise InvalidOperation(
                "A referenced event or buyer does not exist.",
                "INVALID_REFERENCE",
            ) from exc

        logger.exception(
            "Supabase database operation failed. "
            "Operation: %s | Error code: %s",
            operation,
            error_code,
        )

        raise ServiceError(
            "The database operation could not be completed.",
            "DATABASE_ERROR",
            500,
        ) from exc


def _first_record(response):
    """Return the first record from a Supabase response."""

    records = response.data or []

    if isinstance(records, list):
        return records[0] if records else None

    if isinstance(records, dict):
        return records

    return None


def _select_event_columns():
    """Return the standard event selection."""

    return (
        "id, title, capacity, price, image_url, "
        "start_datetime, end_datetime"
    )


def _select_ticket_columns():
    """Return the standard ticket selection."""

    return (
        "id, event_id, buyer_id, code, scanned, "
        "status, cancelled_at"
    )


def _upload_event_image(image_file):
    """
    Upload an event image to Supabase Storage.

    Returns:
        tuple[str, str]: storage path and public image URL.
    """

    if image_file is None:
        raise InvalidOperation(
            "An event image file is required.",
            "IMAGE_REQUIRED",
        )

    allowed_types = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
    }

    content_type = getattr(image_file, "content_type", None)
    extension = allowed_types.get(content_type)

    if not extension:
        raise InvalidOperation(
            "Only JPEG, PNG and WebP images are allowed.",
            "INVALID_IMAGE_TYPE",
        )

    storage_path = f"events/{uuid4().hex}.{extension}"

    try:
        image_file.seek(0)
        image_bytes = image_file.read()

        if not image_bytes:
            raise InvalidOperation(
                "The uploaded image is empty.",
                "EMPTY_IMAGE",
            )

        bucket = get_supabase_client().storage.from_("event-images")

        bucket.upload(
            storage_path,
            image_bytes,
            file_options={
                "content-type": content_type,
                "cache-control": "3600",
                "upsert": "false",
            },
        )

        public_url = bucket.get_public_url(storage_path)

        return storage_path, public_url

    except InvalidOperation:
        raise

    except httpx.RequestError as exc:
        logger.exception(
            "Supabase Storage upload failed due to network error. "
            "Path: %s | Exception: %s",
            storage_path,
            type(exc).__name__,
        )
        raise ServiceError(
            "Storage service is temporarily unavailable.",
            "STORAGE_UNAVAILABLE",
            503,
        ) from exc

    except Exception as exc:
        logger.exception(
            "Failed to upload event image to Supabase Storage. "
            "Path: %s | Exception: %s",
            storage_path,
            type(exc).__name__,
        )
        raise ServiceError(
            "The event image could not be uploaded.",
            "IMAGE_UPLOAD_FAILED",
            500,
        ) from exc


def _delete_event_image(storage_path):
    """Delete an uploaded event image from Supabase Storage."""

    if not storage_path:
        return

    try:
        get_supabase_client().storage.from_("event-images").remove(
            [storage_path]
        )

    except Exception as exc:
        logger.warning(
            "Failed to clean up event image from Supabase Storage. "
            "Path: %s | Exception: %s",
            storage_path,
            type(exc).__name__,
        )


# =========================================================
# 3. EVENT MANAGEMENT
# =========================================================

def get_events():
    """Retrieve all events."""

    client = get_supabase_client()

    response = _execute(
        client.table("events")
        .select(_select_event_columns())
        .order("title"),
        operation="get_events",
    )

    return response.data or []


def get_event_by_id(event_id):
    """Retrieve one event by its UUID."""

    client = get_supabase_client()

    response = _execute(
        client.table("events")
        .select(_select_event_columns())
        .eq("id", str(event_id))
        .limit(1),
        operation="get_event_by_id",
    )

    event = _first_record(response)

    if event is None:
        raise ResourceNotFound("Event was not found.")

    return event


def create_event(event_data, image_file):
    """Create an event and upload its image."""

    storage_path, image_url = _upload_event_image(image_file)

    try:
        client = get_supabase_client()

        payload = {
            "title": event_data["title"],
            "capacity": event_data["capacity"],
            "price": str(event_data["price"]),
            "image_url": image_url,
            "start_datetime": event_data["start_datetime"].isoformat(),
            "end_datetime": event_data["end_datetime"].isoformat(),
        }

        response = _execute(
            client.table("events")
            .insert(payload)
            .select(_select_event_columns()),
            operation="create_event",
        )

        event = _first_record(response)

        if event is None:
            raise ServiceError(
                "Event creation did not return a record.",
                "EVENT_CREATION_FAILED",
            )

        return event

    except Exception:
        _delete_event_image(storage_path)
        raise


def update_event(event_id, event_data):
    """
    Update event details through the atomic Supabase function.

    Supports title, capacity, price, start_datetime and end_datetime.
    Capacity cannot be reduced below active tickets.
    """

    allowed_fields = {
        "title",
        "capacity",
        "price",
        "start_datetime",
        "end_datetime",
    }

    payload = {
        key: value
        for key, value in event_data.items()
        if key in allowed_fields
    }

    if not payload:
        raise InvalidOperation(
            "No supported event fields were provided.",
            "NO_UPDATE_FIELDS",
        )

    rpc_params = {
        "p_event_id": str(event_id),
        "p_title": payload.get("title"),
        "p_new_capacity": payload.get("capacity"),
        "p_price": (
            str(payload["price"])
            if "price" in payload
            else None
        ),
        "p_start_datetime": (
            payload["start_datetime"].isoformat()
            if "start_datetime" in payload
            else None
        ),
        "p_end_datetime": (
            payload["end_datetime"].isoformat()
            if "end_datetime" in payload
            else None
        ),
    }

    client = get_supabase_client()

    response = _execute(
        client.rpc("update_event", rpc_params),
        operation="update_event",
    )

    event = _first_record(response)

    if event is None:
        raise ResourceNotFound("Event was not found.")

    return event


def delete_event(event_id):
    """
    Delete an event only when no ticket records reference it.

    Cancelled tickets are also retained as historical records.
    """

    get_event_by_id(event_id)

    client = get_supabase_client()

    ticket_response = _execute(
        client.table("tickets")
        .select("id", count="exact")
        .eq("event_id", str(event_id)),
        operation="check_event_tickets",
    )

    tickets_sold = ticket_response.count or 0

    if tickets_sold > 0:
        raise ResourceConflict(
            "This event cannot be deleted because tickets exist.",
            "EVENT_HAS_TICKETS",
        )

    response = _execute(
        client.table("events")
        .delete()
        .eq("id", str(event_id))
        .select("id"),
        operation="delete_event",
    )

    if not _first_record(response):
        raise ResourceNotFound("Event was not found.")

    return {
        "deleted": True,
        "event_id": str(event_id),
    }


# =========================================================
# 4. TICKET PURCHASING
# =========================================================

def purchase_ticket(event_id, buyer_id):
    """
    Purchase a ticket through the atomic PostgreSQL function.

    buyer_id must come from the authenticated Supabase user.
    Never accept it directly from client input.
    """

    if not buyer_id:
        raise InvalidOperation(
            "Authenticated buyer ID is required.",
            "BUYER_ID_REQUIRED",
        )

    client = get_supabase_client()

    response = _execute(
        client.rpc(
            "sell_ticket",
            {
                "p_event_id": str(event_id),
                "p_buyer_id": str(buyer_id),
            },
        ),
        operation="sell_ticket",
    )

    result = _first_record(response)

    if result is None:
        raise ServiceError(
            "Ticket purchase did not return a ticket.",
            "PURCHASE_FAILED",
        )

    return {
        "id": result["ticket_id"],
        "event_id": result["event_id"],
        "buyer_id": result["buyer_id"],
        "code": result["ticket_code"],
        "scanned": result["scanned"],
        "status": result["status"],
        "cancelled_at": result["cancelled_at"],
    }


# =========================================================
# 5. TICKET RETRIEVAL
# =========================================================

def get_ticket_by_id(ticket_id):
    """Retrieve one ticket by its UUID."""

    client = get_supabase_client()

    response = _execute(
        client.table("tickets")
        .select(_select_ticket_columns())
        .eq("id", str(ticket_id))
        .limit(1),
        operation="get_ticket_by_id",
    )

    ticket = _first_record(response)

    if ticket is None:
        raise ResourceNotFound("Ticket was not found.")

    return ticket


def get_user_tickets(buyer_id):
    """Retrieve tickets belonging to the authenticated buyer."""

    client = get_supabase_client()

    response = _execute(
        client.table("tickets")
        .select(_select_ticket_columns())
        .eq("buyer_id", str(buyer_id))
        .order("code"),
        operation="get_user_tickets",
    )

    return response.data or []


# =========================================================
# 6. TICKET CANCELLATION
# =========================================================

def cancel_ticket(ticket_id, buyer_id):
    """
    Cancel an attendee's ticket through the atomic PostgreSQL function.

    The database enforces:
    - Ticket ownership
    - Ticket must be ACTIVE
    - Ticket must not be scanned
    - Event must not have started
    - Event row is locked before ticket row

    Cancellation is soft: the ticket record is preserved.
    """

    if not ticket_id or not buyer_id:
        raise InvalidOperation(
            "Ticket ID and authenticated buyer ID are required.",
            "REQUIRED_IDENTIFIER",
        )

    client = get_supabase_client()

    response = _execute(
        client.rpc(
            "cancel_ticket",
            {
                "p_ticket_id": str(ticket_id),
                "p_buyer_id": str(buyer_id),
            },
        ),
        operation="cancel_ticket",
    )

    result = _first_record(response)

    if result is None:
        raise ServiceError(
            "Ticket cancellation did not return a ticket.",
            "CANCELLATION_FAILED",
        )

    return {
        "id": result["ticket_id"],
        "event_id": result["event_id"],
        "buyer_id": result["buyer_id"],
        "code": result["ticket_code"],
        "scanned": result["scanned"],
        "status": result["status"],
        "cancelled_at": result["cancelled_at"],
    }


# =========================================================
# 7. TICKET SCANNING
# =========================================================

def scan_ticket(ticket_code):
    """
    Validate and scan a ticket through the atomic PostgreSQL function.

    The database prevents:
    - Scanning a cancelled ticket
    - Scanning an already-scanned ticket
    - Concurrent cancellation and scanning succeeding together
    """

    if not ticket_code or not ticket_code.strip():
        raise InvalidOperation(
            "Ticket code is required.",
            "REQUIRED_IDENTIFIER",
        )

    client = get_supabase_client()

    response = _execute(
        client.rpc(
            "scan_ticket",
            {
                "p_ticket_code": ticket_code.strip(),
            },
        ),
        operation="scan_ticket",
    )

    result = _first_record(response)

    if result is None:
        raise ServiceError(
            "Ticket scanning did not return a ticket.",
            "TICKET_SCAN_FAILED",
        )

    ticket = {
        "id": result["ticket_id"],
        "event_id": result["event_id"],
        "buyer_id": result["buyer_id"],
        "code": result["ticket_code"],
        "scanned": result["scanned"],
        "status": result["status"],
        "cancelled_at": result["cancelled_at"],
    }

    return {
        "valid": True,
        "message": "Ticket accepted successfully.",
        "ticket": ticket,
    }


# =========================================================
# 8. EVENT ANALYTICS
# =========================================================

def get_event_analytics(event_id):
    """
    Retrieve active tickets sold versus event capacity.

    Cancelled tickets do not consume event capacity.
    """

    event = get_event_by_id(event_id)

    client = get_supabase_client()

    response = _execute(
        client.table("tickets")
        .select("id", count="exact")
        .eq("event_id", str(event_id))
        .eq("status", "ACTIVE"),
        operation="get_event_analytics",
    )

    tickets_sold = response.count or 0

    return {
        "event_id": event["id"],
        "event_title": event["title"],
        "tickets_sold": tickets_sold,
        "capacity": event["capacity"],
    }
