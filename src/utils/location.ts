import type { Branch, BranchRegion } from '@/types/branch';
import type { Locale } from '@/stores/language.store';

export interface GeoCoordinates {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return Infinity;
  }

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 10) / 10;
}

export function getBranchCoordinates(branch: {
  latitude?: number | null;
  longitude?: number | null;
  lat?: number | null;
  lng?: number | null;
}): GeoCoordinates | null {
  const lat = branch.latitude ?? branch.lat;
  const lng = branch.longitude ?? branch.lng;
  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
    return { lat, lng };
  }
  return null;
}

export function getBranchDistanceKm(
  branch: {
    latitude?: number | null;
    longitude?: number | null;
    lat?: number | null;
    lng?: number | null;
    distanceKm?: number | null;
  },
  userCoords?: GeoCoordinates | null
): number | null {
  if (typeof branch.distanceKm === 'number' && Number.isFinite(branch.distanceKm)) {
    return Math.round(branch.distanceKm * 10) / 10;
  }
  if (!userCoords) return null;
  const branchCoords = getBranchCoordinates(branch);
  if (!branchCoords) return null;
  return calculateDistanceKm(
    userCoords.lat,
    userCoords.lng,
    branchCoords.lat,
    branchCoords.lng
  );
}

export function getBranchRegionKey(branch: {
  region?: string | null;
  city?: string | null;
}): string {
  return (branch.region || branch.city || '').trim();
}

export function getLocalizedRegionLabel(
  item: {
    region?: string | null;
    regionEn?: string | null;
    city?: string | null;
    cityEn?: string | null;
  },
  locale: Locale = 'vi'
): string {
  if (locale === 'en') {
    return (item.regionEn || item.cityEn || item.region || item.city || '').trim();
  }
  return (item.region || item.city || item.regionEn || item.cityEn || '').trim();
}

export function findNearestBranch(
  branches: Branch[],
  userCoords: GeoCoordinates
): { branch: Branch; distanceKm: number | null } | null {
  const activeBranches = branches.filter((b) => b.isActive !== false);
  const candidates = activeBranches.length > 0 ? activeBranches : branches;
  if (candidates.length === 0) return null;

  let closest: { branch: Branch; distanceKm: number | null } | null = null;

  for (const branch of candidates) {
    const dist = getBranchDistanceKm(branch, userCoords);
    if (dist !== null) {
      if (!closest || closest.distanceKm === null || dist < closest.distanceKm) {
        closest = { branch, distanceKm: dist };
      }
    }
  }

  return closest ?? { branch: candidates[0], distanceKm: null };
}

export function deriveRegionsFromBranches(branches: Branch[]): BranchRegion[] {
  const map = new Map<string, BranchRegion>();
  for (const branch of branches) {
    const key = getBranchRegionKey(branch);
    if (!key) continue;
    const existing = map.get(key);
    if (existing) {
      existing.branchCount = (existing.branchCount || 0) + 1;
      existing.branches?.push(branch);
    } else {
      map.set(key, {
        region: key,
        regionEn: branch.regionEn || branch.cityEn || key,
        branchCount: 1,
        branches: [branch],
      });
    }
  }
  return Array.from(map.values());
}
