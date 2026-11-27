
"""
Serializers for Cultural Event Ticketing System.

The application uses Supabase PostgreSQL directly.
These serializers validate API input and format API responses.
No Django ORM models are required.
"""

from decimal import Decimal

from rest_framework import serializers


# =========================================================
# 1. EVENT INPUT SERIALIZER
# =========================================================

class EventInputSerializer(serializers.Serializer):
    """
    Validate data for creating and updating events.

    Event dates are required during creation.
    During PATCH, supplied fields are optional.
    """

    title = serializers.CharField(
        trim_whitespace=True
    )

    capacity = serializers.IntegerField(
        min_value=1
    )

    price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.00")
    )

    start_datetime = serializers.DateTimeField()

    end_datetime = serializers.DateTimeField()

    def validate(self, attrs):
        """
        Validate the date range when both dates are supplied.

        For PATCH requests that supply only one date, the database
        function validates it against the existing date.
        """
        start_datetime = attrs.get("start_datetime")
        end_datetime = attrs.get("end_datetime")

        if (
            start_datetime is not None
            and end_datetime is not None
            and end_datetime <= start_datetime
        ):
            raise serializers.ValidationError({
                "end_datetime": (
                    "End date and time must be later than "
                    "start date and time."
                )
            })

        return attrs


# =========================================================
# 2. EVENT CREATE SERIALIZER
# =========================================================

class EventCreateSerializer(EventInputSerializer):
    """
    Validate event creation data, including its image.

    Accepted image formats:
    - JPEG
    - PNG
    - WebP

    Maximum image size: 2 MB.
    """

    MAX_IMAGE_SIZE = 2 * 1024 * 1024

    ALLOWED_IMAGE_TYPES = {
        "image/jpeg": "jpeg",
        "image/png": "png",
        "image/webp": "webp",
    }

    image = serializers.FileField(
        write_only=True,
        required=True,
        allow_empty_file=False,
    )

    def validate_image(self, image):
        if image.size > self.MAX_IMAGE_SIZE:
            raise serializers.ValidationError(
                "Image size must not exceed 2 MB."
            )

        content_type = getattr(image, "content_type", None)

        if content_type not in self.ALLOWED_IMAGE_TYPES:
            raise serializers.ValidationError(
                "Only JPEG, PNG and WebP images are allowed."
            )

        # Check the actual file signature rather than
        # trusting the filename or MIME type alone.
        image.seek(0)
        file_signature = image.read(12)
        image.seek(0)

        valid_signatures = {
            "image/jpeg": (
                file_signature.startswith(b"\xff\xd8\xff")
            ),
            "image/png": (
                file_signature.startswith(
                    b"\x89PNG\r\n\x1a\n"
                )
            ),
            "image/webp": (
                len(file_signature) >= 12
                and file_signature.startswith(b"RIFF")
                and file_signature[8:12] == b"WEBP"
            ),
        }

        if not valid_signatures.get(content_type, False):
            raise serializers.ValidationError(
                "The uploaded file is not a valid image."
            )

        return image


# =========================================================
# 3. EVENT RESPONSE SERIALIZER
# =========================================================

class EventSerializer(serializers.Serializer):
    """Format event records returned by the API."""

    id = serializers.UUIDField(read_only=True)

    title = serializers.CharField(read_only=True)

    capacity = serializers.IntegerField(read_only=True)

    price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        read_only=True
    )

    image_url = serializers.URLField(
        read_only=True,
        allow_null=True,
    )

    start_datetime = serializers.DateTimeField(read_only=True)

    end_datetime = serializers.DateTimeField(read_only=True)


# =========================================================
# 4. TICKET RESPONSE SERIALIZER
# =========================================================

class TicketSerializer(serializers.Serializer):
    """Format ticket records returned by the API."""

    id = serializers.UUIDField(read_only=True)

    event_id = serializers.UUIDField(read_only=True)

    buyer_id = serializers.UUIDField(read_only=True)

    code = serializers.CharField(read_only=True)

    scanned = serializers.BooleanField(read_only=True)

    status = serializers.CharField(read_only=True)

    cancelled_at = serializers.DateTimeField(
        read_only=True,
        allow_null=True,
    )


# =========================================================
# 5. TICKET PURCHASE SERIALIZER
# =========================================================

class TicketPurchaseSerializer(serializers.Serializer):
    """
    Validate ticket purchase requests.

    The client supplies only event_id.

    buyer_id is obtained from the verified Supabase user.
    code is generated by the PostgreSQL function.
    scanned defaults to FALSE in the database.
    status defaults to ACTIVE in the database.
    cancelled_at defaults to NULL in the database.
    """

    event_id = serializers.UUIDField()

    def validate(self, attrs):
        """Prevent clients from supplying server-controlled fields."""

        forbidden_fields = {
            "id",
            "buyer_id",
            "code",
            "scanned",
            "status",
            "cancelled_at",
        }

        supplied_fields = forbidden_fields.intersection(
            self.initial_data.keys()
        )

        if supplied_fields:
            raise serializers.ValidationError({
                field: (
                    "This field is generated or controlled "
                    "by the server."
                )
                for field in sorted(supplied_fields)
            })

        return attrs


# =========================================================
# 6. TICKET SCAN SERIALIZER
# =========================================================

class TicketScanSerializer(serializers.Serializer):
    """Validate QR ticket scan requests."""

    code = serializers.CharField(
        trim_whitespace=True
    )

    def validate_code(self, value):
        """Reject an empty or whitespace-only ticket code."""

        if not value:
            raise serializers.ValidationError(
                "Ticket code cannot be empty."
            )

        return value
