'use client';

import React, { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, MapPin, Navigation, X } from 'lucide-react';
import { branchesApi } from '@/services/branchService';
import { useBranchStore } from '@/stores/branch.store';
import { useMounted } from '@/hooks/useMounted';
import { findNearestBranch, getBranchRegionKey } from '@/utils/location';
import { getLocalizedBranchName, useTranslation } from '@/i18n';

export function LocationPromptBanner() {
  const mounted = useMounted();
  const { t, locale } = useTranslation();
  const {
    isHydrated,
    selectedBranch,
    hasUserSelectedBranch,
    locationPermission,
    setUserLocation,
    setLocationPermission,
    setSelectedRegion,
    setSelectedBranch,
    openLocationModal,
    dismissLocationPrompt,
  } = useBranchStore();

  const [isLocating, setIsLocating] = useState(false);

  const shouldShow =
    mounted &&
    isHydrated &&
    !selectedBranch &&
    !hasUserSelectedBranch &&
    locationPermission === 'idle';

  if (!shouldShow) return null;

  const handleRequestLocation = () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      toast.info(t.location.geolocationUnsupported);
      openLocationModal();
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
          const branchList = await branchesApi.getAll({
            lang: locale,
            lat: coords.lat,
            lng: coords.lng,
          });
          const nearest = findNearestBranch(branchList, coords);
          if (nearest) {
            const regionKey = getBranchRegionKey(nearest.branch);
            setSelectedRegion(regionKey || null);
            setSelectedBranch(nearest.branch);
            const distText =
              nearest.distanceKm !== null
                ? ` (~${nearest.distanceKm} ${t.location.distanceSuffix})`
                : '';
            toast.success(
              `${t.location.detectedSuccessToast} ${getLocalizedBranchName(
                nearest.branch,
                locale
              )}${distText}`
            );
          } else {
            openLocationModal();
          }
        } catch {
          openLocationModal();
        } finally {
          setIsLocating(false);
        }
      },
      () => {
        setLocationPermission('denied');
        setIsLocating(false);
        toast.info(t.location.detectedErrorToast);
        openLocationModal();
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  };

  return (
    <div className="bg-gradient-to-r from-orange-50 via-[#FAF7F2] to-amber-50 border-b border-orange-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start sm:items-center justify-between gap-2.5 text-xs min-w-0">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#F37021] text-white flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-[#231812] leading-snug">{t.location.bannerTitle}</p>
              <p className="text-[11px] text-stone-600 hidden md:block">
                {t.location.bannerDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissLocationPrompt}
            aria-label={t.location.bannerDismissBtn}
            className="sm:hidden min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-700 hover:bg-stone-200/50 transition-colors cursor-pointer shrink-0 -mt-1 -mr-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            disabled={isLocating}
            onClick={handleRequestLocation}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F37021] hover:bg-[#D95D14] disabled:opacity-60 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
          >
            {isLocating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Navigation className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">
              {isLocating ? t.location.detectingLocation : t.location.bannerAllowBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={openLocationModal}
            className="flex-1 sm:flex-initial min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-stone-50 border border-stone-200 text-[#231812] text-xs font-bold transition-colors cursor-pointer text-center"
          >
            {t.location.bannerManualBtn}
          </button>

          <button
            type="button"
            onClick={dismissLocationPrompt}
            aria-label={t.location.bannerDismissBtn}
            className="hidden sm:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-200/50 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default LocationPromptBanner;
