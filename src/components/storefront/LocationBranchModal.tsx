'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { REALTIME_EVENTS } from '@/lib/socket';
import { useRealtimeEvent } from '@/hooks/useRealtimeEvent';
import {
  CheckCircle2,
  Clock,
  Compass,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Store,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { branchesApi } from '@/services/branchService';
import { useBranchStore } from '@/stores/branch.store';
import {
  deriveRegionsFromBranches,
  findNearestBranch,
  getBranchDistanceKm,
  getBranchRegionKey,
  getLocalizedRegionLabel,
} from '@/utils/location';
import {
  getLocalizedBranchAddress,
  getLocalizedBranchName,
  useTranslation,
} from '@/i18n';
import type { Branch, BranchRegion } from '@/types';

export function LocationBranchModal() {
  const { t, locale } = useTranslation();
  const queryClient = useQueryClient();
  const {
    isLocationModalOpen,
    closeLocationModal,
    selectedBranch,
    selectedRegion,
    userLocation,
    setSelectedBranch,
    setSelectedRegion,
    setUserLocation,
    setLocationPermission,
  } = useBranchStore();

  useRealtimeEvent(
    REALTIME_EVENTS.BRANCH_UPDATED,
    () => {
      queryClient.invalidateQueries({ queryKey: ['branch-regions'] });
      queryClient.invalidateQueries({ queryKey: ['branches-geo'] });
    },
    { enabled: isLocationModalOpen }
  );

  const [manualRegion, setManualRegion] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  const { data: apiRegions = [] } = useQuery<BranchRegion[]>({
    queryKey: ['branch-regions', locale],
    queryFn: () => branchesApi.getRegions(locale),
    enabled: isLocationModalOpen,
    staleTime: 5 * 60 * 1000,
  });

  const { data: branches = [], isLoading: isLoadingBranches } = useQuery<Branch[]>({
    queryKey: ['branches-geo', locale, userLocation?.lat ?? null, userLocation?.lng ?? null],
    queryFn: () =>
      branchesApi.getAll({
        lang: locale,
        lat: userLocation?.lat,
        lng: userLocation?.lng,
      }),
    enabled: isLocationModalOpen,
    staleTime: 2 * 60 * 1000,
  });

  const activeBranches = useMemo(
    () => branches.filter((b) => b.isActive !== false),
    [branches]
  );

  const regionOptions = useMemo(() => {
    const derived = deriveRegionsFromBranches(activeBranches);
    if (apiRegions.length === 0) return derived;

    return apiRegions.map((reg) => {
      const matchedDerived = derived.find(
        (d) => d.region.toLowerCase() === reg.region.toLowerCase()
      );
      return {
        ...reg,
        regionEn: reg.regionEn || matchedDerived?.regionEn || reg.region,
        branchCount: reg.branchCount ?? matchedDerived?.branchCount,
      };
    });
  }, [apiRegions, activeBranches]);

  const activeRegion = manualRegion !== null ? manualRegion : selectedRegion || 'ALL';

  const nearestBranchId = useMemo(() => {
    if (!userLocation || activeBranches.length === 0) return null;
    const found = findNearestBranch(activeBranches, userLocation);
    return found?.branch.id ?? null;
  }, [activeBranches, userLocation]);

  const displayedBranches = useMemo(() => {
    const list =
      activeRegion === 'ALL'
        ? activeBranches
        : activeBranches.filter((b) => {
            const key = getBranchRegionKey(b).toLowerCase();
            const enKey = (b.regionEn || b.cityEn || '').trim().toLowerCase();
            const target = activeRegion.toLowerCase();
            return key === target || enKey === target;
          });

    return [...list].sort((a, b) => {
      const distA = getBranchDistanceKm(a, userLocation);
      const distB = getBranchDistanceKm(b, userLocation);
      if (distA !== null && distB !== null) return distA - distB;
      if (distA !== null) return -1;
      if (distB !== null) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [activeBranches, activeRegion, userLocation]);

  const handleDetectLocation = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      toast.info(t.location.geolocationUnsupported);
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLocation(coords);
        setLocationPermission('granted');

        try {
          const freshBranches = await branchesApi.getAll({
            lang: locale,
            lat: coords.lat,
            lng: coords.lng,
          });
          const nearest = findNearestBranch(freshBranches, coords);
          if (nearest) {
            const regionKey = getBranchRegionKey(nearest.branch);
            setSelectedRegion(regionKey || null);
            setManualRegion(regionKey || 'ALL');
            setSelectedBranch(nearest.branch);
            const distText =
              nearest.distanceKm !== null
                ? ` (${nearest.distanceKm} ${t.location.distanceSuffix})`
                : '';
            toast.success(
              `${t.location.detectedSuccessToast} ${getLocalizedBranchName(
                nearest.branch,
                locale
              )}${distText}`
            );
          }
        } catch {
          const nearest = findNearestBranch(activeBranches, coords);
          if (nearest) {
            setSelectedBranch(nearest.branch);
            const regionKey = getBranchRegionKey(nearest.branch);
            setManualRegion(regionKey || 'ALL');
          }
        } finally {
          setIsLocating(false);
        }
      },
      () => {
        setLocationPermission('denied');
        setIsLocating(false);
        toast.info(t.location.detectedErrorToast);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  };

  const handleSelectBranch = (branch: Branch) => {
    const regionKey = getBranchRegionKey(branch);
    setSelectedRegion(regionKey || null);
    setSelectedBranch(branch);
    setManualRegion(null);
    closeLocationModal();
    toast.success(
      `${t.location.selectedToastPrefix} ${getLocalizedBranchName(branch, locale)}`
    );
  };

  return (
    <Dialog
      open={isLocationModalOpen}
      onOpenChange={(open) => {
        if (!open) {
          setManualRegion(null);
          closeLocationModal();
        }
      }}
    >
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-2xl p-0 overflow-hidden bg-white max-h-[90dvh] flex flex-col">
        <div className="p-4 sm:p-6 border-b border-stone-200 bg-[#FAF7F2] shrink-0">
          <DialogHeader className="text-left space-y-1.5 pr-8">
            <DialogTitle className="font-display text-lg sm:text-xl font-bold text-[#231812] flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-orange-100 text-[#F37021] flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </span>
              <span>{t.location.modalTitle}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-stone-600">
              {t.location.modalDesc}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isLocating}
              onClick={handleDetectLocation}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#231812] hover:bg-[#F37021] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {isLocating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Navigation className="w-3.5 h-3.5 text-[#F37021] group-hover:text-white" />
              )}
              <span>
                {isLocating
                  ? t.location.detectingLocation
                  : t.location.detectLocationBtn}
              </span>
            </button>

            {userLocation && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                <Compass className="w-3 h-3" />
                <span>GPS Active</span>
              </span>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-5 flex-1 overflow-y-auto">
          {/* Dynamic Region Pills */}
          <div className="space-y-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500 block">
              {t.location.regionsHeading}
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setManualRegion('ALL')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                  activeRegion === 'ALL'
                    ? 'bg-[#F37021] text-white border-[#F37021] shadow-2xs'
                    : 'bg-[#FAF7F2] text-stone-700 border-stone-200 hover:border-[#F37021]'
                }`}
              >
                {t.location.allRegions} ({activeBranches.length})
              </button>

              {regionOptions.map((reg) => {
                const isSelected = activeRegion.toLowerCase() === reg.region.toLowerCase();
                const label = getLocalizedRegionLabel(reg, locale);
                return (
                  <button
                    key={reg.region}
                    type="button"
                    onClick={() => setManualRegion(reg.region)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#F37021] text-white border-[#F37021] shadow-2xs'
                        : 'bg-[#FAF7F2] text-stone-700 border-stone-200 hover:border-[#F37021]'
                    }`}
                  >
                    {label}
                    {typeof reg.branchCount === 'number' ? ` (${reg.branchCount})` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Branches List */}
          <div className="space-y-2.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500 block">
              {t.location.branchesHeading}
            </span>

            {isLoadingBranches ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs text-stone-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#F37021]" />
                <span>{t.common.loading}</span>
              </div>
            ) : displayedBranches.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
                {t.location.noBranchesInRegion}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5">
                {displayedBranches.map((branch) => {
                  const isCurrent = selectedBranch?.id === branch.id;
                  const isNearest = nearestBranchId === branch.id;
                  const distanceKm = getBranchDistanceKm(branch, userLocation);
                  const regionLabel = getLocalizedRegionLabel(branch, locale);

                  return (
                    <button
                      key={branch.id}
                      type="button"
                      onClick={() => handleSelectBranch(branch)}
                      className={`w-full text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-start justify-between gap-3 ${
                        isCurrent
                          ? 'border-[#F37021] bg-orange-50/40 shadow-2xs'
                          : 'border-stone-200 bg-white hover:border-[#F37021]/60 hover:bg-[#FAF7F2]/60'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Store className="w-4 h-4 text-[#F37021] shrink-0" />
                          <span className="font-bold text-sm text-[#231812]">
                            {getLocalizedBranchName(branch, locale)}
                          </span>
                          {regionLabel && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                              {regionLabel}
                            </span>
                          )}
                          {isNearest && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {t.location.nearestBadge}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-stone-600 leading-snug">
                          {getLocalizedBranchAddress(branch, locale)}
                        </p>

                        <div className="flex items-center gap-3 text-[11px] text-stone-500 flex-wrap pt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-stone-400" />
                            {branch.openHours}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Phone className="w-3 h-3 text-stone-400" />
                            {branch.phone}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        {distanceKm !== null && (
                          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200">
                            ~{distanceKm} {t.location.distanceSuffix}
                          </span>
                        )}
                        {isCurrent && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F37021]">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{t.location.selectedBadge}</span>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 sm:px-6 py-3.5 border-t border-stone-200 bg-[#FAF7F2] flex items-center justify-between text-xs">
          <Link
            href="/stores"
            onClick={closeLocationModal}
            className="font-bold text-[#F37021] hover:underline inline-flex items-center gap-1.5"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>{t.location.viewAllStoresLink}</span>
          </Link>
          <button
            type="button"
            onClick={closeLocationModal}
            className="px-3.5 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 font-bold cursor-pointer"
          >
            {t.common.close}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default LocationBranchModal;
