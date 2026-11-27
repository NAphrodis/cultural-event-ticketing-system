
"""
Supabase client configuration.

Provides a reusable server-side Supabase client
for Django database operations.
"""

from functools import lru_cache

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured

from supabase import Client, ClientOptions, create_client


@lru_cache(maxsize=1)
def get_supabase_client() -> Client:
    """
    Create and cache a synchronous Supabase client.

    Uses the public ClientOptions export, which is
    compatible with create_client().
    """

    supabase_url = settings.SUPABASE_URL
    supabase_secret_key = settings.SUPABASE_SECRET_KEY

    # Validate configuration
    if not supabase_url:
        raise ImproperlyConfigured(
            "SUPABASE_URL is missing from backend/.env"
        )

    if not supabase_secret_key:
        raise ImproperlyConfigured(
            "SUPABASE_SECRET_KEY is missing from backend/.env"
        )

    if not supabase_url.startswith("https://"):
        raise ImproperlyConfigured(
            "SUPABASE_URL must use HTTPS."
        )

    if not supabase_secret_key.startswith("sb_secret_"):
        raise ImproperlyConfigured(
            "Expected a Supabase secret API key."
        )

    # Initialize the synchronous Supabase client
    client = create_client(
        supabase_url,
        supabase_secret_key,
        options=ClientOptions(
            auto_refresh_token=False,
            persist_session=False,
        ),
    )

    return client
