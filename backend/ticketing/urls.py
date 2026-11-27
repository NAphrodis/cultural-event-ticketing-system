
"""
URL routes for Cultural Event Ticketing System API.
"""

from django.urls import path

from ticketing.views import (
    EventListCreateView,
    EventDetailView,
    EventAnalyticsView,
    TicketListCreateView,
    TicketDetailView,
    TicketScanView,
    TicketCancellationView,
)


urlpatterns = [
    # Events
    path(
        "events/",
        EventListCreateView.as_view(),
        name="event-list-create",
    ),

    path(
        "events/<uuid:event_id>/",
        EventDetailView.as_view(),
        name="event-detail",
    ),

    path(
        "events/<uuid:event_id>/analytics/",
        EventAnalyticsView.as_view(),
        name="event-analytics",
    ),

    # Tickets

    # Keep specific ticket routes before ticket detail route.
    path(
        "tickets/scan/",
        TicketScanView.as_view(),
        name="ticket-scan",
    ),

    path(
        "tickets/",
        TicketListCreateView.as_view(),
        name="ticket-list-create",
    ),

    path(
        "tickets/<uuid:ticket_id>/cancel/",
        TicketCancellationView.as_view(),
        name="ticket-cancel",
    ),

    path(
        "tickets/<uuid:ticket_id>/",
        TicketDetailView.as_view(),
        name="ticket-detail",
    ),
]
