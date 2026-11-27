
"""
Role-based permissions for Cultural Event Ticketing System.

Supported roles:
- organiser
- attendee
"""

from rest_framework.permissions import BasePermission


class IsOrganiser(BasePermission):
    """Allow access only to authenticated organisers."""

    message = "Organiser access is required."

    def has_permission(self, request, view):

        user = request.user

        return bool(
            user
            and user.is_authenticated
            and user.role == "organiser"
        )


class IsAttendee(BasePermission):
    """Allow access only to authenticated attendees."""

    message = "Attendee access is required."

    def has_permission(self, request, view):

        user = request.user

        return bool(
            user
            and user.is_authenticated
            and user.role == "attendee"
        )
