"use client";

import { useStore } from "@/lib/store";
import { API_MODE } from "@/lib/api/mode";
import { useMe } from "@/lib/api/identity";

/**
 * The Platform Settings every page needs (spec section 4): the platform's
 * name, where to get help, the upload limit and the maintenance banner. In
 * API mode they come with the signed-in account (cpback GET me, `platform`);
 * in the demo, from the browser's own settings.
 */
export interface PlatformInfo {
  name: string;
  supportEmail: string;
  /** Null until known; the server checks every upload anyway. */
  maxUploadMb: number | null;
  maintenanceMode: boolean;
  moocRecommendations: boolean;
}

export const DEFAULT_PLATFORM_NAME = "Katon360 Classroom";

export const usePlatformInfo: () => PlatformInfo = API_MODE ? useApiPlatformInfo : useDemoPlatformInfo;

function useApiPlatformInfo(): PlatformInfo {
  const p = useMe().data?.platform;
  return {
    name: p?.name || DEFAULT_PLATFORM_NAME,
    supportEmail: p?.support_email ?? "",
    maxUploadMb: p?.max_upload_mb ?? null,
    maintenanceMode: p?.maintenance_mode ?? false,
    moocRecommendations: p?.mooc_recommendations ?? true,
  };
}

function useDemoPlatformInfo(): PlatformInfo {
  const name = useStore((s) => s.settings.platformName);
  const supportEmail = useStore((s) => s.settings.supportEmail);
  const maxUploadMb = useStore((s) => s.settings.maxUploadMb);
  const maintenanceMode = useStore((s) => s.settings.maintenanceMode);
  const moocRecommendations = useStore((s) => s.settings.moocRecommendations !== false);
  return { name, supportEmail, maxUploadMb, maintenanceMode, moocRecommendations };
}
