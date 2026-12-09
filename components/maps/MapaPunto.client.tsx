"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";

import { SkeletonSistema } from "@/components/ui/sistema-diseno";

import type { MapaPuntoProps } from "./MapaPunto";

// Leaflet needs the browser: no SSR. The skeleton keeps the map's 160px.
const MapaPunto = dynamic(() => import("@/components/maps/MapaPunto"), {
  ssr: false,
  loading: () => <SkeletonSistema alto="10rem" />,
}) as ComponentType<MapaPuntoProps>;

export default MapaPunto;
