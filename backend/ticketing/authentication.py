"""
Supabase JWT authentication for Django REST Framework.

Responsibilities:
- Extract Bearer access token.
- Verify the token through Supabase Auth.
- Retrieve the authenticated user.
- Extract trusted app_metadata role.
- Attach the user to Django request.
"""

from dataclasses import dataclass
from uuid import UUID

import httpx

from django.core.exceptions import ImproperlyConfigured

from rest_framework.authentication import (
    BaseAuthentication,
    get_authorization_header,
)
from rest_framework.exceptions import (
    APIException,
    AuthenticationFailed,
)

from ticketing.supabase_client import get_supabase_client


@dataclass(frozen=True)
class SupabaseUser:
    """Authenticated Supabase user."""

    id: str
    email: str | None
    role: str | None

    @property
    def is_authenticated(self) -> bool:
        return True

    @property
    def is_anonymous(self) -> bool:
        return False

    def __str__(self) -> str:
        return self.email or self.id


class AuthenticationServiceUnavailable(APIException):
    """Supabase authentication service is unavailable."""

    status_code = 503
    default_detail = (
        "Authentication service is temporarily unavailable."
    )
    default_code = "authentication_service_unavailable"


def get_field(obj, field, default=None):
    """Read a field from either an object or dictionary."""

    if isinstance(obj, dict):
        return obj.get(field, default)

    return getattr(obj, field, default)


class SupabaseJWTAuthentication(BaseAuthentication):
    """Authenticate Django API requests using Supabase JWTs."""

    def authenticate(self, request):

        # 1. Read Authorization header
        auth_header = get_authorization_header(request)

        if not auth_header:
            return None

        # 2. Validate Bearer format
        parts = auth_header.split()

        if len(parts) != 2 or parts[0].lower() != b"bearer":
            raise AuthenticationFailed(
                "Invalid Authorization header. "
                "Expected: Bearer <access_token>."
            )

        try:
            access_token = parts[1].decode("utf-8")
        except UnicodeDecodeError as exc:
            raise AuthenticationFailed(
                "Invalid access token encoding."
            ) from exc

        if len(access_token) > 8192:
            raise AuthenticationFailed(
                "Access token is too large."
            )

        # 3. Verify the token using Supabase Auth
        try:
            client = get_supabase_client()

            user_response = client.auth.get_user(
                jwt=access_token
            )

        except ImproperlyConfigured:
            raise

        except httpx.RequestError as exc:
            raise AuthenticationServiceUnavailable() from exc

        except Exception as exc:
            raise AuthenticationFailed(
                "Invalid or expired access token."
            ) from exc

        # 4. Extract the verified Supabase user
        supabase_user = get_field(user_response, "user")

        if supabase_user is None:
            raise AuthenticationFailed(
                "Supabase could not identify the user."
            )

        # 5. Validate user ID
        user_id = get_field(supabase_user, "id")

        if not isinstance(user_id, str):
            user_id = str(user_id) if user_id else None

        if not user_id:
            raise AuthenticationFailed(
                "Authenticated user ID is missing."
            )

        try:
            user_id = str(UUID(user_id))
        except (ValueError, TypeError, AttributeError) as exc:
            raise AuthenticationFailed(
                "Supabase returned an invalid user ID."
            ) from exc

        # 6. Extract trusted application metadata
        app_metadata = get_field(
            supabase_user,
            "app_metadata",
            {},
        ) or {}

        if not isinstance(app_metadata, dict):
            raise AuthenticationFailed(
                "Invalid application metadata."
            )

        role = app_metadata.get("role", "attendee")

        if role not in ("organiser", "attendee"):
            role = None

        # 7. Construct authenticated Django user
        user = SupabaseUser(
            id=user_id,
            email=get_field(supabase_user, "email"),
            role=role,
        )

        # Return authenticated user and original token
        return user, access_token

    def authenticate_header(self, request):
        """Return the expected authentication scheme."""

        return "Bearer"