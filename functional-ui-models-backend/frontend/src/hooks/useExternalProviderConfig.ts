import { useCallback, useMemo, useRef, useState } from "react";
import {
  configToProfile,
  DEFAULT_EXTERNAL_CONFIG,
  type ExternalModality,
  type ExternalModelProfile,
  type ExternalModelProfileInput,
  type ExternalProviderConfig,
  profileToConfig,
} from "../services/externalProvider";
import {
  addOrUpdateProfileInList,
  DEFAULT_SELECTIONS,
  deleteProfileFromList,
  type ExternalRegistrySnapshot,
  LEGACY_LOCAL_KEY,
  LEGACY_SESSION_KEY,
  markProfileVerifiedInList,
  MIGRATION_FLAG_KEY,
  migrateLegacyWebsiteConfigs,
  type ModalitySelections,
  persistRegistrySnapshot,
  PROFILES_LOCAL_KEY,
  PROFILES_SESSION_KEY,
  SELECTIONS_KEY,
  type StorageLike,
  toggleProfileInList,
} from "../services/externalRegistry";

export {
  addOrUpdateProfileInList,
  DEFAULT_SELECTIONS,
  deleteProfileFromList,
  LEGACY_LOCAL_KEY,
  LEGACY_SESSION_KEY,
  markProfileVerifiedInList,
  MIGRATION_FLAG_KEY,
  migrateLegacyWebsiteConfigs,
  persistRegistrySnapshot,
  PROFILES_LOCAL_KEY,
  PROFILES_SESSION_KEY,
  SELECTIONS_KEY,
  toggleProfileInList,
};
export type { ExternalRegistrySnapshot, ModalitySelections, StorageLike };

export function useExternalProviderConfig() {
  const [snapshot, setSnapshot] = useState<ExternalRegistrySnapshot>(() => migrateLegacyWebsiteConfigs());
  const snapshotRef = useRef<ExternalRegistrySnapshot>(snapshot);
  snapshotRef.current = snapshot;

  const updateSnapshot = useCallback((updater: (prev: ExternalRegistrySnapshot) => ExternalRegistrySnapshot) => {
    setSnapshot((prev) => {
      const next = updater(prev);
      snapshotRef.current = next;
      persistRegistrySnapshot(next);
      return next;
    });
  }, []);

  const addOrUpdateProfile = useCallback(
    (input: ExternalModelProfileInput): ExternalModelProfile => {
      const preview = addOrUpdateProfileInList(snapshotRef.current.profiles, input);
      updateSnapshot((prev) => {
        const res = addOrUpdateProfileInList(prev.profiles, { ...input, id: preview.saved.id });
        return { ...prev, profiles: res.profiles };
      });
      return preview.saved;
    },
    [updateSnapshot]
  );

  const deleteProfile = useCallback(
    (profileId: string) => {
      updateSnapshot((prev) => deleteProfileFromList(prev.profiles, prev.selections, profileId));
    },
    [updateSnapshot]
  );

  const toggleProfileEnabled = useCallback(
    (profileId: string, enabled: boolean) => {
      updateSnapshot((prev) => toggleProfileInList(prev.profiles, prev.selections, profileId, enabled));
    },
    [updateSnapshot]
  );

  const markProfileVerified = useCallback(
    (profileId: string) => {
      updateSnapshot((prev) => ({
        ...prev,
        profiles: markProfileVerifiedInList(prev.profiles, profileId),
      }));
    },
    [updateSnapshot]
  );

  const setActiveSelection = useCallback(
    (modality: ExternalModality, selection: string) => {
      updateSnapshot((prev) => ({
        ...prev,
        selections: { ...prev.selections, [modality]: selection },
      }));
    },
    [updateSnapshot]
  );

  const getProfilesForModality = useCallback(
    (modality: ExternalModality, onlyEnabled = false): ExternalModelProfile[] =>
      snapshot.profiles.filter((p) => p.modality === modality && (!onlyEnabled || p.enabled)),
    [snapshot.profiles]
  );

  const getActiveExternalProfile = useCallback(
    (modality: ExternalModality): ExternalModelProfile | null => {
      const sel = snapshot.selections[modality];
      if (!sel || !sel.startsWith("ext:")) return null;
      const id = sel.slice(4);
      return snapshot.profiles.find((p) => p.id === id && p.modality === modality && p.enabled) ?? null;
    },
    [snapshot]
  );

  // Backward-compatible accessors for legacy callers
  const legacyImageProfile = useMemo(
    () => snapshot.profiles.find((p) => p.modality === "image") ?? null,
    [snapshot.profiles]
  );

  const config: ExternalProviderConfig = useMemo(
    () => (legacyImageProfile ? profileToConfig(legacyImageProfile) : { ...DEFAULT_EXTERNAL_CONFIG }),
    [legacyImageProfile]
  );

  const save = useCallback(
    (newConfig: ExternalProviderConfig) => {
      const saved = addOrUpdateProfile(
        configToProfile(newConfig, legacyImageProfile?.id || "migrated-legacy-image-local", "image")
      );
      return profileToConfig(saved);
    },
    [addOrUpdateProfile, legacyImageProfile]
  );

  const clear = useCallback(() => {
    updateSnapshot((prev) => {
      const nextProfiles = prev.profiles.filter((p) => p.modality !== "image");
      return {
        profiles: nextProfiles,
        selections: { ...prev.selections, image: DEFAULT_SELECTIONS.image },
      };
    });
    try {
      sessionStorage.removeItem(LEGACY_SESSION_KEY);
      localStorage.removeItem(LEGACY_LOCAL_KEY);
    } catch {
      // Ignore
    }
  }, [updateSnapshot]);

  const isConfigured = useMemo(
    () => snapshot.profiles.some((p) => p.modality === "image" && p.enabled),
    [snapshot.profiles]
  );

  return {
    profiles: snapshot.profiles,
    selections: snapshot.selections,
    addOrUpdateProfile,
    deleteProfile,
    toggleProfileEnabled,
    markProfileVerified,
    setActiveSelection,
    getProfilesForModality,
    getActiveExternalProfile,
    // Legacy compatibility API
    config,
    save,
    clear,
    isConfigured,
  };
}
