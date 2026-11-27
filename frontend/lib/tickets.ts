
/**
 * Ticket status values returned by the Django API.
 */
export type TicketStatus = "ACTIVE" | "CANCELLED";

/**
 * Ticket record returned by the Django API.
 */
export interface TicketRecord {
  id: string;
  event_id: string;
  buyer_id: string;
  code: string;
  scanned: boolean;
  status: TicketStatus;
  cancelled_at: string | null;
}
