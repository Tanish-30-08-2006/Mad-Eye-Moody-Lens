import {
  configToProfile,
  type ExternalModality,
  type ExternalModelProfile,
  type ExternalModelProfileInput,
  type ExternalProviderConfig,
  generateProfileId,
  validateExternalProfile,
} from "./externalProvider.ts";

export const LEGACY_SESSION_KEY = "mml-external-provider-session";
export const LEGACY_LOCAL_KEY = "mml-external-provider-local";
export const PROFILES_LOCAL_KEY = "mml-external-profiles-local-v2";
export const PROFILES_SESSION_KEY = "mml-external-profiles-session-v2";
export const SELECTIONS_KEY = "mml-external-active-selections-v2";
export const MIGRATION_FLAG_KEY = "mml-external-migrated-v2";

export type ModalitySelections = Record<ExternalModality, string>;

export const DEFAULT_SELECTIONS: Readonly<ModalitySelections> = Object.freeze({
  image: "native",
  audio: "local",
  video: "native",
});

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ExternalRegistrySnapshot {
  profiles: ExternalModelProfile[];
  selections: ModalitySelections;
}

export function getBrowserStorages(): { local?: StorageLike; session?: StorageLike } {
  return {
    local: typeof localStorage !== "undefined" ? localStorage : undefined,
    session: typeof sessionStorage !== "undefined" ? sessionStorage : undefined,
  };
}

function parseJsonSafe<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sanitizeStoredProfiles(rawList: unknown, rememberDefault: boolean): ExternalModelProfile[] {
  if (!Array.isArray(rawList)) return [];
  const seenIds = new Set<string>();
  const out: ExternalModelProfile[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    try {
      const validated = validateExternalProfile({
        ...(item as ExternalModelProfileInput),
        rememberKey:
          typeof (item as Partial<ExternalModelProfile>).rememberKey === "boolean"
            ? (item as Partial<ExternalModelProfile>).rememberKey
            : rememberDefault,
      });
      if (!seenIds.has(validated.id)) {
        seenIds.add(validated.id);
        out.push(validated);
      }
    } catch {
      // Skip malformed entry cleanly without breaking valid profiles
    }
  }
  return out;
}

/**
 * Idempotently migrates legacy single-provider configs (session & local) into the v2 multi-model registry.
 * Never deletes or invalidates existing credentials on repeated runs.
 */
export function migrateLegacyWebsiteConfigs(
  storages: { local?: StorageLike; session?: StorageLike } = getBrowserStorages()
): ExternalRegistrySnapshot {
  const { local, session } = storages;

  const localProfiles = sanitizeStoredProfiles(parseJsonSafe(local?.getItem(PROFILES_LOCAL_KEY) ?? null, []), true);
  const sessionProfiles = sanitizeStoredProfiles(parseJsonSafe(session?.getItem(PROFILES_SESSION_KEY) ?? null, []), false);

  const mergedById = new Map<string, ExternalModelProfile>();
  for (const p of localProfiles) mergedById.set(p.id, p);
  for (const p of sessionProfiles) mergedById.set(p.id, p);

  const savedSelections = parseJsonSafe<Partial<ModalitySelections>>(
    local?.getItem(SELECTIONS_KEY) ?? session?.getItem(SELECTIONS_KEY) ?? null,
    {}
  );
  const selections: ModalitySelections = {
    image: typeof savedSelections.image === "string" && savedSelections.image ? savedSelections.image : DEFAULT_SELECTIONS.image,
    audio: typeof savedSelections.audio === "string" && savedSelections.audio ? savedSelections.audio : DEFAULT_SELECTIONS.audio,
    video: typeof savedSelections.video === "string" && savedSelections.video ? savedSelections.video : DEFAULT_SELECTIONS.video,
  };

  // Migrate legacy localStorage config if present and valid
  const legacyLocalRaw = parseJsonSafe<Partial<ExternalProviderConfig> | null>(
    local?.getItem(LEGACY_LOCAL_KEY) ?? null,
    null
  );
  if (legacyLocalRaw && typeof legacyLocalRaw.endpoint === "string" && legacyLocalRaw.endpoint.trim()) {
    const legacyId = "migrated-legacy-image-local";
    if (!mergedById.has(legacyId)) {
      try {
        const migrated = configToProfile({ ...legacyLocalRaw, rememberKey: true }, legacyId, "image");
        mergedById.set(legacyId, migrated);
      } catch {
        // Ignore invalid legacy config
      }
    }
  }

  // Migrate legacy sessionStorage config if present and valid
  const legacySessionRaw = parseJsonSafe<Partial<ExternalProviderConfig> | null>(
    session?.getItem(LEGACY_SESSION_KEY) ?? null,
    null
  );
  if (legacySessionRaw && typeof legacySessionRaw.endpoint === "string" && legacySessionRaw.endpoint.trim()) {
    const legacyId = legacyLocalRaw?.endpoint === legacySessionRaw.endpoint
      ? "migrated-legacy-image-local"
      : "migrated-legacy-image-session";
    if (!mergedById.has(legacyId)) {
      try {
        const migrated = configToProfile(
          { ...legacySessionRaw, rememberKey: Boolean(legacySessionRaw.rememberKey) },
          legacyId,
          "image"
        );
        mergedById.set(legacyId, migrated);
      } catch {
        // Ignore invalid legacy config
      }
    }
  }

  const profiles = Array.from(mergedById.values());
  persistRegistrySnapshot({ profiles, selections }, storages);
  try {
    local?.setItem(MIGRATION_FLAG_KEY, "1");
  } catch {
    // Ignore storage quota / disabled errors
  }
  return { profiles, selections };
}

