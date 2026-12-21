"use client";

import { useStore } from "@/lib/store";
import { API_MODE } from "@/lib/api/mode";
import { useMe } from "@/lib/api/identity";

/**
 * The Platform Settings every page needs (spec section 4): the platform's
 * name, where to get help, the upload and class size limits and the maintenance banner. In
 * API mode they come with the signed-in account (cpback GET me, `platform`);
 * in the demo, from the browser's own settings.
 */
export interface PlatformInfo {
  name: string;
  supportEmail: string;
  /** Null until known; the server checks every upload anyway. */
  maxUploadMb: number | null;
  /** The largest class capacity at a school, and in a Vacation Classes workspace (spec section 18). */
  maxClassCapacity: number;
  maxVacationClassCapacity: number;
  maintenanceMode: boolean;
  moocRecommendations: boolean;
}

export const DEFAULT_PLATFORM_NAME = "Katon360 Classroom";
export const DEFAULT_CLASS_CAPACITY_LIMIT = 200;
export const DEFAULT_VACATION_CLASS_CAPACITY_LIMIT = 1000;

export const usePlatformInfo: () => PlatformInfo = API_MODE ? useApiPlatformInfo : useDemoPlatformInfo;

function useApiPlatformInfo(): PlatformInfo {
  const p = useMe().data?.platform;
  return {
    name: p?.name || DEFAULT_PLATFORM_NAME,
    supportEmail: p?.support_email ?? "",
    maxUploadMb: p?.max_upload_mb ?? null,
    maxClassCapacity: p?.max_class_capacity ?? DEFAULT_CLASS_CAPACITY_LIMIT,
    maxVacationClassCapacity: p?.max_vacation_class_capacity ?? DEFAULT_VACATION_CLASS_CAPACITY_LIMIT,
    maintenanceMode: p?.maintenance_mode ?? false,
    moocRecommendations: p?.mooc_recommendations ?? true,
  };
}

function useDemoPlatformInfo(): PlatformInfo {
  const name = useStore((s) => s.settings.platformName);
  const supportEmail = useStore((s) => s.settings.supportEmail);
  const maxUploadMb = useStore((s) => s.settings.maxUploadMb);
  const maxClassCapacity = useStore((s) => s.settings.maxClassCapacity ?? DEFAULT_CLASS_CAPACITY_LIMIT);
  const maxVacationClassCapacity = useStore((s) => s.settings.maxVacationClassCapacity ?? DEFAULT_VACATION_CLASS_CAPACITY_LIMIT);
  const maintenanceMode = useStore((s) => s.settings.maintenanceMode);
  const moocRecommendations = useStore((s) => s.settings.moocRecommendations !== false);
  return { name, supportEmail, maxUploadMb, maxClassCapacity, maxVacationClassCapacity, maintenanceMode, moocRecommendations };
}
