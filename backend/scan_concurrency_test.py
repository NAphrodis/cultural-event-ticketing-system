from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from collections import Counter

from ticketing.services import scan_ticket, ServiceError

TICKET_CODE = "SAMPLE-ART-001"
NUMBER_OF_REQUESTS = 5

barrier = Barrier(NUMBER_OF_REQUESTS)


def scan_worker(request_number):
    try:
        barrier.wait(timeout=15)

        result = scan_ticket(TICKET_CODE)

        return {
            "request": request_number,
            "status": "ACCEPTED",
            "code": None,
            "message": result["message"],
        }

    except ServiceError as exc:
        return {
            "request": request_number,
            "status": "REJECTED",
            "code": exc.code,
            "message": exc.message,
        }

    except Exception as exc:
        return {
            "request": request_number,
            "status": "UNEXPECTED_ERROR",
            "code": type(exc).__name__,
            "message": str(exc),
        }


print("\nTICKET SCAN CONCURRENCY TEST")
print("=" * 45)
print(f"Ticket: {TICKET_CODE}")
print(f"Concurrent requests: {NUMBER_OF_REQUESTS}")
print("Starting requests...\n")

with ThreadPoolExecutor(max_workers=NUMBER_OF_REQUESTS) as executor:
    results = list(executor.map(scan_worker, range(1, NUMBER_OF_REQUESTS + 1)))

for result in results:
    print(
        f"Request {result['request']}: "
        f"{result['status']} | "
        f"{result['code']} | "
        f"{result['message']}"
    )

counts = Counter(result["status"] for result in results)
accepted = counts["ACCEPTED"]
rejected = counts["REJECTED"]
unexpected = counts["UNEXPECTED_ERROR"]

print("\nSUMMARY")
print("-" * 45)
print(f"Accepted: {accepted}")
print(f"Rejected: {rejected}")
print(f"Unexpected errors: {unexpected}")

print("\nEXPECTED RESULT")
if (
    accepted == 1
    and rejected == NUMBER_OF_REQUESTS - 1
    and unexpected == 0
    and all(
        result["code"] == "TICKET_ALREADY_SCANNED"
        for result in results
        if result["status"] == "REJECTED"
    )
):
    print("PASS: Exactly one request scanned the ticket.")
else:
    print("FAIL: The results do not match the expected behavior.")
