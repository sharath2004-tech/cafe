import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  List,
  Plus,
  StickyNote,
  Users,
  X,
} from 'lucide-react';
import {
  Customer,
  Order,
  Reservation,
  ReservationStatus,
  RestaurantTable,
  WaitlistEntry,
} from '../../types';
import { useNow } from '../../hooks/useNow';
import {
  addDaysKey,
  dateKey,
  formatClock,
  formatDateShort,
  formatHHMM,
  parseHHMM,
} from '../../lib/time';
import { Modal } from '../Modal';
import { ReservationDialog } from './ReservationDialog';
import { SeatPartyDialog } from './SeatPartyDialog';
import { WaitlistPanel } from './WaitlistPanel';

interface ReservationsViewProps {
  reservations: Reservation[];
  waitlist: WaitlistEntry[];
  tables: RestaurantTable[];
  customers: Customer[];
  orders: Order[];
  onSaveReservation: (r: Reservation) => void;
  onSaveWaitlistEntry: (w: WaitlistEntry) => void;
  onSeatParty: (params: {
    tableNumber: number;
    guestCount: number;
    customerId: string | null;
    customerName: string | null;
    reservationId?: string;
    waitlistId?: string;
  }) => void;
  onOpenOrder: (order: Order) => void;
  onOpenCustomer: (customerId: string) => void;
  onShowToast: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

const SLOT_WIDTH = 72; // 30 min
const TIMELINE_START_MIN = 11 * 60;
const TIMELINE_END_MIN = 23 * 60;
const TOTAL_SLOTS = 24;

function statusPill(status: ReservationStatus | string) {
  switch (status) {
    case 'booked':
    case 'confirmed':
      return { label: 'Booked', cls: 'bg-white border border-[#2B1B12] text-[#2B1B12]' };
    case 'arrived':
      return { label: 'Arrived', cls: 'bg-[#FFF2D1] border border-[#825400] text-[#825400]' };
    case 'seated':
      return { label: 'Seated', cls: 'bg-[#FDF4E7] border border-[#6E1414] text-[#6E1414]' };
    case 'no_show':
      return { label: 'No-show', cls: 'bg-[#FDECEC] border border-[#AD3030] text-[#AD3030]' };
    case 'cancelled':
      return { label: 'Cancelled', cls: 'bg-[#FAF6EE] border border-[#E3D5BE] text-[#6B584C]' };
    default:
      return { label: 'Booked', cls: 'bg-white border border-[#2B1B12] text-[#2B1B12]' };
  }
}

export function ReservationsView({
  reservations,
  waitlist,
  tables,
  customers,
  orders,
  onSaveReservation,
  onSaveWaitlistEntry,
  onSeatParty,
  onOpenOrder,
  onOpenCustomer,
  onShowToast,
}: ReservationsViewProps) {
  const now = useNow(30000);
  const todayKey = dateKey(now);
  const tomorrowKey = addDaysKey(todayKey, 1);
  const minDateKey = addDaysKey(todayKey, -7);
  const maxDateKey = addDaysKey(todayKey, 30);

  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [viewMode, setViewMode] = useState<'timeline' | 'list'>('timeline');
  const [mobileTab, setMobileTab] = useState<'bookings' | 'waitlist'>('bookings');
  const [listFilter, setListFilter] = useState<'all' | 'upcoming' | 'seated' | 'inactive'>('all');

  const [drawerResId, setDrawerResId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'no_show' | 'cancelled' | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRes, setEditingRes] = useState<Reservation | null>(null);
  const [prefillTime, setPrefillTime] = useState<string>('19:00');
  const [prefillTableId, setPrefillTableId] = useState<string | null>(null);

  const [seatTarget, setSeatTarget] = useState<
    | { kind: 'reservation'; res: Reservation }
    | { kind: 'waitlist'; entry: WaitlistEntry }
    | null
  >(null);

  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const isToday = selectedDate === todayKey;

  useEffect(() => {
    const el = timelineScrollRef.current;
    if (!el) return;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const inService = nowMin >= TIMELINE_START_MIN && nowMin <= 22 * 60;
    const targetMin = isToday && inService
      ? Math.min(Math.max(TIMELINE_START_MIN, nowMin - 60), 17 * 60)
      : 17 * 60;
    const scrollLeft = Math.max(0, ((targetMin - TIMELINE_START_MIN) / 30) * SLOT_WIDTH);
    el.scrollLeft = scrollLeft;
  }, [selectedDate, viewMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const dayReservations = useMemo(
    () =>
      reservations
        .filter((r) => r.date === selectedDate)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [reservations, selectedDate]
  );

  const activeWaitlist = useMemo(
    () => waitlist.filter((w) => w.status === 'waiting' || w.status === 'notified'),
    [waitlist]
  );

  const summary = useMemo(() => {
    const upcoming = dayReservations.filter(
      (r) => r.status === 'booked' || (r.status as string) === 'confirmed' || r.status === 'arrived'
    );
    const bookedCovers = upcoming.reduce((s, r) => s + r.partySize, 0);
    const arrived = dayReservations.filter((r) => r.status === 'arrived').length;
    const seated = dayReservations.filter((r) => r.status === 'seated').length;
    const noShows = dayReservations.filter((r) => r.status === 'no_show').length;
    const avgQuote =
      activeWaitlist.length > 0
        ? Math.round(
            activeWaitlist.reduce((s, w) => s + w.quotedMinutes, 0) / activeWaitlist.length
          )
        : 0;
    return {
      bookedParties: upcoming.length,
      bookedCovers,
      arrived,
      seated,
      noShows,
      waitCount: activeWaitlist.length,
      avgQuote,
    };
  }, [dayReservations, activeWaitlist]);

  const drawerRes = useMemo(
    () => (drawerResId ? reservations.find((r) => r.id === drawerResId) || null : null),
    [drawerResId, reservations]
  );

  const dateLabel = useMemo(() => {
    const short = formatDateShort(selectedDate);
    if (selectedDate === todayKey) return `Today · ${short}`;
    if (selectedDate === tomorrowKey) return `Tomorrow · ${short}`;
    return short;
  }, [selectedDate, todayKey, tomorrowKey]);

  const hasUnassigned = dayReservations.some(
    (r) => !r.tableId && r.status !== 'cancelled'
  );

  const timelineRows = useMemo(() => {
    const rows: Array<{ id: string | null; title: string; subtitle: string }> = [];
    if (hasUnassigned) {
      rows.push({ id: null, title: 'Unassigned', subtitle: 'No table yet' });
    }
    for (const t of tables) {
      rows.push({
        id: t.id,
        title: `T${t.number}`,
        subtitle: `${t.capacity}-top · ${t.area}`,
      });
    }
    return rows;
  }, [hasUnassigned, tables]);

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const showNowLine =
    isToday && nowMin >= TIMELINE_START_MIN && nowMin <= TIMELINE_END_MIN;
  const nowLeftPx = ((nowMin - TIMELINE_START_MIN) / 30) * SLOT_WIDTH;

  const filteredList = useMemo(() => {
    return dayReservations.filter((r) => {
      if (listFilter === 'upcoming') return r.status === 'booked' || r.status === 'arrived';
      if (listFilter === 'seated') return r.status === 'seated';
      if (listFilter === 'inactive') return r.status === 'no_show' || r.status === 'cancelled';
      return true;
    });
  }, [dayReservations, listFilter]);

  const lunchList = filteredList.filter((r) => parseHHMM(r.time) < 16 * 60);
  const dinnerList = filteredList.filter((r) => parseHHMM(r.time) >= 16 * 60);

  const handleMarkArrived = (r: Reservation) => {
    onSaveReservation({
      ...r,
      status: 'arrived',
      arrivedAt: new Date().toISOString(),
    });
    onShowToast(`${r.guestName} marked arrived.`, 'info');
  };

  const handleConfirmStatus = (r: Reservation, nextStatus: 'no_show' | 'cancelled') => {
    onSaveReservation({ ...r, status: nextStatus });
    setConfirmAction(null);
    onShowToast(
      nextStatus === 'no_show'
        ? `${r.guestName} marked as no-show.`
        : `Reservation for ${r.guestName} cancelled.`,
      'info'
    );
  };

  const handleRestoreBooked = (r: Reservation) => {
    onSaveReservation({ ...r, status: 'booked' });
    onShowToast(`Restored ${r.guestName} to booked.`, 'info');
  };

  const openNewDialog = (time = '19:00', tableId: string | null = null) => {
    setEditingRes(null);
    setPrefillTime(time);
    setPrefillTableId(tableId);
    setDialogOpen(true);
  };

  const renderPrimaryAction = (r: Reservation) => {
    if (r.status === 'booked') {
      return (
        <button
          type="button"
          disabled={!isToday}
          title={!isToday ? 'Available on the day' : undefined}
          onClick={(e) => {
            e.stopPropagation();
            handleMarkArrived(r);
          }}
          className="h-11 px-3.5 rounded-lg border border-[#825400] bg-[#FFF2D1] text-[13px] font-semibold text-[#825400] hover:bg-[#ffe8b0] disabled:opacity-45 disabled:cursor-not-allowed"
        >
          Mark arrived
        </button>
      );
    }
    if (r.status === 'arrived') {
      return (
        <button
          type="button"
          disabled={!isToday}
          title={!isToday ? 'Available on the day' : undefined}
          onClick={(e) => {
            e.stopPropagation();
            setSeatTarget({ kind: 'reservation', res: r });
          }}
          className="h-12 px-4 rounded-lg bg-[#6E1414] text-white text-[13px] font-semibold hover:bg-[#550E0E] disabled:opacity-45 disabled:cursor-not-allowed"
        >
          Seat at table
        </button>
      );
    }
    if (r.status === 'seated' && r.orderId) {
      const ord = orders.find((o) => o.id === r.orderId && o.serviceStatus !== 'closed');
      if (ord) {
        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenOrder(ord);
            }}
            className="h-11 px-3.5 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-semibold text-[#2B1B12] hover:bg-[#FAF6EE]"
          >
            Open check
          </button>
        );
      }
    }
    if (r.status === 'no_show' || r.status === 'cancelled') {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleRestoreBooked(r);
          }}
          className="h-11 px-3.5 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-semibold text-[#2B1B12] hover:bg-[#FAF6EE]"
        >
          Restore to booked
        </button>
      );
    }
    return null;
  };

  const renderListGroup = (title: string, items: Reservation[]) => {
    if (items.length === 0) return null;
    return (
      <div>
        <div className="sticky top-0 z-10 px-4 py-2 bg-[#FAF6EE] border-b border-[#E3D5BE] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B584C]">
          {title} ({items.length})
        </div>
        <div className="divide-y divide-[#E3D5BE]">
          {items.map((r) => {
            const tbl = r.tableId ? tables.find((t) => t.id === r.tableId) : null;
            const pill = statusPill(r.status);
            return (
              <div
                key={r.id}
                onClick={() => {
                  setConfirmAction(null);
                  setDrawerResId(r.id);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setConfirmAction(null);
                    setDrawerResId(r.id);
                  }
                }}
                className="p-4 min-h-[64px] hover:bg-[#FAF6EE]/60 cursor-pointer flex flex-col md:flex-row md:items-center gap-3 justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#6E1414]"
              >
                <div className="flex items-start md:items-center gap-4 min-w-0">
                  <span className="w-20 font-semibold text-[15px] text-[#2B1B12] tabular-nums shrink-0">
                    {formatHHMM(r.time)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`font-semibold text-[15px] text-[#2B1B12] ${r.status === 'no_show' ? 'line-through' : ''}`}>
                        {r.guestName}
                      </span>
                      {r.notes && (
                        <span title={r.notes} className="text-[#6B584C]">
                          <StickyNote className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] text-[#6B584C]">{r.phone || 'No phone'}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-4 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[#2B1B12] tabular-nums">
                    <Users className="w-3.5 h-3.5 text-[#6B584C]" />
                    {r.partySize}
                  </span>
                  <span className={`text-[13px] font-medium w-24 ${tbl ? 'text-[#2B1B12]' : 'text-[#6B584C]'}`}>
                    {tbl ? `T${tbl.number}` : 'Unassigned'}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${pill.cls}`}>
                    {pill.label}
                  </span>
                  <div className="w-full md:w-auto flex justify-end">
                    {renderPrimaryAction(r)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Header */}
      <div className="pb-4 border-b border-[#E3D5BE] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1
            id="view-title"
            tabIndex={-1}
            className="font-serif font-semibold text-[24px] leading-tight text-[#2B1B12] focus:outline-none"
          >
            Reservations
          </h1>
          <p className="mt-1 text-[13px] text-[#6B584C]">
            Bookings and the walk-in waitlist for the dining room and patio.
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {/* Date control */}
          <div className="inline-flex items-center rounded-lg border border-[#E3D5BE] bg-white">
            <button
              type="button"
              aria-label="Previous day"
              disabled={selectedDate <= minDateKey}
              onClick={() => setSelectedDate((d) => addDaysKey(d, -1))}
              className="w-11 h-11 flex items-center justify-center text-[#2B1B12] hover:bg-[#FAF6EE] disabled:opacity-40 rounded-l-lg"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 font-semibold text-[15px] text-[#2B1B12] whitespace-nowrap">
              {dateLabel}
            </span>
            <button
              type="button"
              aria-label="Next day"
              disabled={selectedDate >= maxDateKey}
              onClick={() => setSelectedDate((d) => addDaysKey(d, 1))}
              className="w-11 h-11 flex items-center justify-center text-[#2B1B12] hover:bg-[#FAF6EE] disabled:opacity-40 rounded-r-lg"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {!isToday && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayKey)}
              className="h-11 px-3.5 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-semibold text-[#6E1414] hover:bg-[#FDF4E7]"
            >
              Today
            </button>
          )}

          {/* View toggle >= 768 */}
          <div className="hidden md:inline-flex rounded-lg border border-[#E3D5BE] bg-white p-0.5">
            <button
              type="button"
              aria-pressed={viewMode === 'timeline'}
              onClick={() => setViewMode('timeline')}
              className={`h-10 px-3 rounded-md text-[13px] font-semibold flex items-center gap-1.5 ${
                viewMode === 'timeline'
                  ? 'bg-[#2B1B12] text-white'
                  : 'text-[#2B1B12] hover:bg-[#FAF6EE]'
              }`}
            >
              <CalendarRange className="w-4 h-4" />
              <span>Timeline</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`h-10 px-3 rounded-md text-[13px] font-semibold flex items-center gap-1.5 ${
                viewMode === 'list'
                  ? 'bg-[#2B1B12] text-white'
                  : 'text-[#2B1B12] hover:bg-[#FAF6EE]'
              }`}
            >
              <List className="w-4 h-4" />
              <span>List</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => openNewDialog()}
            className="h-11 px-4 rounded-lg bg-[#6E1414] text-white text-[14px] font-semibold hover:bg-[#550E0E] flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] focus-visible:ring-offset-2"
          >
            <Plus className="w-4 h-4" />
            <span>New reservation</span>
          </button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-[#FFFFFF] border border-[#E3D5BE] rounded-[10px] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B584C]">
            Booked
          </div>
          <div className="mt-1 font-sans font-bold text-[18px] text-[#2B1B12] tabular-nums">
            {summary.bookedParties} parties · {summary.bookedCovers} covers
          </div>
        </div>
        <div className="bg-[#FFFFFF] border border-[#E3D5BE] rounded-[10px] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B584C]">
            Arrived
          </div>
          <div className="mt-1 font-sans font-bold text-[22px] text-[#825400] tabular-nums">
            {summary.arrived}
          </div>
        </div>
        <div className="bg-[#FFFFFF] border border-[#E3D5BE] rounded-[10px] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B584C]">
            Seated
          </div>
          <div className="mt-1 font-sans font-bold text-[22px] text-[#6E1414] tabular-nums">
            {summary.seated}
          </div>
        </div>
        <div className="bg-[#FFFFFF] border border-[#E3D5BE] rounded-[10px] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B584C]">
            No-shows
          </div>
          <div className="mt-1 font-sans font-bold text-[22px] text-[#AD3030] tabular-nums">
            {summary.noShows}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-[#FFFFFF] border border-[#E3D5BE] rounded-[10px] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B584C]">
            Waitlist
          </div>
          <div className="mt-1 font-sans font-bold text-[18px] text-[#2B1B12] tabular-nums">
            {summary.waitCount} waiting · avg {summary.avgQuote}m
          </div>
        </div>
      </div>

      {/* Tabs < 1280 */}
      <div role="tablist" className="xl:hidden mt-4 flex items-center gap-2 border-b border-[#E3D5BE]">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'bookings'}
          onClick={() => setMobileTab('bookings')}
          className={`h-11 px-4 text-[14px] font-semibold border-b-2 -mb-px ${
            mobileTab === 'bookings'
              ? 'border-[#6E1414] text-[#6E1414]'
              : 'border-transparent text-[#6B584C]'
          }`}
        >
          Bookings ({dayReservations.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'waitlist'}
          onClick={() => setMobileTab('waitlist')}
          className={`h-11 px-4 text-[14px] font-semibold border-b-2 -mb-px ${
            mobileTab === 'waitlist'
              ? 'border-[#6E1414] text-[#6E1414]'
              : 'border-transparent text-[#6B584C]'
          }`}
        >
          Waitlist ({activeWaitlist.length})
        </button>
      </div>

      {/* Main layout */}
      <div className="mt-4 flex flex-col xl:flex-row items-stretch gap-5 flex-1 min-h-0">
        {/* Left: Bookings (Timeline or List) */}
        <div
          className={`flex-1 min-w-0 flex flex-col ${
            mobileTab === 'waitlist' ? 'hidden xl:flex' : 'flex'
          }`}
        >
          {/* Timeline (only >= 768 and viewMode === 'timeline') */}
          <div className={viewMode === 'timeline' ? 'hidden md:block' : 'hidden'}>
            <div
              ref={timelineScrollRef}
              className="bg-[#FFFFFF] border border-[#E3D5BE] rounded-[10px] overflow-x-auto relative"
            >
              <div style={{ width: `${132 + TOTAL_SLOTS * SLOT_WIDTH}px` }}>
                {/* Header row */}
                <div className="sticky top-0 z-20 flex h-9 bg-[#FAF6EE] border-b border-[#E3D5BE]">
                  <div className="sticky left-0 z-30 w-[132px] shrink-0 bg-[#FAF6EE] border-r border-[#E3D5BE] px-3 flex items-center text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6B584C]">
                    Table
                  </div>
                  <div className="relative flex-1 flex">
                    {Array.from({ length: TOTAL_SLOTS }).map((_, i) => {
                      const isHour = i % 2 === 0;
                      const hour = 11 + Math.floor(i / 2);
                      const label =
                        hour === 12 ? '12 PM' : hour > 12 ? `${hour - 12} PM` : `${hour} AM`;
                      return (
                        <div
                          key={i}
                          style={{ width: `${SLOT_WIDTH}px` }}
                          className={`shrink-0 h-full px-1.5 flex items-center text-[11px] font-semibold text-[#6B584C] border-l ${
                            isHour ? 'border-[#E3D5BE]' : 'border-dashed border-[#E3D5BE]'
                          }`}
                        >
                          {isHour ? label : ''}
                        </div>
                      );
                    })}

                    {/* Now pill in header */}
                    {showNowLine && (
                      <div
                        style={{ left: `${nowLeftPx}px` }}
                        className="absolute top-1 -translate-x-1/2 z-30 px-2 py-0.5 rounded-full bg-[#6E1414] text-white text-[11px] font-semibold whitespace-nowrap tabular-nums"
                      >
                        Now {formatClock(now)}
                      </div>
                    )}
                  </div>
                </div>

                {/* Rows */}
                <div className="relative divide-y divide-[#E3D5BE]">
                  {timelineRows.map((row) => {
                    const rowBlocks = dayReservations.filter(
                      (r) => r.status !== 'cancelled' && (r.tableId || null) === row.id
                    );
                    return (
                      <div key={row.id || 'unassigned'} className="flex h-[56px]">
                        <div className="sticky left-0 z-10 w-[132px] shrink-0 bg-[#FFFFFF] border-r border-[#E3D5BE] px-3 flex flex-col justify-center">
                          <span className="font-sans font-bold text-[14px] text-[#2B1B12] leading-tight">
                            {row.title}
                          </span>
                          <span className="text-[11px] text-[#6B584C] truncate">
                            {row.subtitle}
                          </span>
                        </div>

                        <div className="relative flex-1 flex">
                          {/* Empty clickable half-hour cells */}
                          {Array.from({ length: TOTAL_SLOTS }).map((_, idx) => {
                            const slotMin = TIMELINE_START_MIN + idx * 30;
                            const hh = String(Math.floor(slotMin / 60)).padStart(2, '0');
                            const mm = String(slotMin % 60).padStart(2, '0');
                            const slotTime = `${hh}:${mm}`;
                            return (
                              <button
                                key={idx}
                                type="button"
                                aria-label={`New reservation at ${formatHHMM(slotTime)} on table ${row.title}`}
                                onClick={() => openNewDialog(slotTime, row.id)}
                                style={{ width: `${SLOT_WIDTH}px` }}
                                className={`shrink-0 h-full hover:bg-[#FDF4E7]/40 border-l focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#6E1414] ${
                                  idx % 2 === 0
                                    ? 'border-[#E3D5BE]'
                                    : 'border-dashed border-[#E3D5BE]'
                                }`}
                              />
                            );
                          })}

                          {/* Now line */}
                          {showNowLine && (
                            <div
                              style={{ left: `${nowLeftPx}px` }}
                              className="absolute top-0 bottom-0 w-0.5 bg-[#6E1414] pointer-events-none z-10"
                            />
                          )}

                          {/* Reservation blocks */}
                          {rowBlocks.map((r) => {
                            const startMin = parseHHMM(r.time);
                            const left = ((startMin - TIMELINE_START_MIN) / 30) * SLOT_WIDTH;
                            const width = Math.max(
                              64,
                              (r.durationMin / 30) * SLOT_WIDTH - 4
                            );
                            const lateMin = isToday ? nowMin - startMin : 0;
                            const isLate = r.status === 'booked' && lateMin >= 15;
                            const pill = statusPill(r.status);

                            return (
                              <button
                                key={r.id}
                                type="button"
                                aria-label={`${r.guestName}, party of ${r.partySize}, ${formatHHMM(r.time)}, table ${row.title}, ${pill.label}`}
                                onClick={() => {
                                  setConfirmAction(null);
                                  setDrawerResId(r.id);
                                }}
                                style={{ left: `${left}px`, width: `${width}px` }}
                                className={`absolute top-[6px] h-[44px] rounded-lg px-2.5 py-1 text-left flex flex-col justify-center overflow-hidden z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] ${pill.cls}`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span
                                    className={`font-semibold text-[13px] truncate ${
                                      r.status === 'no_show' ? 'line-through' : ''
                                    }`}
                                  >
                                    {r.guestName}
                                  </span>
                                  {r.status === 'arrived' && (
                                    <BellRing className="w-3 h-3 shrink-0" />
                                  )}
                                  {r.status === 'seated' && (
                                    <Check className="w-3 h-3 shrink-0" />
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 text-[11px] opacity-85 truncate tabular-nums">
                                  <Users className="w-3 h-3 shrink-0" />
                                  <span>{r.partySize}</span>
                                  <span>·</span>
                                  <span>{formatHHMM(r.time)}</span>
                                  {isLate && (
                                    <span className="ml-1 px-1 rounded bg-[#FDECEC] text-[#AD3030] font-semibold">
                                      Late {lateMin}m
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* List view (always < 768, or when viewMode === 'list') */}
          <div className={viewMode === 'list' ? 'block' : 'block md:hidden'}>
            <div className="flex items-center gap-2 overflow-x-auto pb-3">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'upcoming', label: 'Upcoming' },
                  { id: 'seated', label: 'Seated' },
                  { id: 'inactive', label: 'No-shows & cancelled' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={listFilter === chip.id}
                  onClick={() => setListFilter(chip.id)}
                  className={`h-11 px-3.5 rounded-lg border text-[13px] font-semibold shrink-0 ${
                    listFilter === chip.id
                      ? 'bg-[#2B1B12] border-[#2B1B12] text-white'
                      : 'bg-white border-[#E3D5BE] text-[#2B1B12] hover:bg-[#FAF6EE]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="bg-[#FFFFFF] border border-[#E3D5BE] rounded-[10px] overflow-hidden">
              {filteredList.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-[14px] text-[#6B584C]">
                    No reservations for {dateLabel}.
                  </p>
                  <button
                    type="button"
                    onClick={() => openNewDialog()}
                    className="h-11 px-4 rounded-lg bg-[#6E1414] text-white text-[13px] font-semibold hover:bg-[#550E0E]"
                  >
                    New reservation
                  </button>
                </div>
              ) : (
                <>
                  {renderListGroup('Lunch', lunchList)}
                  {renderListGroup('Dinner', dinnerList)}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right: WaitlistPanel */}
        <div
          className={`xl:w-[360px] shrink-0 self-stretch ${
            mobileTab === 'bookings' ? 'hidden xl:flex xl:flex-col' : 'flex flex-col'
          }`}
        >
          <WaitlistPanel
            isToday={isToday}
            waitlist={waitlist}
            tables={tables}
            now={now}
            onGoToToday={() => setSelectedDate(todayKey)}
            onAdd={(entry) => {
              onSaveWaitlistEntry(entry);
              onShowToast(`Added ${entry.guestName} to waitlist.`, 'success');
            }}
            onNotify={(entry) => {
              onSaveWaitlistEntry({
                ...entry,
                status: 'notified',
                notifiedAt: new Date().toISOString(),
              });
              onShowToast(`Text sent to ${entry.guestName} (simulated).`, 'info');
            }}
            onSeat={(entry) => setSeatTarget({ kind: 'waitlist', entry })}
            onRemove={(entry) => {
              onSaveWaitlistEntry({ ...entry, status: 'left' });
              onShowToast(`Removed ${entry.guestName} from waitlist.`, 'info');
            }}
          />
        </div>
      </div>

      {/* Reservation Drawer */}
      <Modal
        open={Boolean(drawerRes)}
        onClose={() => setDrawerResId(null)}
        titleId="res-drawer-title"
        variant="sheet"
      >
        {drawerRes && (
          <>
            <div className="p-4 border-b border-[#E3D5BE] flex items-start justify-between gap-3">
              <div>
                <h2 id="res-drawer-title" className="font-serif font-semibold text-[24px] text-[#2B1B12]">
                  {drawerRes.guestName}
                </h2>
                <span className={`mt-1.5 inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${statusPill(drawerRes.status).cls}`}>
                  {statusPill(drawerRes.status).label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerResId(null)}
                aria-label="Close reservation details"
                className="w-11 h-11 -mr-2 rounded-lg flex items-center justify-center text-[#6B584C] hover:bg-[#FAF6EE]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 p-5 overflow-y-auto space-y-5">
              <dl className="space-y-3 text-[14px]">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#6B584C]">Party</dt>
                  <dd className="font-semibold text-[#2B1B12]">{drawerRes.partySize} guests</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#6B584C]">Date</dt>
                  <dd className="font-semibold text-[#2B1B12]">{formatDateShort(drawerRes.date)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#6B584C]">Time</dt>
                  <dd className="font-semibold text-[#2B1B12]">
                    {formatHHMM(drawerRes.time)} ({drawerRes.durationMin}m)
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-[#6B584C] shrink-0">Table</dt>
                  <dd className="flex-1 max-w-[210px]">
                    <select
                      aria-label="Assign table"
                      value={drawerRes.tableId || ''}
                      onChange={(e) => {
                        const nextId = e.target.value || null;
                        const tbl = nextId ? tables.find((t) => t.id === nextId) : null;
                        const label = tbl ? `T${tbl.number} (${tbl.area})` : '';
                        onSaveReservation({
                          ...drawerRes,
                          tableId: nextId,
                          ...(label ? { tableLabel: label } : {}),
                        } as Reservation);
                        if (tbl) {
                          onShowToast(
                            drawerRes.phone
                              ? `Assigned T${tbl.number} — WhatsApp sent to ${drawerRes.guestName}`
                              : `Assigned T${tbl.number} to ${drawerRes.guestName}`,
                            'success'
                          );
                        }
                      }}
                      className="w-full h-9 px-2.5 rounded-lg border border-[#E3D5BE] bg-[#FAF6EC] text-[13px] font-semibold text-[#2B1B12] cursor-pointer focus:outline-none focus:border-[#6E1414]"
                    >
                      <option value="">Unassigned (Select table)</option>
                      {tables.map((t) => (
                        <option key={t.id} value={t.id}>
                          T{t.number} · {t.seats}-top · {t.area}
                        </option>
                      ))}
                    </select>
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#6B584C]">Phone</dt>
                  <dd>
                    {drawerRes.phone ? (
                      <a href={`tel:${drawerRes.phone}`} className="font-semibold text-[#6E1414] hover:underline">
                        {drawerRes.phone}
                      </a>
                    ) : (
                      <span className="text-[#6B584C]">—</span>
                    )}
                  </dd>
                </div>
                {drawerRes.customerId && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6B584C]">Customer</dt>
                    <dd>
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerResId(null);
                          onOpenCustomer(drawerRes.customerId!);
                        }}
                        className="font-semibold text-[#6E1414] hover:underline"
                      >
                        View profile
                      </button>
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-[#6B584C]">Notes</dt>
                  <dd className="text-right text-[#2B1B12]">{drawerRes.notes || '—'}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[#6B584C]">Created</dt>
                  <dd className="text-[#6B584C]">{formatClock(drawerRes.createdAt)}</dd>
                </div>
                {drawerRes.arrivedAt && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6B584C]">Arrived</dt>
                    <dd className="text-[#2B1B12]">{formatClock(drawerRes.arrivedAt)}</dd>
                  </div>
                )}
                {drawerRes.seatedAt && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-[#6B584C]">Seated</dt>
                    <dd className="text-[#2B1B12]">{formatClock(drawerRes.seatedAt)}</dd>
                  </div>
                )}
              </dl>

              {confirmAction && (
                <div className="p-3.5 rounded-lg border border-[#AD3030]/40 bg-[#FDECEC] space-y-2.5">
                  <p className="text-[13px] font-semibold text-[#AD3030]">
                    {confirmAction === 'no_show'
                      ? `Mark ${drawerRes.guestName} as a no-show?`
                      : `Cancel reservation for ${drawerRes.guestName}?`}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleConfirmStatus(drawerRes, confirmAction)}
                      className="h-11 px-3.5 rounded-lg bg-[#AD3030] text-white text-[13px] font-semibold"
                    >
                      {confirmAction === 'no_show' ? 'Mark no-show' : 'Cancel booking'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="h-11 px-3.5 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-semibold text-[#2B1B12]"
                    >
                      Keep booking
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-[#E3D5BE] space-y-2">
              {(drawerRes.status === 'booked' || drawerRes.status === 'arrived') && (
                <button
                  type="button"
                  disabled={!isToday}
                  title={!isToday ? 'Available on the day' : undefined}
                  onClick={() => {
                    setDrawerResId(null);
                    setSeatTarget({ kind: 'reservation', res: drawerRes });
                  }}
                  className="w-full h-12 rounded-lg bg-[#6E1414] text-white text-[14px] font-semibold hover:bg-[#550E0E] disabled:opacity-45"
                >
                  {drawerRes.status === 'arrived' ? 'Seat at table' : 'Seat now'}
                </button>
              )}

              <div className="flex flex-wrap gap-2">
                {drawerRes.status === 'booked' && (
                  <button
                    type="button"
                    disabled={!isToday}
                    title={!isToday ? 'Available on the day' : undefined}
                    onClick={() => handleMarkArrived(drawerRes)}
                    className="flex-1 h-11 px-3 rounded-lg border border-[#825400] bg-[#FFF2D1] text-[13px] font-semibold text-[#825400] disabled:opacity-45"
                  >
                    Mark arrived
                  </button>
                )}

                {(drawerRes.status === 'booked' || drawerRes.status === 'arrived') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRes(drawerRes);
                        setDialogOpen(true);
                      }}
                      className="h-11 px-3.5 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-semibold text-[#2B1B12] hover:bg-[#FAF6EE]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={!isToday}
                      title={!isToday ? 'Available on the day' : undefined}
                      onClick={() => setConfirmAction('no_show')}
                      className="h-11 px-3.5 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-semibold text-[#AD3030] hover:bg-[#FDECEC] disabled:opacity-45"
                    >
                      No-show
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction('cancelled')}
                      className="h-11 px-3.5 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-semibold text-[#6B584C] hover:bg-[#FAF6EE]"
                    >
                      Cancel
                    </button>
                  </>
                )}

                {(drawerRes.status === 'no_show' || drawerRes.status === 'cancelled') && (
                  <button
                    type="button"
                    onClick={() => handleRestoreBooked(drawerRes)}
                    className="w-full h-11 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-semibold text-[#2B1B12] hover:bg-[#FAF6EE]"
                  >
                    Restore to booked
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </Modal>

      <ReservationDialog
        open={dialogOpen}
        initialDate={selectedDate}
        initialTime={prefillTime}
        initialTableId={prefillTableId}
        editing={editingRes}
        tables={tables}
        customers={customers}
        reservations={reservations}
        onSave={(r) => {
          onSaveReservation(r);
          setDialogOpen(false);
          onShowToast(
            `Booked ${r.guestName}, party of ${r.partySize}, ${formatDateShort(r.date)} at ${formatHHMM(r.time)}.`,
            'success'
          );
        }}
        onClose={() => setDialogOpen(false)}
      />

      {seatTarget && (
        <SeatPartyDialog
          open={Boolean(seatTarget)}
          guestName={
            seatTarget.kind === 'reservation'
              ? seatTarget.res.guestName
              : seatTarget.entry.guestName
          }
          initialPartySize={
            seatTarget.kind === 'reservation'
              ? seatTarget.res.partySize
              : seatTarget.entry.partySize
          }
          preferredTableId={
            seatTarget.kind === 'reservation' ? seatTarget.res.tableId : null
          }
          tables={tables}
          onConfirm={(tableNumber, partySize) => {
            if (seatTarget.kind === 'reservation') {
              onSeatParty({
                tableNumber,
                guestCount: partySize,
                customerId: seatTarget.res.customerId,
                customerName: seatTarget.res.guestName,
                reservationId: seatTarget.res.id,
              });
            } else {
              onSeatParty({
                tableNumber,
                guestCount: partySize,
                customerId: null,
                customerName: seatTarget.entry.guestName,
                waitlistId: seatTarget.entry.id,
              });
            }
            setSeatTarget(null);
          }}
          onClose={() => setSeatTarget(null)}
        />
      )}
    </div>
  );
}
