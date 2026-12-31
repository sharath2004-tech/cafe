import { useState, useMemo, useEffect } from 'react';
import QRCode from 'qrcode';
import { RestaurantTable, Reservation, Order, Operator, RestaurantSettings } from '../types';
import { getSession } from '../lib/backend';
import {
  Users,
  Sparkles,
  ArrowRightLeft,
  ExternalLink,
  LayoutGrid,
  List,
  PlusCircle,
  Clock,
  CheckCircle,
  AlertCircle,
  CalendarClock,
  Download,
  Printer,
  QrCode,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { formatCents, formatTime } from '../storage';
import { dateKey, formatHHMM, parseHHMM } from '../lib/time';
import { SeatPartyDialog } from './reservations/SeatPartyDialog';

interface TablesViewProps {
  tables: RestaurantTable[];
  orders: Order[];
  reservations: Reservation[];
  activeOperator: Operator;
  settings: RestaurantSettings;
  onUpdateTable: (table: RestaurantTable) => void;
  onUpdateTablesBatch: (tables: RestaurantTable[]) => void;
  onUpdateOrder: (order: Order) => void;
  onSeatParty: (params: {
    tableNumber: number;
    guestCount: number;
    customerId: string | null;
    customerName: string | null;
  }) => void;
  onOpenOrderInRegister: (order: Order) => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error') => void;
}

export function TablesView({
  tables,
  orders,
  reservations,
  activeOperator,
  settings,
  onUpdateTable,
  onUpdateTablesBatch,
  onUpdateOrder,
  onSeatParty,
  onOpenOrderInRegister,
  onShowToast,
}: TablesViewProps) {
  const [viewMode, setViewMode] = useState<'plan' | 'list'>('plan');
  const [areaFilter, setAreaFilter] = useState<'all' | 'Dining room' | 'Patio'>('all');

  // Modals state
  const [seatingTable, setSeatingTable] = useState<RestaurantTable | null>(null);

  const [transferringTable, setTransferringTable] = useState<RestaurantTable | null>(null);
  const [targetTableNumber, setTargetTableNumber] = useState<number | null>(null);

  // Add Table modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newTableNumber, setNewTableNumber] = useState(1);
  const [newTableCapacity, setNewTableCapacity] = useState(4);
  const [newTableArea, setNewTableArea] = useState<'Dining room' | 'Patio'>('Dining room');
  const [newTableShape, setNewTableShape] = useState<'square' | 'round' | 'booth'>('square');
  const [addTableError, setAddTableError] = useState('');

  // Table QR Code modal state
  const [qrTable, setQrTable] = useState<RestaurantTable | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const cafeSlug = getSession()?.outlet?.slug || 'urban-crave';
  const publicOrigin =
    typeof window !== 'undefined' &&
    window.location.origin &&
    !window.location.origin.includes('localhost')
      ? window.location.origin
      : 'https://www.theurbancrave.in';

  const getTableQrUrl = (tableNum: number) =>
    `${publicOrigin}/#/c/${encodeURIComponent(cafeSlug)}?table=T${tableNum}`;

  useEffect(() => {
    if (!qrTable) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(getTableQrUrl(qrTable.number), {
      width: 320,
      margin: 2,
      color: { dark: '#2B1B12', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [qrTable, cafeSlug]);

  // Match each table with its active order if seated
  const tableOrderMap = useMemo(() => {
    const map = new Map<number, Order>();
    for (const ord of orders) {
      if (
        ord.type === 'dine_in' &&
        ord.tableNumber !== null &&
        ord.serviceStatus !== 'closed' &&
        ord.serviceStatus !== 'canceled'
      ) {
        map.set(ord.tableNumber, ord);
      }
    }
    return map;
  }, [orders]);

  // Summary Metrics
  const summary = useMemo(() => {
    let availableCount = 0;
    let seatedCount = 0;
    let cleaningCount = 0;
    let totalSeatedGuests = 0;

    for (const t of tables) {
      if (t.status === 'available') availableCount++;
      else if (t.status === 'seated') {
        seatedCount++;
        totalSeatedGuests += t.currentGuestCount || t.capacity;
      } else if (t.status === 'needs_cleaning') cleaningCount++;
    }

    return {
      total: tables.length,
      available: availableCount,
      seated: seatedCount,
      needsCleaning: cleaningCount,
      seatedGuests: totalSeatedGuests,
    };
  }, [tables]);

  // Filtered Tables
  const filteredTables = useMemo(() => {
    if (areaFilter === 'all') return tables;
    return tables.filter((t) => t.area === areaFilter);
  }, [tables, areaFilter]);

  // Action: Mark Clean
  const handleMarkClean = (table: RestaurantTable) => {
    const updated: RestaurantTable = {
      ...table,
      status: 'available',
      currentOrderId: null,
      currentGuestCount: null,
      seatedAt: null,
    };
    onUpdateTable(updated);
    onShowToast(`Table ${table.number} marked clean & available`, 'success');
  };

  // Action: Release / Reset Seated Table (e.g. guests changed mind or wrong table seated)
  const handleReleaseTable = (table: RestaurantTable) => {
    const activeOrder = tableOrderMap.get(table.number);
    const hasSentItems = Boolean(activeOrder?.lines.some((l) => l.sent && !l.voided));
    if (
      hasSentItems &&
      !confirm(
        `Table T${table.number} already has items sent to the kitchen. Release this table and cancel the order?`
      )
    ) {
      return;
    }
    if (activeOrder) {
      onUpdateOrder({
        ...activeOrder,
        serviceStatus: 'canceled',
        tableNumber: null,
        timeline: [
          ...activeOrder.timeline,
          {
            timestamp: new Date().toISOString(),
            operatorName: activeOperator.name,
            description: `Table T${table.number} released and order canceled`,
          },
        ],
      });
    }
    onUpdateTable({
      ...table,
      status: 'available',
      currentOrderId: null,
      currentGuestCount: null,
      seatedAt: null,
    });
    onShowToast(`Table T${table.number} reset and available`, 'success');
  };

  // Action: Open Add Table Modal
  const handleOpenAddModal = () => {
    const maxNum = tables.reduce((m, t) => Math.max(m, Number(t.number) || 0), 0);
    setNewTableNumber(maxNum + 1);
    setNewTableCapacity(4);
    setNewTableArea(areaFilter === 'Patio' ? 'Patio' : 'Dining room');
    setNewTableShape('square');
    setAddTableError('');
    setAddModalOpen(true);
  };

  const handleConfirmAddTable = () => {
    const num = Math.round(Number(newTableNumber));
    const cap = Math.round(Number(newTableCapacity));
    if (!Number.isFinite(num) || num < 1 || num > 999) {
      setAddTableError('Enter a valid table number between 1 and 999.');
      return;
    }
    if (tables.some((t) => t.number === num)) {
      setAddTableError(`Table T${num} already exists. Please choose another number.`);
      return;
    }
    if (!Number.isFinite(cap) || cap < 1 || cap > 20) {
      setAddTableError('Seat capacity must be between 1 and 20.');
      return;
    }
    const created: RestaurantTable = {
      id: `tbl-${Date.now()}-${num}`,
      number: num,
      capacity: cap,
      area: newTableArea,
      shape: newTableShape,
      status: 'available',
      currentOrderId: null,
      currentGuestCount: null,
      seatedAt: null,
    };
    const next = [...tables, created].sort((a, b) => a.number - b.number);
    onUpdateTablesBatch(next);
    setAddModalOpen(false);
    onShowToast(`Table T${num} (${cap}-top) added to ${newTableArea}`, 'success');
  };

  // Action: Remove Table (only available tables)
  const handleRemoveTable = (table: RestaurantTable) => {
    if (table.status !== 'available') {
      onShowToast(`Release Table T${table.number} before removing it.`, 'warning');
      return;
    }
    if (!confirm(`Remove Table T${table.number} (${table.capacity}-top · ${table.area})?`)) {
      return;
    }
    onUpdateTablesBatch(tables.filter((t) => t.id !== table.id));
    onShowToast(`Table T${table.number} removed`, 'success');
  };

  // Action: Transfer Table
  const handleOpenTransferModal = (table: RestaurantTable) => {
    setTransferringTable(table);
    // Find first available table
    const firstAvail = tables.find(
      (t) => t.status === 'available' && t.number !== table.number
    );
    setTargetTableNumber(firstAvail ? firstAvail.number : null);
  };

  const handleConfirmTransfer = () => {
    if (!transferringTable || targetTableNumber === null) return;
    const target = tables.find((t) => t.number === targetTableNumber);
    if (!target) return;

    const sourceOrder = tableOrderMap.get(transferringTable.number);
    const now = new Date().toISOString();

    // 1. Update source table to available (or needs cleaning)
    const updatedSource: RestaurantTable = {
      ...transferringTable,
      status: 'available',
      currentOrderId: null,
      currentGuestCount: null,
      seatedAt: null,
    };

    // 2. Update target table to seated
    const updatedTarget: RestaurantTable = {
      ...target,
      status: 'seated',
      currentOrderId: sourceOrder?.id || null,
      currentGuestCount: transferringTable.currentGuestCount,
      seatedAt: transferringTable.seatedAt || now,
    };

    onUpdateTablesBatch(
      tables.map((t) =>
        t.id === updatedSource.id ? updatedSource : t.id === updatedTarget.id ? updatedTarget : t
      )
    );

    // 3. Update order record with new table number and audit log entry
    if (sourceOrder) {
      const updatedOrder: Order = {
        ...sourceOrder,
        tableNumber: target.number,
        timeline: [
          ...sourceOrder.timeline,
          {
            timestamp: now,
            description: `Transferred from Table ${transferringTable.number} to Table ${target.number}`,
            operatorName: activeOperator.name,
          },
        ],
      };
      onUpdateOrder(updatedOrder);
    }

    setTransferringTable(null);
    onShowToast(
      `Order transferred from Table ${transferringTable.number} to Table ${target.number}`,
      'success'
    );
  };

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-[#E3D5BE]">
        <div>
          <h1 className="text-[24px] font-semibold text-[#2B1B12] leading-tight">
            Tables & Floor Plan
          </h1>
          <p className="text-[13px] text-[#6B584C] mt-0.5">
            Real-time table occupancy, seating, and turn-over state
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Area Filter */}
          <div className="inline-flex rounded-md border border-[#E3D5BE] bg-white p-0.5">
            <button
              onClick={() => setAreaFilter('all')}
              className={`px-3 py-1 text-[12px] font-semibold rounded ${
                areaFilter === 'all'
                  ? 'bg-[#2B1B12] text-white'
                  : 'text-[#6B584C] hover:text-[#2B1B12]'
              }`}
            >
              All areas
            </button>
            <button
              onClick={() => setAreaFilter('Dining room')}
              className={`px-3 py-1 text-[12px] font-semibold rounded ${
                areaFilter === 'Dining room'
                  ? 'bg-[#2B1B12] text-white'
                  : 'text-[#6B584C] hover:text-[#2B1B12]'
              }`}
            >
              Dining room
            </button>
            <button
              onClick={() => setAreaFilter('Patio')}
              className={`px-3 py-1 text-[12px] font-semibold rounded ${
                areaFilter === 'Patio'
                  ? 'bg-[#2B1B12] text-white'
                  : 'text-[#6B584C] hover:text-[#2B1B12]'
              }`}
            >
              Patio
            </button>
          </div>

          {/* View mode toggle */}
          <div className="inline-flex rounded-md border border-[#E3D5BE] bg-white p-0.5">
            <button
              onClick={() => setViewMode('plan')}
              className={`p-1.5 rounded ${
                viewMode === 'plan' ? 'bg-[#FAF6EE] text-[#6E1414]' : 'text-[#6B584C]'
              }`}
              title="Floor Plan View"
              aria-label="Floor plan view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded ${
                viewMode === 'list' ? 'bg-[#FAF6EE] text-[#6E1414]' : 'text-[#6B584C]'
              }`}
              title="List View"
              aria-label="List view"
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          {/* Add Table button */}
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="h-[36px] px-3.5 rounded-md bg-[#6E1414] hover:bg-[#550E0E] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Add Table</span>
          </button>
        </div>
      </div>

      {/* Active Summary Strip Across the Top */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 my-4">
        <div className="p-3 rounded-lg border border-[#E3D5BE] bg-white flex flex-col">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B584C]">
            Total Tables
          </span>
          <span className="text-[20px] font-bold tabular-nums text-[#2B1B12]">
            {summary.total}
          </span>
        </div>

        <div className="p-3 rounded-lg border border-[#E3D5BE] bg-white flex flex-col">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#256044]">
            Available
          </span>
          <span className="text-[20px] font-bold tabular-nums text-[#256044]">
            {summary.available}
          </span>
        </div>

        <div className="p-3 rounded-lg border border-[#E3D5BE] bg-white flex flex-col">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#6E1414]">
            Seated
          </span>
          <span className="text-[20px] font-bold tabular-nums text-[#6E1414]">
            {summary.seated}
          </span>
        </div>

        <div className="p-3 rounded-lg border border-[#E3D5BE] bg-white flex flex-col">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#825400]">
            Needs Cleaning
          </span>
          <span className="text-[20px] font-bold tabular-nums text-[#825400]">
            {summary.needsCleaning}
          </span>
        </div>

        <div className="p-3 rounded-lg border border-[#E3D5BE] bg-white flex flex-col col-span-2 sm:col-span-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B584C]">
            Seated Guests
          </span>
          <span className="text-[20px] font-bold tabular-nums text-[#2B1B12]">
            {summary.seatedGuests}
          </span>
        </div>
      </div>

      {/* Table Cards Layout */}
      {viewMode === 'plan' ? (
        <div className="flex flex-col gap-6">
          {/* Areas Separation */}
          {(['Dining room', 'Patio'] as const)
            .filter((area) => areaFilter === 'all' || areaFilter === area)
            .map((areaName) => {
              const areaTables = filteredTables.filter((t) => t.area === areaName);
              if (areaTables.length === 0) return null;

              return (
                <div key={areaName} className="flex flex-col gap-3">
                  <div className="flex items-center gap-2 pb-1 border-b border-[#E3D5BE]">
                    <h2 className="text-[16px] font-bold text-[#2B1B12]">
                      {areaName} ({areaTables.length} tables)
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {areaTables.map((table) => {
                      const activeOrder = tableOrderMap.get(table.number);
                      const isAvailable = table.status === 'available';
                      const isSeated = table.status === 'seated';
                      const isCleaning = table.status === 'needs_cleaning';

                      return (
                        <div
                          key={table.id}
                          className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${
                            isSeated
                              ? 'bg-[#FFFFFF] border-[#6E1414] shadow-sm'
                              : isCleaning
                              ? 'bg-[#FFF2D1]/40 border-[#825400]/40'
                              : 'bg-[#FFFFFF] border-[#E3D5BE] hover:border-[#6B584C]'
                          }`}
                        >
                          <div>
                            {/* Card Top: Number, shape/cap badge, Status */}
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="text-[20px] font-bold text-[#2B1B12]">
                                  Table {table.number}
                                </span>
                                <div className="flex items-center gap-1.5 text-[12px] text-[#6B584C] mt-0.5">
                                  <Users className="w-3.5 h-3.5" />
                                  <span>
                                    {table.capacity}-top ({table.shape})
                                  </span>
                                </div>
                              </div>

                              {/* Status Badge */}
                              <div>
                                {isAvailable && (
                                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EAF5EE] text-[#256044] border border-[#256044]/20">
                                    Available
                                  </span>
                                )}
                                {isSeated && (
                                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FDF4E7] text-[#6E1414] border border-[#6E1414]/30">
                                    Seated
                                  </span>
                                )}
                                {isCleaning && (
                                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FFF2D1] text-[#825400] border border-[#825400]/40">
                                    Needs clean
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Active Order Summary (if seated) */}
                            {isSeated && activeOrder && (
                              <div className="mt-3 p-2.5 rounded-lg bg-[#FAF6EE] border border-[#E3D5BE] text-[12px] flex flex-col gap-1">
                                <div className="flex justify-between items-center">
                                  <span className="font-bold text-[#2B1B12]">
                                    {activeOrder.orderNumber}
                                  </span>
                                  <span className="font-semibold text-[#6E1414] tabular-nums">
                                    {formatCents(activeOrder.totalDueCents)}
                                  </span>
                                </div>
                                <div className="flex justify-between text-[#6B584C]">
                                  <span>
                                    {table.currentGuestCount || activeOrder.guestCount} guests
                                  </span>
                                  <span>{activeOrder.serviceStatus}</span>
                                </div>
                                {table.seatedAt && (
                                  <div className="text-[11px] text-[#6B584C] flex items-center gap-1 pt-0.5">
                                    <Clock className="w-3 h-3" />
                                    <span>Seated at {formatTime(table.seatedAt)}</span>
                                  </div>
                                )}
                              </div>
                            )}

                            {isAvailable && (() => {
                              const now = new Date();
                              const todayStr = dateKey(now);
                              const nowM = now.getHours() * 60 + now.getMinutes();
                              const nextRes = reservations
                                .filter((r) => {
                                  if (r.date !== todayStr || r.tableId !== table.id) return false;
                                  if (r.status !== 'booked' && r.status !== 'arrived') return false;
                                  const rm = parseHHMM(r.time);
                                  return r.status === 'arrived' || (rm >= nowM - 15 && rm <= nowM + 180);
                                })
                                .sort((a, b) => a.time.localeCompare(b.time))[0];
                              if (!nextRes) return null;
                              const lastName = nextRes.guestName.trim().split(/\s+/).slice(-1)[0];
                              return (
                                <div
                                  className={`mt-2 flex items-center gap-1.5 text-[12px] font-medium ${
                                    nextRes.status === 'arrived' ? 'text-[#825400]' : 'text-[#6B584C]'
                                  }`}
                                >
                                  <CalendarClock className="w-3 h-3 shrink-0" />
                                  <span>
                                    {nextRes.status === 'arrived'
                                      ? `${lastName} has arrived`
                                      : `Next: ${lastName} · ${nextRes.partySize} · ${formatHHMM(nextRes.time)}`}
                                  </span>
                                </div>
                              );
                            })()}

                            {isCleaning && (
                              <div className="mt-3 p-2 rounded bg-[#FFF2D1] border border-[#825400]/20 text-[12px] text-[#825400]">
                                Table closed. Waiting to be bussed and sanitized.
                              </div>
                            )}
                          </div>

                          {/* Direct Actions on Card */}
                          <div className="pt-4 border-t border-[#E3D5BE] flex items-center gap-2 mt-4">
                            {isAvailable && (
                              <div className="flex items-center gap-1.5 w-full">
                                <button
                                  onClick={() => setSeatingTable(table)}
                                  className="h-[44px] flex-1 rounded-md bg-[#2B1B12] text-white text-[13px] font-semibold hover:bg-black transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <PlusCircle className="w-4 h-4" />
                                  Seat guests
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQrTable(table)}
                                  className="h-[44px] px-2.5 rounded-md border border-[#E3D5BE] bg-white text-[#6E1414] hover:bg-[#FDF4E7] transition-colors flex items-center justify-center cursor-pointer"
                                  title={`Table T${table.number} QR Code`}
                                  aria-label={`Table T${table.number} QR Code`}
                                >
                                  <QrCode className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveTable(table)}
                                  className="h-[44px] px-2.5 rounded-md border border-[#E3D5BE] bg-white text-[#AD3030] hover:bg-[#FDECEC] transition-colors flex items-center justify-center cursor-pointer"
                                  title={`Remove Table T${table.number}`}
                                  aria-label={`Remove Table T${table.number}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}

                            {isSeated && (
                              <div className="flex items-center gap-1.5 w-full">
                                {activeOrder ? (
                                  <button
                                    onClick={() => onOpenOrderInRegister(activeOrder)}
                                    className="h-[38px] flex-1 rounded-md bg-[#6E1414] text-white text-[13px] font-semibold hover:bg-[#550E0E] transition-colors flex items-center justify-center gap-1"
                                    title="Open active order directly in Register"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    View order
                                  </button>
                                ) : (
                                  <button
                                    onClick={() =>
                                      onSeatParty({
                                        tableNumber: table.number,
                                        guestCount: table.currentGuestCount || 2,
                                        customerId: null,
                                        customerName: null,
                                      })
                                    }
                                    className="h-[38px] flex-1 rounded-md bg-[#6E1414] text-white text-[13px] font-semibold hover:bg-[#550E0E]"
                                  >
                                    Start draft
                                  </button>
                                )}

                                <button
                                  onClick={() => handleOpenTransferModal(table)}
                                  className="h-[38px] px-2.5 rounded-md border border-[#E3D5BE] bg-white text-[12px] font-medium text-[#2B1B12] hover:bg-[#FAF6EE]"
                                  title="Transfer order to another table"
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQrTable(table)}
                                  className="h-[38px] px-2.5 rounded-md border border-[#E3D5BE] bg-white text-[12px] font-medium text-[#6E1414] hover:bg-[#FDF4E7]"
                                  title={`Table T${table.number} QR Code`}
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleReleaseTable(table)}
                                  className="h-[38px] px-2.5 rounded-md border border-[#E3D5BE] bg-white text-[12px] font-medium text-[#AD3030] hover:bg-[#FDECEC]"
                                  title="Release / reset table to available"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}

                            {isCleaning && (
                              <button
                                onClick={() => handleMarkClean(table)}
                                className="h-[38px] w-full rounded-md bg-[#256044] text-white text-[13px] font-semibold hover:bg-[#1f5039] transition-colors flex items-center justify-center gap-1.5"
                              >
                                <Sparkles className="w-4 h-4" />
                                Mark clean
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
        </div>
      ) : (
        /* List View */
        <div className="bg-white rounded-lg border border-[#E3D5BE] overflow-hidden">
          <table className="w-full text-left text-[14px] border-collapse">
            <thead>
              <tr className="border-b border-[#E3D5BE] bg-[#FAF6EE] text-[12px] font-semibold text-[#6B584C] uppercase tracking-wider">
                <th className="p-3.5">Table</th>
                <th className="p-3.5">Area</th>
                <th className="p-3.5">Capacity</th>
                <th className="p-3.5">Shape</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Current Guests</th>
                <th className="p-3.5">Linked Order</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3D5BE]">
              {filteredTables.map((table) => {
                const activeOrder = tableOrderMap.get(table.number);
                return (
                  <tr key={table.id} className="hover:bg-[#FAF6EE] h-[52px]">
                    <td className="p-3.5 font-bold text-[#2B1B12]">Table {table.number}</td>
                    <td className="p-3.5 text-[#6B584C]">{table.area}</td>
                    <td className="p-3.5 tabular-nums">{table.capacity} guests</td>
                    <td className="p-3.5 capitalize text-[#6B584C]">{table.shape}</td>
                    <td className="p-3.5">
                      {table.status === 'available' && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EAF5EE] text-[#256044]">
                          Available
                        </span>
                      )}
                      {table.status === 'seated' && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FDF4E7] text-[#6E1414]">
                          Seated
                        </span>
                      )}
                      {table.status === 'needs_cleaning' && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FFF2D1] text-[#825400]">
                          Needs clean
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 tabular-nums">
                      {table.status === 'seated' ? table.currentGuestCount || '-' : '-'}
                    </td>
                    <td className="p-3.5 font-semibold text-[#2B1B12]">
                      {activeOrder ? activeOrder.orderNumber : '-'}
                    </td>
                    <td className="p-3.5 text-right">
                      {table.status === 'available' && (
                        <button
                          onClick={() => setSeatingTable(table)}
                          className="h-[44px] px-3 rounded bg-[#2B1B12] text-white text-[12px] font-semibold hover:bg-black"
                        >
                          Seat guests
                        </button>
                      )}
                      {table.status === 'seated' && activeOrder && (
                        <button
                          onClick={() => onOpenOrderInRegister(activeOrder)}
                          className="h-[32px] px-3 rounded bg-[#6E1414] text-white text-[12px] font-semibold hover:bg-[#550E0E]"
                        >
                          View order
                        </button>
                      )}
                      {table.status === 'needs_cleaning' && (
                        <button
                          onClick={() => handleMarkClean(table)}
                          className="h-[32px] px-3 rounded bg-[#256044] text-white text-[12px] font-semibold hover:bg-[#1f5039]"
                        >
                          Mark clean
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Seat Guests Dialog */}
      <SeatPartyDialog
        open={Boolean(seatingTable)}
        guestName="Walk-in"
        initialPartySize={seatingTable ? Math.min(2, Number(seatingTable.capacity) || 4) : 2}
        allowPartyEdit
        preferredTableId={seatingTable?.id || null}
        tables={tables}
        onConfirm={(tableNumber, partySize) => {
          setSeatingTable(null);
          onSeatParty({
            tableNumber,
            guestCount: partySize,
            customerId: null,
            customerName: null,
          });
        }}
        onClose={() => setSeatingTable(null)}
      />

      {/* Transfer Table Modal */}
      {transferringTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div 
            className="bg-white rounded-lg border border-[#E3D5BE] w-full max-w-sm p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E3D5BE]">
              <h3 className="font-semibold text-[17px] text-[#2B1B12]">
                Transfer Table {transferringTable.number}
              </h3>
              <button
                onClick={() => setTransferringTable(null)}
                className="text-[#6B584C] hover:text-[#2B1B12]"
              >
                ✕
              </button>
            </div>

            <p className="text-[13px] text-[#6B584C]">
              Choose an available destination table to transfer the active ticket and guests.
            </p>

            <div className="flex flex-col gap-1.5">
              <label className="text-[13px] font-medium text-[#2B1B12]">
                Target Table:
              </label>
              <select
                value={targetTableNumber ?? ''}
                onChange={(e) => setTargetTableNumber(parseInt(e.target.value))}
                className="h-[44px] px-3 rounded border border-[#E3D5BE] text-[14px]"
              >
                {tables
                  .filter((t) => t.status === 'available' && t.number !== transferringTable.number)
                  .map((t) => (
                    <option key={t.id} value={t.number}>
                      Table {t.number} ({t.area}, cap {t.capacity})
                    </option>
                  ))}
              </select>
            </div>

            <div className="pt-3 border-t border-[#E3D5BE] flex justify-end gap-2">
              <button
                onClick={() => setTransferringTable(null)}
                className="h-[40px] px-4 rounded border border-[#E3D5BE] text-[14px]"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmTransfer}
                disabled={targetTableNumber === null}
                className="h-[40px] px-5 rounded bg-[#6E1414] disabled:opacity-50 text-white text-[14px] font-semibold hover:bg-[#550E0E]"
              >
                Confirm transfer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Table Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div
            className="bg-white rounded-lg border border-[#E3D5BE] w-full max-w-sm p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E3D5BE]">
              <h3 className="font-semibold text-[17px] text-[#2B1B12]">Add New Table</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="text-[#6B584C] hover:text-[#2B1B12] cursor-pointer"
                aria-label="Close add table modal"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold uppercase tracking-wider text-[#6B584C]">
                  Table Number
                </label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={newTableNumber}
                  onChange={(e) => {
                    setNewTableNumber(Number(e.target.value));
                    setAddTableError('');
                  }}
                  className="h-[42px] px-3 rounded border border-[#E3D5BE] text-[14px]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold uppercase tracking-wider text-[#6B584C]">
                  Seats (Capacity)
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={newTableCapacity}
                  onChange={(e) => {
                    setNewTableCapacity(Number(e.target.value));
                    setAddTableError('');
                  }}
                  className="h-[42px] px-3 rounded border border-[#E3D5BE] text-[14px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold uppercase tracking-wider text-[#6B584C]">
                  Area
                </label>
                <select
                  value={newTableArea}
                  onChange={(e) => setNewTableArea(e.target.value as 'Dining room' | 'Patio')}
                  className="h-[42px] px-3 rounded border border-[#E3D5BE] text-[14px] bg-white"
                >
                  <option value="Dining room">Dining room</option>
                  <option value="Patio">Patio</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[12px] font-semibold uppercase tracking-wider text-[#6B584C]">
                  Shape
                </label>
                <select
                  value={newTableShape}
                  onChange={(e) => setNewTableShape(e.target.value as 'square' | 'round' | 'booth')}
                  className="h-[42px] px-3 rounded border border-[#E3D5BE] text-[14px] bg-white"
                >
                  <option value="square">Square</option>
                  <option value="round">Round</option>
                  <option value="booth">Booth</option>
                </select>
              </div>
            </div>

            {addTableError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700 font-medium">
                {addTableError}
              </div>
            )}

            <div className="pt-3 border-t border-[#E3D5BE] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#E3D5BE] text-[14px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAddTable}
                className="h-[40px] px-5 rounded bg-[#6E1414] text-white text-[14px] font-semibold hover:bg-[#550E0E] cursor-pointer"
              >
                Add Table
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table QR Code Modal (Printable Table Tent) */}
      {qrTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
          onClick={() => setQrTable(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E3D5BE] w-full max-w-sm p-6 flex flex-col items-center gap-4 text-center print-root"
            style={{ boxShadow: '0 12px 32px rgba(35,30,20,0.22)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between pb-2 border-b border-[#E3D5BE] no-print">
              <h3 className="font-serif font-bold text-[18px] text-[#2B1B12]">
                Table T{qrTable.number} · QR Menu
              </h3>
              <button
                type="button"
                onClick={() => setQrTable(null)}
                className="text-[#6B584C] hover:text-[#2B1B12] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#B88635]">
                {settings.restaurantName || settings.name || 'Urban Crave'}
              </div>
              <div className="font-serif text-2xl font-bold text-[#6E1414]">
                Table T{qrTable.number}
              </div>
              <p className="text-[12px] text-[#6B584C]">
                Scan to view menu &amp; order directly from your table
              </p>
            </div>

            {qrDataUrl && (
              <div className="p-3 rounded-2xl bg-[#FAF6EC] border-2 border-[#E3D5BE]">
                <img
                  src={qrDataUrl}
                  alt={`QR code for Table T${qrTable.number}`}
                  className="w-56 h-56 rounded-lg bg-white p-1"
                />
              </div>
            )}

            <div className="w-full px-3 py-2 rounded-lg bg-[#FAF6EC] border border-[#E3D5BE] text-[11px] font-mono text-[#6B584C] break-all select-all no-print">
              {getTableQrUrl(qrTable.number)}
            </div>

            <div className="w-full grid grid-cols-2 gap-2 pt-1 no-print">
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={() => {
                  if (!qrDataUrl) return;
                  const a = document.createElement('a');
                  a.href = qrDataUrl;
                  a.download = `${cafeSlug}-table-T${qrTable.number}-qr.png`;
                  a.click();
                  onShowToast(`Downloaded QR for Table T${qrTable.number}`, 'success');
                }}
                className="h-11 rounded-xl border border-[#E3D5BE] bg-white hover:bg-[#FAF6EC] text-[#2B1B12] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-11 rounded-xl bg-[#6E1414] hover:bg-[#550E0E] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print Tent
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
