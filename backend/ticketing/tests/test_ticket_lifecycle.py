
"""
Tests for ticket lifecycle services.

Covers:
- Ticket cancellation
- Ticket scanning
- Supabase RPC calls and parameters
- Input validation
- Database error translation
- Empty database responses

These tests mock Supabase and do not modify real database records.
"""

from types import SimpleNamespace
from unittest.mock import patch

from django.test import SimpleTestCase

from ticketing.services import (
    InvalidOperation,
    ResourceConflict,
    ResourceNotFound,
    ServiceError,
    cancel_ticket,
    scan_ticket,
)


TICKET_ID = "11111111-1111-4111-8111-111111111111"
EVENT_ID = "22222222-2222-4222-8222-222222222222"
BUYER_ID = "33333333-3333-4333-8333-333333333333"
TICKET_CODE = "TKT-ABC123"


def make_ticket_record(**overrides):
    """Build a standard database ticket response."""

    record = {
        "ticket_id": TICKET_ID,
        "event_id": EVENT_ID,
        "buyer_id": BUYER_ID,
        "ticket_code": TICKET_CODE,
        "scanned": False,
        "status": "ACTIVE",
        "cancelled_at": None,
    }

    record.update(overrides)
    return record


class DatabaseError(Exception):
    """Mock database exception with a PostgreSQL error code."""

    def __init__(self, code):
        super().__init__("Mock database error")
        self.code = code


class TicketCancellationServiceTests(SimpleTestCase):
    """Tests for cancel_ticket()."""

    @patch("ticketing.services.get_supabase_client")
    def test_cancel_ticket_calls_correct_rpc(self, mock_get_client):
        """Cancellation should call the correct RPC with both IDs."""

        client = mock_get_client.return_value
        client.rpc.return_value.execute.return_value = SimpleNamespace(
            data=[
                make_ticket_record(
                    status="CANCELLED",
                    cancelled_at="2026-11-20T10:00:00+00:00",
                )
            ]
        )

        result = cancel_ticket(TICKET_ID, BUYER_ID)

        client.rpc.assert_called_once_with(
            "cancel_ticket",
            {
                "p_ticket_id": TICKET_ID,
                "p_buyer_id": BUYER_ID,
            },
        )

        self.assertEqual(result["id"], TICKET_ID)
        self.assertEqual(result["event_id"], EVENT_ID)
        self.assertEqual(result["buyer_id"], BUYER_ID)
        self.assertEqual(result["code"], TICKET_CODE)
        self.assertFalse(result["scanned"])
        self.assertEqual(result["status"], "CANCELLED")
        self.assertIsNotNone(result["cancelled_at"])

    @patch("ticketing.services.get_supabase_client")
    def test_cancel_ticket_rejects_missing_identifiers(
        self, mock_get_client
    ):
        """Both ticket ID and buyer ID are required."""

        invalid_inputs = [
            (None, BUYER_ID),
            (TICKET_ID, None),
            ("", BUYER_ID),
            (TICKET_ID, ""),
        ]

        for ticket_id, buyer_id in invalid_inputs:
            with self.subTest(
                ticket_id=ticket_id,
                buyer_id=buyer_id,
            ):
                with self.assertRaises(InvalidOperation):
                    cancel_ticket(ticket_id, buyer_id)

        mock_get_client.assert_not_called()

    @patch("ticketing.services.get_supabase_client")
    def test_cancel_ticket_handles_empty_response(self, mock_get_client):
        """An empty RPC response should raise a service error."""

        client = mock_get_client.return_value
        client.rpc.return_value.execute.return_value = SimpleNamespace(
            data=[]
        )

        with self.assertRaises(ServiceError) as context:
            cancel_ticket(TICKET_ID, BUYER_ID)

        self.assertEqual(
            context.exception.code,
            "CANCELLATION_FAILED",
        )

    @patch("ticketing.services.get_supabase_client")
    def test_cancel_ticket_rejects_cancellation_after_event_starts(
        self, mock_get_client
    ):
        """Database cutoff error P0005 should become a conflict."""

        client = mock_get_client.return_value
        client.rpc.return_value.execute.side_effect = DatabaseError(
            "P0005"
        )

        with self.assertRaises(ResourceConflict) as context:
            cancel_ticket(TICKET_ID, BUYER_ID)

        self.assertEqual(
            context.exception.code,
            "CANCELLATION_CUTOFF_REACHED",
        )

    @patch("ticketing.services.get_supabase_client")
    def test_cancel_ticket_rejects_already_scanned_ticket(
        self, mock_get_client
    ):
        """A scanned ticket must not be cancelled."""

        client = mock_get_client.return_value
        client.rpc.return_value.execute.side_effect = DatabaseError(
            "P0006"
        )

        with self.assertRaises(ResourceConflict) as context:
            cancel_ticket(TICKET_ID, BUYER_ID)

        self.assertEqual(
            context.exception.code,
            "TICKET_ALREADY_SCANNED",
        )

    @patch("ticketing.services.get_supabase_client")
    def test_cancel_ticket_rejects_missing_ticket(
        self, mock_get_client
    ):
        """A missing ticket or event should raise not found."""

        client = mock_get_client.return_value
        client.rpc.return_value.execute.side_effect = DatabaseError(
            "P0002"
        )

        with self.assertRaises(ResourceNotFound):
            cancel_ticket(TICKET_ID, BUYER_ID)


