// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// Fakes for the tests: a map with just what the layer uses, a Mercator view matrix like MapLibre's (a camera above a
// point, looking down, north up), a renderer that draws nothing, and a synthetic park.
import * as THREE from 'three';
import { vi } from 'vitest';
import { LngLat, LngLatBounds, MercatorCoordinate, type CustomRenderMethodInput } from 'maplibre-gl';

type Handler = (e?: unknown) => void;

export function fakeMap(o: { center: [number, number]; zoom?: number; dem?: (lng: number, lat: number) => number | null }) {
  const handlers = new Map<string, Set<Handler>>();
  const canvas = { clientWidth: 800, clientHeight: 600, width: 800, height: 600, style: { cursor: '' } };
  const state = { dem: o.dem };
  return {
    state,
    triggerRepaint: vi.fn(),
    getZoom: () => o.zoom ?? 16,
    getCenter: () => new LngLat(o.center[0], o.center[1]),
    getBounds: () => new LngLatBounds([o.center[0] - 0.05, o.center[1] - 0.05], [o.center[0] + 0.05, o.center[1] + 0.05]),
    getCanvas: () => canvas,
    getTerrain: () => (state.dem ? { source: 'dem' } : null),
    queryTerrainElevation: ([lng, lat]: [number, number]) => (state.dem ? (state.dem(lng, lat) ?? 0) : null),
    get terrain() {
      const dem = state.dem;
      return dem
        ? { getElevationAndDEMStateForLngLat: (ll: LngLat) => { const h = dem(ll.lng, ll.lat); return h === null ? { elevation: 0, demState: 'loading' } : { elevation: h, demState: 'loaded' }; } }
        : null;
    },
    on: (t: string, f: Handler) => { if (!handlers.has(t)) handlers.set(t, new Set()); handlers.get(t)!.add(f); },
    off: (t: string, f: Handler) => { handlers.get(t)?.delete(f); },
    fire: (t: string, e?: unknown) => { for (const f of [...(handlers.get(t) ?? [])]) f(e); },
  };
}
export type FakeMap = ReturnType<typeof fakeMap>;

/** MapLibre's main matrix for a camera `heightM` meters above `center`, tilted `pitch` degrees from straight down
 *  (looking north). */
export function mercatorView(center: [number, number], heightM: number, pitch = 0, width = 800, height = 600): CustomRenderMethodInput {
  const c = MercatorCoordinate.fromLngLat(center, 0);
  const s = c.meterInMercatorCoordinateUnits();
  const cam = new THREE.PerspectiveCamera(40, width / height, heightM * s * 0.001, heightM * s * 100);
  const back = Math.tan((pitch * Math.PI) / 180) * heightM * s;
  cam.position.set(c.x, -c.y - back, heightM * s);
  cam.up.set(0, 0, 1);
  if (pitch === 0) cam.up.set(0, 1, 0);
  cam.lookAt(c.x, -c.y, 0);
  cam.updateMatrixWorld(true);
  const main = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse).multiply(new THREE.Matrix4().makeScale(1, -1, 1));
  return { defaultProjectionData: { mainMatrix: main.elements.slice(), projectionTransition: 0 } } as unknown as CustomRenderMethodInput;
}

/** A renderer that draws nothing but updates the scene's matrices, as Three's does before drawing. */
export function fakeRenderer() {
  return {
    autoClear: false,
    resetState: vi.fn(),
    render: vi.fn((scene: THREE.Scene, camera: THREE.Camera) => { scene.updateMatrixWorld(); camera.updateMatrixWorld(); }),
    dispose: vi.fn(),
  };
}

/** A square park of `side` meters around `center` (lng / lat ring). */
export function squarePark(center: [number, number], side: number): number[][][] {
  const dLat = side / 2 / 111320, dLng = side / 2 / (111320 * Math.cos((center[1] * Math.PI) / 180));
  const [x, y] = center;
  return [[[x - dLng, y - dLat], [x + dLng, y - dLat], [x + dLng, y + dLat], [x - dLng, y + dLat], [x - dLng, y - dLat]]];
}