export function persistRegistrySnapshot(
  snapshot: ExternalRegistrySnapshot,
  storages: { local?: StorageLike; session?: StorageLike } = getBrowserStorages()
): void {
  const { local, session } = storages;
  const remembered = snapshot.profiles.filter((p) => p.rememberKey);
  const sessionOnly = snapshot.profiles.filter((p) => !p.rememberKey);

  try {
    local?.setItem(PROFILES_LOCAL_KEY, JSON.stringify(remembered));
    local?.setItem(SELECTIONS_KEY, JSON.stringify(snapshot.selections));
  } catch {
    // Storage unavailable
  }
  try {
    session?.setItem(PROFILES_SESSION_KEY, JSON.stringify(sessionOnly));
    session?.setItem(SELECTIONS_KEY, JSON.stringify(snapshot.selections));
  } catch {
    // Storage unavailable
  }
}

export function addOrUpdateProfileInList(
  profiles: ExternalModelProfile[],
  input: ExternalModelProfileInput
): { profiles: ExternalModelProfile[]; saved: ExternalModelProfile } {
  const idx = input.id ? profiles.findIndex((p) => p.id === input.id) : -1;
  const existing = idx >= 0 ? profiles[idx] : undefined;
  const validated = validateExternalProfile({
    ...input,
    id: existing?.id || input.id || generateProfileId(input.modality || "image"),
    createdAt: existing?.createdAt ?? input.createdAt,
  });

  if (existing && input.verified === undefined) {
    const sameConnection =
      existing.modality === validated.modality &&
      existing.endpoint === validated.endpoint &&
      existing.authType === validated.authType &&
      existing.apiKey === validated.apiKey &&
      existing.authHeaderName === validated.authHeaderName &&
      existing.modelId === validated.modelId &&
      existing.requestConfig.transport === validated.requestConfig.transport &&
      existing.requestConfig.mediaField === validated.requestConfig.mediaField;
    if (sameConnection && existing.verified) {
      validated.verified = true;
    }
  }

  if (idx >= 0) {
    const next = [...profiles];
    next[idx] = validated;
    return { profiles: next, saved: validated };
  }
  return { profiles: [...profiles, validated], saved: validated };
}

export function markProfileVerifiedInList(
  profiles: ExternalModelProfile[],
  profileId: string
): ExternalModelProfile[] {
  return profiles.map((p) => (p.id === profileId && !p.verified ? { ...p, verified: true, updatedAt: Date.now() } : p));
}

export function deleteProfileFromList(
  profiles: ExternalModelProfile[],
  selections: ModalitySelections,
  profileId: string
): ExternalRegistrySnapshot {
  const target = profiles.find((p) => p.id === profileId);
  const nextProfiles = profiles.filter((p) => p.id !== profileId);
  const nextSelections: ModalitySelections = { ...selections };
  if (target && nextSelections[target.modality] === `ext:${profileId}`) {
    nextSelections[target.modality] = DEFAULT_SELECTIONS[target.modality];
  }
  return { profiles: nextProfiles, selections: nextSelections };
}

export function toggleProfileInList(
  profiles: ExternalModelProfile[],
  selections: ModalitySelections,
  profileId: string,
  enabled: boolean
): ExternalRegistrySnapshot {
  const target = profiles.find((p) => p.id === profileId);
  const nextProfiles = profiles.map((p) => (p.id === profileId ? { ...p, enabled, updatedAt: Date.now() } : p));
  const nextSelections: ModalitySelections = { ...selections };
  if (target && !enabled && nextSelections[target.modality] === `ext:${profileId}`) {
    nextSelections[target.modality] = DEFAULT_SELECTIONS[target.modality];
  }
  return { profiles: nextProfiles, selections: nextSelections };
}
