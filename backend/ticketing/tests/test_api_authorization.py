
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID, uuid4

from django.test import SimpleTestCase
from django.urls import reverse
from rest_framework.test import APIClient


class APIAuthorizationTests(SimpleTestCase):

    def setUp(self):
        self.client = APIClient()

        self.organiser_id = str(uuid4())
        self.attendee_id = str(uuid4())
        self.other_attendee_id = str(uuid4())

        self.event_id = str(uuid4())
        self.ticket_id = str(uuid4())

    def authenticate_as(self, user_id, role):
        user = SimpleNamespace(
            id=user_id,
            role=role,
            is_authenticated=True,
        )
        self.client.force_authenticate(user=user)

    def clear_authentication(self):
        self.client = APIClient()

    # -----------------------------------------------------
    # PUBLIC EVENT READ ACCESS
    # -----------------------------------------------------

    @patch("ticketing.views.get_events")
    def test_event_list_is_public(self, mock_get_events):
        mock_get_events.return_value = []

        response = self.client.get(
            reverse("event-list-create")
        )

        self.assertEqual(response.status_code, 200)
        mock_get_events.assert_called_once()

    @patch("ticketing.views.get_event_by_id")
    def test_event_detail_is_public(self, mock_get_event):
        mock_get_event.return_value = {
            "id": self.event_id,
            "title": "Kigali Cultural Festival",
            "capacity": 500,
            "price": "5000.00",
        }

        response = self.client.get(
            reverse(
                "event-detail",
                kwargs={"event_id": self.event_id},
            )
        )

        self.assertEqual(response.status_code, 200)
        mock_get_event.assert_called_once()

    # -----------------------------------------------------
    # ORGANISER-ONLY EVENT MANAGEMENT
    # -----------------------------------------------------

    @patch("ticketing.views.create_event")
    def test_attendee_cannot_create_event(self, mock_create):
        self.authenticate_as(self.attendee_id, "attendee")

        response = self.client.post(
            reverse("event-list-create"),
            {
                "title": "Test Event",
                "capacity": 100,
                "price": "2000.00",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 403)
        mock_create.assert_not_called()

    @patch("ticketing.views.update_event")
    def test_attendee_cannot_update_event(self, mock_update):
        self.authenticate_as(self.attendee_id, "attendee")

        response = self.client.patch(
            reverse(
                "event-detail",
                kwargs={"event_id": self.event_id},
            ),
            {"title": "Changed Event"},
            format="json",
        )

        self.assertEqual(response.status_code, 403)
        mock_update.assert_not_called()

    @patch("ticketing.views.delete_event")
    def test_attendee_cannot_delete_event(self, mock_delete):
        self.authenticate_as(self.attendee_id, "attendee")

        response = self.client.delete(
            reverse(
                "event-detail",
                kwargs={"event_id": self.event_id},
            )
        )

        self.assertEqual(response.status_code, 403)
        mock_delete.assert_not_called()

    # -----------------------------------------------------
    # ATTENDEE-ONLY TICKET ACCESS
    # -----------------------------------------------------

    @patch("ticketing.views.get_user_tickets")
    def test_organiser_cannot_access_attendee_ticket_list(
        self,
        mock_get_tickets,
    ):
        self.authenticate_as(self.organiser_id, "organiser")

        response = self.client.get(
            reverse("ticket-list-create")
        )

        self.assertEqual(response.status_code, 403)
        mock_get_tickets.assert_not_called()

    @patch("ticketing.views.purchase_ticket")
    def test_organiser_cannot_purchase_ticket(
        self,
        mock_purchase,
    ):
        self.authenticate_as(self.organiser_id, "organiser")

        response = self.client.post(
            reverse("ticket-list-create"),
            {"event_id": self.event_id},
            format="json",
        )

        self.assertEqual(response.status_code, 403)
        mock_purchase.assert_not_called()

    @patch("ticketing.views.purchase_ticket")
    def test_attendee_purchase_uses_authenticated_user_id(
        self,
        mock_purchase,
    ):
        self.authenticate_as(self.attendee_id, "attendee")

        mock_purchase.return_value = {
            "id": self.ticket_id,
            "event_id": self.event_id,
            "buyer_id": self.attendee_id,
            "code": "TKT-ATTENDEE-001",
            "scanned": False,
        }

        response = self.client.post(
            reverse("ticket-list-create"),
            {"event_id": self.event_id},
            format="json",
        )

        self.assertEqual(response.status_code, 201)

        mock_purchase.assert_called_once_with(
            event_id=UUID(self.event_id),
            buyer_id=self.attendee_id,
        )

    @patch("ticketing.views.purchase_ticket")
    def test_attendee_cannot_supply_another_buyer_id(
        self,
        mock_purchase,
    ):
        self.authenticate_as(self.attendee_id, "attendee")

        response = self.client.post(
            reverse("ticket-list-create"),
            {
                "event_id": self.event_id,
                "buyer_id": self.other_attendee_id,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        mock_purchase.assert_not_called()

    @patch("ticketing.views.get_ticket_by_id")
    def test_attendee_cannot_view_another_users_ticket(
        self,
        mock_get_ticket,
    ):
        self.authenticate_as(self.attendee_id, "attendee")

        mock_get_ticket.return_value = {
            "id": self.ticket_id,
            "event_id": self.event_id,
            "buyer_id": self.other_attendee_id,
            "code": "TKT-OTHER-USER",
            "scanned": False,
        }

        response = self.client.get(
            reverse(
                "ticket-detail",
                kwargs={"ticket_id": self.ticket_id},
            )
        )

        self.assertEqual(response.status_code, 404)
        mock_get_ticket.assert_called_once()

    # -----------------------------------------------------
    # ORGANISER-ONLY GATE SCANNING AND ANALYTICS
    # -----------------------------------------------------

    @patch("ticketing.views.scan_ticket")
    def test_attendee_cannot_scan_ticket(self, mock_scan):
        self.authenticate_as(self.attendee_id, "attendee")

        response = self.client.post(
            reverse("ticket-scan"),
            {"code": "TKT-TEST-CODE"},
            format="json",
        )

        self.assertEqual(response.status_code, 403)
        mock_scan.assert_not_called()

    @patch("ticketing.views.get_event_analytics")
    def test_attendee_cannot_access_event_analytics(
        self,
        mock_analytics,
    ):
        self.authenticate_as(self.attendee_id, "attendee")

        response = self.client.get(
            reverse(
                "event-analytics",
                kwargs={"event_id": self.event_id},
            )
        )

        self.assertEqual(response.status_code, 403)
        mock_analytics.assert_not_called()

    # -----------------------------------------------------
    # UNAUTHENTICATED ACCESS
    # -----------------------------------------------------

    @patch("ticketing.views.get_user_tickets")
    def test_unauthenticated_user_cannot_access_tickets(
        self,
        mock_get_tickets,
    ):
        self.clear_authentication()

        response = self.client.get(
            reverse("ticket-list-create")
        )

        self.assertEqual(response.status_code, 401)
        mock_get_tickets.assert_not_called()
