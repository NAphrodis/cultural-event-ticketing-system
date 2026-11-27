from types import SimpleNamespace

from django.test import SimpleTestCase

from ticketing.permissions import IsOrganiser
from ticketing.serializers import TicketScanSerializer


class TicketScanSerializerTests(SimpleTestCase):

    def test_accepts_valid_ticket_code(self):
        serializer = TicketScanSerializer(data={
            "code": "TKT-TEST-123456"
        })

        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_rejects_empty_ticket_code(self):
        serializer = TicketScanSerializer(data={
            "code": ""
        })

        self.assertFalse(serializer.is_valid())
        self.assertIn("code", serializer.errors)

    def test_rejects_whitespace_ticket_code(self):
        serializer = TicketScanSerializer(data={
            "code": "   "
        })

        self.assertFalse(serializer.is_valid())
        self.assertIn("code", serializer.errors)


class TicketScanPermissionTests(SimpleTestCase):

    def test_attendee_cannot_scan_tickets(self):
        request = SimpleNamespace(
            user=SimpleNamespace(
                is_authenticated=True,
                role="attendee"
            )
        )

        self.assertFalse(
            IsOrganiser().has_permission(request, None)
        )
