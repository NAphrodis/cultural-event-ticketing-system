from django.test import SimpleTestCase

from ticketing.serializers import TicketPurchaseSerializer


class TicketPurchaseSerializerTests(SimpleTestCase):

    def test_accepts_valid_ticket_purchase(self):
        serializer = TicketPurchaseSerializer(data={
            "event_id": "e0000000-0000-4000-8000-000000000001"
        })

        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_rejects_client_supplied_identity_and_ticket_fields(self):
        forbidden_fields = {
            "id": "a0000000-0000-4000-8000-000000000001",
            "buyer_id": "36d7bd42-4fec-4062-82f7-1fbc62c695bc",
            "code": "FAKE-TICKET-CODE",
            "scanned": True
        }

        for field, value in forbidden_fields.items():
            with self.subTest(field=field):
                data = {
                    "event_id": "e0000000-0000-4000-8000-000000000001",
                    field: value
                }

                serializer = TicketPurchaseSerializer(data=data)

                self.assertFalse(serializer.is_valid())

    def test_rejects_invalid_event_id(self):
        serializer = TicketPurchaseSerializer(data={
            "event_id": "NOT-A-VALID-UUID"
        })

        self.assertFalse(serializer.is_valid())
        self.assertIn("event_id", serializer.errors)
