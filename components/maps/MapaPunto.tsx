"use client";

/**
 * A small read-only map of one point (Leaflet + OpenStreetMap, as
 * LocationPicker): no panning, zooming or keyboard, so it never takes the
 * page's scroll. Import it through MapaPunto.client (no SSR).
 */
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { cn } from "@/lib/utils";

// Leaflet's default icon does not resolve with Next.js/Webpack (as LocationPicker).
const icono = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  shadowSize: [41, 41],
});

export interface MapaPuntoProps {
  readonly lat: number;
  readonly lng: number;
  /** What the point is; the map's accessible name is «Mapa: {etiqueta}». */
  readonly etiqueta: string;
  readonly className?: string;
}

export default function MapaPunto({ lat, lng, etiqueta, className }: MapaPuntoProps) {
  return (
    <div role="img" aria-label={`Mapa: ${etiqueta}`} className={cn("h-40 overflow-hidden rounded-md border border-border", className)}>
      <MapContainer
        center={[lat, lng]}
        zoom={16}
        dragging={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        touchZoom={false}
        boxZoom={false}
        keyboard={false}
        zoomControl={false}
        style={{ height: "100%", width: "100%" }}
        className="z-0"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={[lat, lng]} icon={icono} interactive={false} />
      </MapContainer>
    </div>
  );
}
