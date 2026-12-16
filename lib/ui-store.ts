"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** Per-browser UI preferences, kept apart from the demo database. */
interface UiState {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  /** Raise a device notification when a live class starts (needs browser permission too). */
  deviceAlerts: boolean;
  setDeviceAlerts: (on: boolean) => void;
  /** The country picked on the public Vacation Classes pages (spec section 49.1.0). */
  vacationCountry: string | null;
  setVacationCountry: (id: string) => void;
  /**
   * Set while switching accounts: the new user is signed in before the router
   * reaches their portal, and the shell shows a loader instead of flashing
   * "access denied" for the old route.
   */
  navigatingTo: string | null;
  setNavigatingTo: (path: string | null) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      deviceAlerts: true,
      setDeviceAlerts: (deviceAlerts) => set({ deviceAlerts }),
      vacationCountry: null,
      setVacationCountry: (vacationCountry) => set({ vacationCountry }),
      navigatingTo: null,
      setNavigatingTo: (navigatingTo) => set({ navigatingTo }),
    }),
    { name: "katon360-classroom-ui", storage: createJSONStorage(() => localStorage), partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed, deviceAlerts: s.deviceAlerts, vacationCountry: s.vacationCountry }) },
  ),
);
