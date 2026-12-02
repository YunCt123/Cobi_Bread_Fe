import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Branch, BranchRegion } from '@/types';
import type { GeoCoordinates } from '@/utils/location';
import { getBranchRegionKey } from '@/utils/location';

export type LocationPermissionStatus = 'idle' | 'granted' | 'denied' | 'dismissed';

interface BranchState {
  selectedBranch: Branch | null;
  selectedRegion: string | null;
  userLocation: GeoCoordinates | null;
  locationPermission: LocationPermissionStatus;
  hasUserSelectedBranch: boolean;
  isLocationModalOpen: boolean;
  branches: Branch[];
  regions: BranchRegion[];
  isHydrated: boolean;
  setSelectedBranch: (branch: Branch | null) => void;
  setSelectedRegion: (region: string | null) => void;
  setUserLocation: (coords: GeoCoordinates | null) => void;
  setLocationPermission: (status: LocationPermissionStatus) => void;
  dismissLocationPrompt: () => void;
  openLocationModal: () => void;
  closeLocationModal: () => void;
  setBranches: (branches: Branch[]) => void;
  setRegions: (regions: BranchRegion[]) => void;
  setHydrated: (hydrated: boolean) => void;
}

const dummyStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

export const useBranchStore = create<BranchState>()(
  persist(
    (set) => ({
      selectedBranch: null,
      selectedRegion: null,
      userLocation: null,
      locationPermission: 'idle',
      hasUserSelectedBranch: false,
      isLocationModalOpen: false,
      branches: [],
      regions: [],
      isHydrated: false,

      setSelectedBranch: (branch: Branch | null) => {
        if (!branch) {
          set({ selectedBranch: null });
          return;
        }
        const derivedRegion = getBranchRegionKey(branch);
        set((state) => ({
          selectedBranch: branch,
          selectedRegion: derivedRegion || state.selectedRegion,
          hasUserSelectedBranch: true,
        }));
      },

      setSelectedRegion: (region: string | null) => {
        set({ selectedRegion: region });
      },

      setUserLocation: (coords: GeoCoordinates | null) => {
        set({ userLocation: coords });
      },

      setLocationPermission: (status: LocationPermissionStatus) => {
        set({ locationPermission: status });
      },

      dismissLocationPrompt: () => {
        set({ locationPermission: 'dismissed' });
      },

      openLocationModal: () => {
        set({ isLocationModalOpen: true });
      },

      closeLocationModal: () => {
        set({ isLocationModalOpen: false });
      },

      setBranches: (branches: Branch[]) => {
        set({ branches });
      },

      setRegions: (regions: BranchRegion[]) => {
        set({ regions });
      },

      setHydrated: (hydrated: boolean) => {
        set({ isHydrated: hydrated });
      },
    }),
    {
      name: 'cobi_branch_store',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? localStorage : dummyStorage
      ),
      partialize: (state) => ({
        selectedBranch: state.selectedBranch,
        selectedRegion: state.selectedRegion,
        userLocation: state.userLocation,
        locationPermission: state.locationPermission,
        hasUserSelectedBranch: state.hasUserSelectedBranch,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.setHydrated(true);
        }
      },
    }
  )
);
