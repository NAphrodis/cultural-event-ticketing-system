
"""
REST API views for Cultural Event Ticketing System.

Responsibilities:
- Handle HTTP requests.
- Enforce authentication and permissions.
- Validate incoming data.
- Call business services.
- Return appropriate HTTP responses.
"""

from rest_framework import status
from rest_framework.parsers import (
    JSONParser,
    MultiPartParser,
    FormParser,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from ticketing.permissions import IsOrganiser, IsAttendee

from ticketing.serializers import (
    EventInputSerializer,
    EventCreateSerializer,
    EventSerializer,
    TicketSerializer,
    TicketPurchaseSerializer,
    TicketScanSerializer,
)

from ticketing.services import (
    ServiceError,
    ResourceNotFound,
    get_events,
    get_event_by_id,
    create_event,
    update_event,
    delete_event,
    purchase_ticket,
    get_ticket_by_id,
    get_user_tickets,
    cancel_ticket,
    scan_ticket,
    get_event_analytics,
)


# =========================================================
# 1. SHARED RESPONSE HELPERS
# =========================================================

def success_response(message, data, response_status=status.HTTP_200_OK):
    """Return a consistent successful API response."""

    return Response(
        {
            "success": True,
            "message": message,
            "data": data,
        },
        status=response_status,
    )


def service_error_response(error):
    """Convert internal service errors into safe HTTP responses."""

    return Response(
        {
            "success": False,
            "error": {
                "code": error.code,
                "message": error.message,
            },
        },
        status=error.status_code,
    )


# =========================================================
# 2. EVENT LIST AND CREATION
# =========================================================

class EventListCreateView(APIView):
    """
    GET: Retrieve all events.
    POST: Create an event (organiser only).
    """

    parser_classes = [
        JSONParser,
        MultiPartParser,
        FormParser,
    ]

    def get_permissions(self):

        if self.request.method == "GET":
            return [AllowAny()]

        return [IsOrganiser()]

    def get(self, request):
        """Retrieve all events."""

        try:
            events = get_events()

            serializer = EventSerializer(events, many=True)

            return success_response(
                "Events retrieved successfully.",
                serializer.data,
            )

        except ServiceError as exc:
            return service_error_response(exc)

    def post(self, request):
        """Create an event with an uploaded image."""

        serializer = EventCreateSerializer(data=request.data)

        serializer.is_valid(raise_exception=True)

        try:
            validated_data = serializer.validated_data.copy()
            image_file = validated_data.pop("image")

            event = create_event(
                event_data=validated_data,
                image_file=image_file,
            )

            output = EventSerializer(event)

            return success_response(
                "Event created successfully.",
                output.data,
                status.HTTP_201_CREATED,
            )

        except ServiceError as exc:
            return service_error_response(exc)


# =========================================================
# 3. EVENT DETAIL, UPDATE AND DELETE
# =========================================================

class EventDetailView(APIView):
    """
    GET: Retrieve event details.
    PATCH: Update event details.
    DELETE: Delete event when no tickets exist.
    """

    def get_permissions(self):

        if self.request.method == "GET":
            return [AllowAny()]

        return [IsOrganiser()]

    def get(self, request, event_id):
        """Retrieve one event."""

        try:
            event = get_event_by_id(event_id)

            serializer = EventSerializer(event)

            return success_response(
                "Event retrieved successfully.",
                serializer.data,
            )

        except ServiceError as exc:
            return service_error_response(exc)

    def patch(self, request, event_id):
        """Update permitted event fields."""

        serializer = EventInputSerializer(
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)

        try:
            event = update_event(
                event_id,
                serializer.validated_data,
            )

            output = EventSerializer(event)

            return success_response(
                "Event updated successfully.",
                output.data,
            )

        except ServiceError as exc:
            return service_error_response(exc)

    def delete(self, request, event_id):
        """Delete an event when no tickets reference it."""

        try:
            delete_event(event_id)

            return Response(
                status=status.HTTP_204_NO_CONTENT
            )

        except ServiceError as exc:
            return service_error_response(exc)


# =========================================================
# 4. TICKET LIST AND PURCHASE
# =========================================================

class TicketListCreateView(APIView):
    """
    GET: Retrieve the authenticated attendee's tickets.
    POST: Purchase a ticket.
    """

    permission_classes = [IsAttendee]

    def get(self, request):
        """Retrieve tickets belonging to the current user."""

        try:
            tickets = get_user_tickets(request.user.id)

            serializer = TicketSerializer(
                tickets,
                many=True,
            )

            return success_response(
                "Tickets retrieved successfully.",
                serializer.data,
            )

        except ServiceError as exc:
            return service_error_response(exc)

    def post(self, request):
        """Purchase a ticket using the authenticated user ID."""

        serializer = TicketPurchaseSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        try:
            ticket = purchase_ticket(
                event_id=serializer.validated_data["event_id"],
                buyer_id=request.user.id,
            )

            output = TicketSerializer(ticket)

            return success_response(
                "Ticket purchased successfully.",
                output.data,
                status.HTTP_201_CREATED,
            )

        except ServiceError as exc:
            return service_error_response(exc)


# =========================================================
# 5. TICKET DETAIL
# =========================================================

class TicketDetailView(APIView):
    """Retrieve a ticket belonging to the authenticated attendee."""

    permission_classes = [IsAttendee]

    def get(self, request, ticket_id):

        try:
            ticket = get_ticket_by_id(ticket_id)

            # Prevent attendees from viewing other users' tickets.
            if str(ticket["buyer_id"]) != str(request.user.id):
                raise ResourceNotFound("Ticket was not found.")

            serializer = TicketSerializer(ticket)

            return success_response(
                "Ticket retrieved successfully.",
                serializer.data,
            )

        except ServiceError as exc:
            return service_error_response(exc)


# =========================================================
# 6. TICKET CANCELLATION
# =========================================================

class TicketCancellationView(APIView):
    """
    POST: Cancel a ticket belonging to the authenticated attendee.

    The buyer ID is taken from the authenticated user,
    never from client-submitted data.
    """

    permission_classes = [IsAttendee]

    def post(self, request, ticket_id):
        """Cancel the attendee's ticket."""

        try:
            ticket = cancel_ticket(
                ticket_id=ticket_id,
                buyer_id=request.user.id,
            )

            serializer = TicketSerializer(ticket)

            return success_response(
                "Ticket cancelled successfully.",
                serializer.data,
            )

        except ServiceError as exc:
            return service_error_response(exc)


# =========================================================
# 7. GATE TICKET SCANNING
# =========================================================

class TicketScanView(APIView):
    """Validate and scan a ticket (organiser only)."""

    permission_classes = [IsOrganiser]

    def post(self, request):
        """Scan a ticket using its QR code."""

        serializer = TicketScanSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        try:
            result = scan_ticket(
                serializer.validated_data["code"]
            )

            return success_response(
                result["message"],
                result["ticket"],
            )

        except ServiceError as exc:
            return service_error_response(exc)


# =========================================================
# 8. EVENT ANALYTICS
# =========================================================

class EventAnalyticsView(APIView):
    """Show active tickets sold versus event capacity."""

    permission_classes = [IsOrganiser]

    def get(self, request, event_id):

        try:
            analytics = get_event_analytics(event_id)

            return success_response(
                "Event analytics retrieved successfully.",
                analytics,
            )

        except ServiceError as exc:
            return service_error_response(exc)
