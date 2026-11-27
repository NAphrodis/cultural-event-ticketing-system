import os
import sys

import django
from pathlib import Path

# Initialise Django settings.
os.environ.setdefault(
    "DJANGO_SETTINGS_MODULE",
    "config.settings",
)

django.setup()

from django.conf import settings
from supabase import ClientOptions, create_client


def main():
    print("\nTEMPORARY TEST ROLE MANAGER")
    print("--------------------------")

    role = input(
        "Enter role (organiser/attendee): "
    ).strip().lower()

    if role not in {"organiser", "attendee"}:
        print("Invalid role.")
        sys.exit(1)

    user_id = input(
        "Enter the Supabase Auth user UUID: "
    ).strip()

    if not user_id:
        print("User ID is required.")
        sys.exit(1)

    supabase_url = getattr(
        settings,
        "SUPABASE_URL",
        None,
    )

    secret_key = getattr(
        settings,
        "SUPABASE_SECRET_KEY",
        None,
    )

    if not supabase_url or not secret_key:
        print(
            "Supabase configuration is missing. "
            "Check the existing Django settings."
        )
        sys.exit(1)

    client = create_client(
        supabase_url,
        secret_key,
        options=ClientOptions(
            auto_refresh_token=False,
            persist_session=False,
        ),
    )

    try:
        # Update the trusted application metadata.
        client.auth.admin.update_user_by_id(
            user_id,
            {
                "app_metadata": {
                    "role": role,
                }
            },
        )

        # Verify the updated role.
        response = client.auth.admin.get_user_by_id(user_id)

        user = response.user
        actual_role = (user.app_metadata or {}).get("role")

        if actual_role != role:
            raise RuntimeError(
                "Role verification failed."
            )

        print("\nSUCCESS")
        print(f"Application role updated to: {actual_role}")

        if role == "organiser":
            print(
                "You can now test the organiser scanner."
            )
        else:
            print(
                "The account has been restored to attendee."
            )

    except Exception as error:
        print("\nRole update failed.")
        print(str(error))
        sys.exit(1)


if __name__ == "__main__":
    main()