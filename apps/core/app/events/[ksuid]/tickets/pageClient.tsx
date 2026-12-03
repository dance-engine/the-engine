'use client'
import { useEffect, useState } from "react";
import Link from "next/link";
import useClerkSWR from "@dance-engine/utils/clerkSWR";
import { useOrgContext } from "@dance-engine/utils/OrgContext";
import { useAuth, useUser } from "@clerk/nextjs";
import Spinner from "@dance-engine/ui/general/Spinner";
import { IoCheckmarkDoneOutline, IoCloudOffline } from "react-icons/io5";
import { CorsError } from "@dance-engine/utils/clerkSWR";
import { TicketType } from "@dance-engine/schemas/ticket";
import dynamic from "next/dynamic";
import { IoEyeOutline, IoMailOutline } from "react-icons/io5";
import ActionIconButton from "@dance-engine/ui/actions/ActionIconButton";
import ActionRow from "@dance-engine/ui/actions/ActionRow";
import { useLayoutSearch } from "../../../components/LayoutSearchContext";
import { FaCheckCircle, FaRegCircle } from "react-icons/fa";
import DestructiveButton from "@dance-engine/ui/general/DestructiveButton";
import { isSuperAdmin } from "../../../lib/isSuperAdmin";

const BasicList = dynamic(() => import('@dance-engine/ui/list/BasicList'), {
  ssr: false,
});

interface TicketsClientProps {
  ksuid: string;
}