class TicketScanningServiceTests(SimpleTestCase):
    """Tests for scan_ticket()."""

    @patch("ticketing.services.get_supabase_client")
    def test_scan_ticket_calls_correct_rpc(self, mock_get_client):
        """Scanning should call the RPC with a cleaned ticket code."""

        client = mock_get_client.return_value
        client.rpc.return_value.execute.return_value = SimpleNamespace(
            data=[make_ticket_record(scanned=True)]
        )

        result = scan_ticket(f"  {TICKET_CODE}  ")

        client.rpc.assert_called_once_with(
            "scan_ticket",
            {
                "p_ticket_code": TICKET_CODE,
            },
        )

        self.assertTrue(result["valid"])
        self.assertEqual(
            result["message"],
            "Ticket accepted successfully.",
        )
        self.assertEqual(result["ticket"]["id"], TICKET_ID)
        self.assertEqual(result["ticket"]["code"], TICKET_CODE)
        self.assertTrue(result["ticket"]["scanned"])
        self.assertEqual(result["ticket"]["status"], "ACTIVE")
        self.assertIsNone(result["ticket"]["cancelled_at"])

    @patch("ticketing.services.get_supabase_client")
    def test_scan_ticket_rejects_empty_code(self, mock_get_client):
        """Empty or whitespace-only codes must be rejected."""

        invalid_codes = [None, "", " ", "   ", "\t", "\n"]

        for code in invalid_codes:
            with self.subTest(code=repr(code)):
                with self.assertRaises(InvalidOperation):
                    scan_ticket(code)

        mock_get_client.assert_not_called()

    @patch("ticketing.services.get_supabase_client")
    def test_scan_ticket_rejects_cancelled_ticket(
        self, mock_get_client
    ):
        """A cancelled ticket must not be scanned."""

        client = mock_get_client.return_value
        client.rpc.return_value.execute.side_effect = DatabaseError(
            "P0007"
        )

        with self.assertRaises(ResourceConflict) as context:
            scan_ticket(TICKET_CODE)

        self.assertEqual(
            context.exception.code,
            "TICKET_ALREADY_CANCELLED",
        )

    @patch("ticketing.services.get_supabase_client")
    def test_scan_ticket_rejects_already_scanned_ticket(
        self, mock_get_client
    ):
        """A ticket that was already scanned must be rejected."""

        client = mock_get_client.return_value
        client.rpc.return_value.execute.side_effect = DatabaseError(
            "P0006"
        )

        with self.assertRaises(ResourceConflict) as context:
            scan_ticket(TICKET_CODE)

        self.assertEqual(
            context.exception.code,
            "TICKET_ALREADY_SCANNED",
        )

    @patch("ticketing.services.get_supabase_client")
    def test_scan_ticket_handles_missing_ticket(self, mock_get_client):
        """A missing ticket should raise ResourceNotFound."""

        client = mock_get_client.return_value
        client.rpc.return_value.execute.side_effect = DatabaseError(
            "P0008"
        )

        with self.assertRaises(ResourceNotFound):
            scan_ticket(TICKET_CODE)

    @patch("ticketing.services.get_supabase_client")
    def test_scan_ticket_handles_empty_response(self, mock_get_client):
        """An empty RPC response should raise a service error."""

        client = mock_get_client.return_value
        client.rpc.return_value.execute.return_value = SimpleNamespace(
            data=[]
        )

        with self.assertRaises(ServiceError) as context:
            scan_ticket(TICKET_CODE)

        self.assertEqual(
            context.exception.code,
            "TICKET_SCAN_FAILED",
        )
