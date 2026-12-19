import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface Props {
  lat: number | null;
  lng: number | null;
  radiusKm: number;
  /** When locked, the cafe pin cannot be moved or re-placed by clicking the map. */
  locked: boolean;
  onPick: (lat: number, lng: number) => void;
}

const DEFAULT_CENTER: [number, number] = [20.5937, 78.9629]; // India
const pinIcon = L.divIcon({
  className: '',
  html: '<div style="width:34px;height:34px;border-radius:50% 50% 50% 0;background:#6E1414;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center"><div style="width:10px;height:10px;border-radius:50%;background:#D4AF63"></div></div>',
  iconSize: [34, 34],
  iconAnchor: [17, 34],
});

export function DeliveryZoneMap({ lat, lng, radiusKm, locked, onPick }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const lockedRef = useRef(locked);
  const onPickRef = useRef(onPick);
  lockedRef.current = locked;
  onPickRef.current = onPick;

  // Create the map once
  useEffect(() => {
    if (!elRef.current || mapRef.current) return;
    const map = L.map(elRef.current, { zoomControl: true }).setView(DEFAULT_CENTER, 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (lockedRef.current) return;
      onPickRef.current(e.latlng.lat, e.latlng.lng);
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  // Sync marker + circle with props
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      markerRef.current?.remove();
      circleRef.current?.remove();
      markerRef.current = null;
      circleRef.current = null;
      return;
    }
    const pos: L.LatLngExpression = [lat, lng];
    if (!markerRef.current) {
      const marker = L.marker(pos, { icon: pinIcon, draggable: !locked }).addTo(map);
      marker.on('dragend', () => {
        const p = marker.getLatLng();
        onPickRef.current(p.lat, p.lng);
      });
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng(pos);
    }
    if (markerRef.current.dragging) {
      if (locked) markerRef.current.dragging.disable();
      else markerRef.current.dragging.enable();
    }
    if (!circleRef.current) {
      circleRef.current = L.circle(pos, {
        radius: radiusKm * 1000,
        color: '#6E1414',
        weight: 2,
        fillColor: '#6E1414',
        fillOpacity: 0.12,
      }).addTo(map);
    } else {
      circleRef.current.setLatLng(pos);
      circleRef.current.setRadius(radiusKm * 1000);
    }
    map.fitBounds(circleRef.current.getBounds(), { padding: [20, 20], animate: true });
  }, [lat, lng, radiusKm, locked]);

  return (
    <div className="relative">
      <div ref={elRef} className="w-full h-72 sm:h-80 rounded-xl border border-[#E3D5BE] overflow-hidden z-0" />
      {locked && lat !== null && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-[500] px-3 py-1 rounded-full bg-[#2B1B12]/85 text-white text-[11px] font-semibold pointer-events-none">
          Location locked
        </div>
      )}
    </div>
  );
}
