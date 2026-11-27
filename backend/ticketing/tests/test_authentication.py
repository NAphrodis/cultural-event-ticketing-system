
from types import SimpleNamespace
from unittest.mock import Mock, patch

import httpx

from django.core.exceptions import ImproperlyConfigured
from django.test import SimpleTestCase
from rest_framework.exceptions import AuthenticationFailed

from ticketing.authentication import (
    AuthenticationServiceUnavailable,
    SupabaseJWTAuthentication,
)


class SupabaseJWTAuthenticationTests(SimpleTestCase):

    def setUp(self):
        self.authenticator = SupabaseJWTAuthentication()
        self.request = self.create_request(
            b"Bearer valid-test-token"
        )

    @staticmethod
    def create_request(auth_header=None):
        headers = {}

        if auth_header is not None:
            headers["authorization"] = auth_header

        return SimpleNamespace(
            headers=headers
        )

    @patch("ticketing.authentication.get_supabase_client")
    def test_valid_token_authenticates_user(self, mock_get_client):
        mock_client = Mock()
        mock_client.auth.get_user.return_value = SimpleNamespace(
            user=SimpleNamespace(
                id="36d7bd42-4fec-4062-82f7-1fbc62c695bc",
                email="attendee@example.com",
                app_metadata={"role": "attendee"},
            )
        )
        mock_get_client.return_value = mock_client

        user, token = self.authenticator.authenticate(
            self.request
        )

        self.assertEqual(
            user.id,
            "36d7bd42-4fec-4062-82f7-1fbc62c695bc"
        )
        self.assertEqual(user.role, "attendee")
        self.assertEqual(token, "valid-test-token")

    @patch("ticketing.authentication.get_supabase_client")
    def test_missing_role_defaults_to_attendee(self, mock_get_client):
        mock_client = Mock()
        mock_client.auth.get_user.return_value = SimpleNamespace(
            user=SimpleNamespace(
                id="36d7bd42-4fec-4062-82f7-1fbc62c695bc",
                email="attendee@example.com",
                app_metadata={},
            )
        )
        mock_get_client.return_value = mock_client

        user, _ = self.authenticator.authenticate(
            self.request
        )

        self.assertEqual(user.role, "attendee")

    @patch("ticketing.authentication.get_supabase_client")
    def test_user_metadata_cannot_grant_organiser_role(
        self, mock_get_client
    ):
        mock_client = Mock()
        mock_client.auth.get_user.return_value = SimpleNamespace(
            user=SimpleNamespace(
                id="36d7bd42-4fec-4062-82f7-1fbc62c695bc",
                email="attendee@example.com",
                app_metadata={"role": "attendee"},
                user_metadata={"role": "organiser"},
            )
        )
        mock_get_client.return_value = mock_client

        user, _ = self.authenticator.authenticate(
            self.request
        )

        self.assertEqual(user.role, "attendee")

    @patch("ticketing.authentication.get_supabase_client")
    def test_unknown_role_does_not_grant_access(self, mock_get_client):
        mock_client = Mock()
        mock_client.auth.get_user.return_value = SimpleNamespace(
            user=SimpleNamespace(
                id="36d7bd42-4fec-4062-82f7-1fbc62c695bc",
                email="unknown@example.com",
                app_metadata={"role": "superadmin"},
            )
        )
        mock_get_client.return_value = mock_client

        user, _ = self.authenticator.authenticate(
            self.request
        )

        self.assertIsNone(user.role)

    def test_missing_authorization_header_returns_none(self):
        request = self.create_request()

        result = self.authenticator.authenticate(request)

        self.assertIsNone(result)

    def test_malformed_authorization_header_is_rejected(self):
        request = self.create_request(b"Basic invalid-token")

        with self.assertRaises(AuthenticationFailed):
            self.authenticator.authenticate(request)

    def test_invalid_token_is_rejected(self):
        mock_client = Mock()
        mock_client.auth.get_user.side_effect = Exception(
            "Invalid JWT"
        )

        with patch(
            "ticketing.authentication.get_supabase_client",
            return_value=mock_client,
        ):
            with self.assertRaises(AuthenticationFailed):
                self.authenticator.authenticate(self.request)

    def test_supabase_network_error_returns_503(self):
        mock_client = Mock()
        mock_client.auth.get_user.side_effect = httpx.ConnectError(
            "Connection failed"
        )

        with patch(
            "ticketing.authentication.get_supabase_client",
            return_value=mock_client,
        ):
            with self.assertRaises(
                AuthenticationServiceUnavailable
            ):
                self.authenticator.authenticate(self.request)

    def test_missing_supabase_user_is_rejected(self):
        mock_client = Mock()
        mock_client.auth.get_user.return_value = SimpleNamespace(
            user=None
        )

        with patch(
            "ticketing.authentication.get_supabase_client",
            return_value=mock_client,
        ):
            with self.assertRaises(AuthenticationFailed):
                self.authenticator.authenticate(self.request)

    def test_invalid_supabase_user_id_is_rejected(self):
        mock_client = Mock()
        mock_client.auth.get_user.return_value = SimpleNamespace(
            user=SimpleNamespace(
                id="not-a-valid-uuid",
                app_metadata={"role": "attendee"},
            )
        )

        with patch(
            "ticketing.authentication.get_supabase_client",
            return_value=mock_client,
        ):
            with self.assertRaises(AuthenticationFailed):
                self.authenticator.authenticate(self.request)

    def test_missing_supabase_configuration_is_not_hidden(self):
        with patch(
            "ticketing.authentication.get_supabase_client",
            side_effect=ImproperlyConfigured(
                "Missing configuration"
            ),
        ):
            with self.assertRaises(ImproperlyConfigured):
                self.authenticator.authenticate(self.request)
