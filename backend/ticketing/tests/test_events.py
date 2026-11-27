from types import SimpleNamespace

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase

from ticketing.permissions import IsOrganiser, IsAttendee
from ticketing.serializers import (
    EventInputSerializer,
    EventCreateSerializer,
)

VALID_EVENT_DATA = {
    "title": "Kigali Cultural Festival",
    "capacity": 500,
    "price": "5000.00",
    "start_datetime": "2026-12-05T10:00:00+02:00",
    "end_datetime": "2026-12-05T18:00:00+02:00",
}


class EventSerializerTests(SimpleTestCase):

    def test_accepts_valid_event(self):
        serializer = EventInputSerializer(data=VALID_EVENT_DATA)

        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_rejects_zero_capacity(self):
        data = {
            **VALID_EVENT_DATA,
            "capacity": 0,
        }
        serializer = EventInputSerializer(data=data)

        self.assertFalse(serializer.is_valid())
        self.assertIn("capacity", serializer.errors)

    def test_rejects_negative_price(self):
        data = {
            **VALID_EVENT_DATA,
            "price": "-100.00",
        }
        serializer = EventInputSerializer(data=data)

        self.assertFalse(serializer.is_valid())
        self.assertIn("price", serializer.errors)

    def test_rejects_blank_title(self):
        data = {
            **VALID_EVENT_DATA,
            "title": "   ",
        }
        serializer = EventInputSerializer(data=data)

        self.assertFalse(serializer.is_valid())
        self.assertIn("title", serializer.errors)

    def test_rejects_end_datetime_before_start_datetime(self):
        data = {
            **VALID_EVENT_DATA,
            "start_datetime": "2026-12-05T18:00:00+02:00",
            "end_datetime": "2026-12-05T10:00:00+02:00",
        }
        serializer = EventInputSerializer(data=data)

        self.assertFalse(serializer.is_valid())
        self.assertIn("end_datetime", serializer.errors)

    def test_rejects_equal_start_and_end_datetime(self):
        data = {
            **VALID_EVENT_DATA,
            "start_datetime": "2026-12-05T10:00:00+02:00",
            "end_datetime": "2026-12-05T10:00:00+02:00",
        }
        serializer = EventInputSerializer(data=data)

        self.assertFalse(serializer.is_valid())
        self.assertIn("end_datetime", serializer.errors)

    def test_accepts_valid_datetime_range(self):
        serializer = EventInputSerializer(data=VALID_EVENT_DATA)

        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_patch_can_supply_only_one_datetime(self):
        serializer = EventInputSerializer(
            data={
                "start_datetime": "2026-12-06T10:00:00+02:00",
            },
            partial=True,
        )

        self.assertTrue(serializer.is_valid(), serializer.errors)


class EventCreateSerializerTests(SimpleTestCase):

    @staticmethod
    def create_image(filename, content, content_type):
        return SimpleUploadedFile(
            name=filename,
            content=content,
            content_type=content_type,
        )

    @staticmethod
    def create_event_data(image):
        return {
            "title": "Kigali Cultural Festival",
            "capacity": 500,
            "price": "5000.00",
            "start_datetime": "2026-12-05T10:00:00+02:00",
            "end_datetime": "2026-12-05T18:00:00+02:00",
            "image": image,
        }

    def test_accepts_valid_jpeg_image(self):
        image = self.create_image(
            "event.jpg",
            b"\xff\xd8\xff" + b"\x00" * 20,
            "image/jpeg",
        )

        serializer = EventCreateSerializer(
            data=self.create_event_data(image)
        )

        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_accepts_valid_png_image(self):
        image = self.create_image(
            "event.png",
            b"\x89PNG\r\n\x1a\n" + b"\x00" * 20,
            "image/png",
        )

        serializer = EventCreateSerializer(
            data=self.create_event_data(image)
        )

        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_accepts_valid_webp_image(self):
        image = self.create_image(
            "event.webp",
            b"RIFF" + b"\x00" * 4 + b"WEBP" + b"\x00" * 20,
            "image/webp",
        )

        serializer = EventCreateSerializer(
            data=self.create_event_data(image)
        )

        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_rejects_image_larger_than_2_mb(self):
        image = self.create_image(
            "large.png",
            b"\x89PNG\r\n\x1a\n" + b"\x00" * (2 * 1024 * 1024),
            "image/png",
        )

        serializer = EventCreateSerializer(
            data=self.create_event_data(image)
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("image", serializer.errors)

    def test_rejects_unsupported_image_type(self):
        image = self.create_image(
            "event.gif",
            b"GIF89a" + b"\x00" * 20,
            "image/gif",
        )

        serializer = EventCreateSerializer(
            data=self.create_event_data(image)
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("image", serializer.errors)

    def test_rejects_invalid_image_signature(self):
        image = self.create_image(
            "fake.png",
            b"NOT_AN_IMAGE_FILE",
            "image/png",
        )

        serializer = EventCreateSerializer(
            data=self.create_event_data(image)
        )

        self.assertFalse(serializer.is_valid())
        self.assertIn("image", serializer.errors)

    def test_rejects_missing_image(self):
        serializer = EventCreateSerializer(data={
            "title": "Kigali Cultural Festival",
            "capacity": 500,
            "price": "5000.00",
            "start_datetime": "2026-12-05T10:00:00+02:00",
            "end_datetime": "2026-12-05T18:00:00+02:00",
        })

        self.assertFalse(serializer.is_valid())
        self.assertIn("image", serializer.errors)


class EventPermissionTests(SimpleTestCase):

    @staticmethod
    def create_request(role, is_authenticated=True):
        return SimpleNamespace(
            user=SimpleNamespace(
                is_authenticated=is_authenticated,
                role=role
            )
        )

    def test_organiser_can_manage_events(self):
        request = self.create_request("organiser")

        self.assertTrue(
            IsOrganiser().has_permission(request, None)
        )

    def test_attendee_cannot_manage_events(self):
        request = self.create_request("attendee")

        self.assertFalse(
            IsOrganiser().has_permission(request, None)
        )

    def test_unauthenticated_user_cannot_manage_events(self):
        request = self.create_request(
            "organiser",
            is_authenticated=False
        )

        self.assertFalse(
            IsOrganiser().has_permission(request, None)
        )

    def test_attendee_can_access_attendee_permissions(self):
        request = self.create_request("attendee")

        self.assertTrue(
            IsAttendee().has_permission(request, None)
        )

    def test_organiser_cannot_access_attendee_permissions(self):
        request = self.create_request("organiser")

        self.assertFalse(
            IsAttendee().has_permission(request, None)
        )

    def test_unauthenticated_user_cannot_access_attendee_permissions(self):
        request = self.create_request(
            "attendee",
            is_authenticated=False
        )

        self.assertFalse(
            IsAttendee().has_permission(request, None)
        )

    def test_unknown_role_cannot_access_organiser_permissions(self):
        request = self.create_request("unknown")

        self.assertFalse(
            IsOrganiser().has_permission(request, None)
        )

    def test_unknown_role_cannot_access_attendee_permissions(self):
        request = self.create_request("unknown")

        self.assertFalse(
            IsAttendee().has_permission(request, None)
        )