const PageTicketsClient = ({ ksuid }: TicketsClientProps) => {
  const { getToken } = useAuth();
  const { user } = useUser();
  const { activeOrg } = useOrgContext();
  const { debouncedQuery, setRawQuery } = useLayoutSearch();
  const baseUrl = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/{org}/${ksuid}/tickets`;
  const ticketsUrl = baseUrl.replace('/{org}', activeOrg ? `/${activeOrg}` : '');
  const sendTicketsUrl = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/{org}/${ksuid}/tickets/send`;
  const deleteTicketsUrl = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/{org}/${ksuid}/tickets`;

  const { data: ticketsData, error, isLoading } = useClerkSWR(
    activeOrg ? ticketsUrl : null,
    { suspense: false }
  );

  const [tickets, setTickets] = useState<TicketType[]>([]);
  const [resendingTicketKsuid, setResendingTicketKsuid] = useState<string | null>(null);
  const [checkingInTicketKsuid, setCheckingInTicketKsuid] = useState<string | null>(null);
  const [resendStatus, setResendStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [ticketDeleteStatus, setTicketDeleteStatus] = useState<"idle" | "deleting" | "deleted" | "error">("idle");

  const canDeleteTickets = isSuperAdmin(user?.publicMetadata);

  useEffect(() => {
    const { tickets: eventTickets = [] } = ticketsData || {};
    setTickets(Array.isArray(eventTickets) ? eventTickets : Object.values(eventTickets || {}));
  }, [ticketsData]);

  const resendTicketEmail = async (ticketKsuid: string) => {
    if (!activeOrg || !ticketKsuid.trim()) {
      return;
    }

    try {
      setResendingTicketKsuid(ticketKsuid);
      setResendStatus(null);

      const token = await getToken();
      const endpoint = sendTicketsUrl.replace('/{org}', `/${activeOrg}`);

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ tickets: [ticketKsuid] }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof payload?.message === 'string'
            ? payload.message
            : 'Failed to resend ticket email.',
        );
      }

      setResendStatus({
        type: 'success',
        message: `Ticket email resend requested for ${ticketKsuid}.`,
      });
    } catch (error) {
      setResendStatus({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to resend ticket email.',
      });
    } finally {
      setResendingTicketKsuid(null);
    }
  };

  const deleteAllTickets = async () => {
    if (!activeOrg || ticketDeleteStatus === "deleting") {
      return;
    }

    try {
      setTicketDeleteStatus("deleting");

      const token = await getToken();
      const endpoint = deleteTicketsUrl.replace('/{org}', `/${activeOrg}`);
      const res = await fetch(endpoint, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof payload?.message === 'string'
            ? payload.message
            : 'Failed to delete tickets.',
        );
      }

      setTicketDeleteStatus('deleted');
      setTickets([]);
    } catch (error) {
      setTicketDeleteStatus('error');
      console.error('Failed to delete all tickets:', error);
    }
  };

  const checkInTicket = async (record: Record<string, unknown>) => {
    const ticketKsuid = String(record.ksuid || '').trim();
    const customerEmail = String(record.customer_email || '').trim();

    if (!activeOrg || !ticketKsuid) {
      return;
    }

    if (!customerEmail) {
      setResendStatus({
        type: 'error',
        message: `Ticket ${ticketKsuid} has no customer email, so it can't be checked in.`,
      });
      return;
    }

    try {
      setCheckingInTicketKsuid(ticketKsuid);
      setResendStatus(null);

      const token = await getToken();
      const endpoint = `${process.env.NEXT_PUBLIC_DANCE_ENGINE_API}/{org}/${ksuid}/tickets/${ticketKsuid}/use`.replace(
        '/{org}',
        `/${activeOrg}`,
      );

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ customer_email: customerEmail }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof payload?.message === 'string'
            ? payload.message
            : typeof payload?.reason === 'string'
              ? payload.reason
              : 'Failed to check in ticket.',
        );
      }

      setTickets((previousTickets) =>
        previousTickets.map((ticket) => {
          if (String((ticket as Record<string, unknown>).ksuid || '') !== ticketKsuid) {
            return ticket;
          }

          return {
            ...ticket,
            ticket_status: 'used',
            admission_status: 'checked_in',
            checked_in_at: new Date().toISOString(),
          } as TicketType;
        }),
      );

      setResendStatus({
        type: 'success',
        message: `Ticket ${ticketKsuid} checked in.`,
      });
    } catch (error) {
      setResendStatus({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to check in ticket.',
      });
    } finally {
      setCheckingInTicketKsuid(null);
    }
  };

  if (!activeOrg) {
    return <div className="px-4 py-4 text-gray-600 dark:text-dark-secondary">No active organization selected</div>;
  }

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 px-4 py-4 bg-pear-on-light text-gray-900 dark:text-white font-semibold w-full">
        <Spinner className="w-5 h-5" /> Loading event...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 px-4 py-4 bg-red-800 text-white w-full">
        <IoCloudOffline className="w-6 h-6" />
        {error instanceof CorsError ? "Failed to load event (CORS error)" : "Failed to load event"}
      </div>
    );
  }

  return (
    <div className="w-full space-y-8">
      {/* Tickets Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4 px-4 lg:px-8">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Tickets ({tickets.length})</h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-dark-secondary">View tickets for this event</p>
          </div>
          <div className="flex items-center gap-3">
            {canDeleteTickets ? (
              ticketDeleteStatus === 'deleted' ? (
                <span className="text-sm font-semibold text-green-700 dark:text-green-300">Tickets deleted</span>
              ) : (
                <DestructiveButton
                  record={{ eventKsuid: ksuid, organisation: activeOrg }}
                  onClick={deleteAllTickets}
                  className="inline-flex items-center rounded-md bg-keppel-on-light px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90"
                >
                  {ticketDeleteStatus === 'deleting' ? 'Deleting tickets...' : 'Delete all tickets'}
                </DestructiveButton>
              )
            ) : null}
            <Link
              href={`/tickets/new?event=${encodeURIComponent(ksuid)}&returnTo=${encodeURIComponent(`/events/${ksuid}/tickets`)}`}
              className="inline-flex items-center rounded-md bg-dark-background px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-dark-highlight"
            >
              Create ticket
            </Link>
          </div>
        </div>
        {ticketDeleteStatus === 'error' ? (
          <div className="mx-4 rounded border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-sm text-red-800 dark:text-red-300 lg:mx-8">
            Unable to delete tickets. Check your permissions and try again.
          </div>
        ) : null}
        {resendStatus ? (
          <div
            className={`mx-4 rounded px-4 py-3 text-sm lg:mx-8 ${
              resendStatus.type === 'success'
                ? 'bg-green-50 dark:bg-green-500/10 text-green-800 dark:text-green-300 border border-green-200 dark:border-green-500/30'
                : 'bg-red-50 dark:bg-red-500/10 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-500/30'
            }`}
          >
            {resendStatus.message}
          </div>
        ) : null}
        <BasicList 
          entity="TICKET"
          columns={["name_on_ticket", "customer_email", "name", "ticket_status", "financial_status", "admission_status"]}
          formats={[undefined, undefined, undefined]}
          columnValueAdapters={{
            admission_status: {
              displayValue: (value) => {
                const status = String(value ?? '')
                const isCheckedIn = status === 'checked_in'
                const label = isCheckedIn ? 'checked-in' : 'unused'

                return (
                  <span className="inline-flex items-center" title={label} aria-label={label}>
                    {isCheckedIn ? (
                      <FaCheckCircle className="h-4 w-4 text-green-600 dark:text-green-400" />
                    ) : (
                      <FaRegCircle className="h-4 w-4 text-gray-400 dark:text-gray-500" />
                    )}
                    <span className="sr-only">{label}</span>
                  </span>
                )
              },
              searchText: (value) => {
                const status = String(value ?? '')
                if (status === 'checked_in') return 'checked-in checked in used admitted'
                if (status === 'not_checked_in') return 'unused unredeemed'
                if (status === 'denied') return 'denied rejected blocked'
                return status
              },
            },
          }}
          records={tickets as Record<string, unknown>[]}
          activeOrg={activeOrg || ''}
          parentKsuid={ksuid}
          parentEntityName="event"
          searchQuery={debouncedQuery}
          onClearSearch={() => setRawQuery('')}
          showEditAction={false}
          showDeleteAction={false}
          rowActions={(record) => (
            <ActionRow>
              <ActionIconButton
                label="Check in"
                icon={<IoCheckmarkDoneOutline className="h-5 w-5" />}
                disabled={
                  checkingInTicketKsuid === String(record.ksuid) ||
                  String(record.admission_status || '') === 'checked_in' ||
                  String(record.ticket_status || '') === 'used'
                }
                onClick={() => {
                  void checkInTicket(record);
                }}
              />
              <ActionIconButton
                label="Resend ticket"
                icon={<IoMailOutline className="h-5 w-5" />}
                disabled={resendingTicketKsuid === String(record.ksuid)}
                onClick={() => {
                  const ticketId = String(record.ksuid || '').trim();
                  if (ticketId) {
                    void resendTicketEmail(ticketId);
                  }
                }}
              />
              <ActionIconButton
                href={`/events/${ksuid}/tickets/${String(record.ksuid)}`}
                label="View ticket"
                icon={<IoEyeOutline className="h-5 w-5" />}
              />
            </ActionRow>
          )}
        />
      </div>
    </div>
  );
};

export default PageTicketsClient;
