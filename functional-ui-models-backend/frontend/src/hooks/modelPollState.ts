import type { ModelInfo } from "../api/client";

/** Continue startup polling only for registered models that are still loading. */
export function modelPollState(models: ModelInfo[]): { ready: boolean; poll: boolean } {
  const core = models.filter((model) => model.key !== "audio_ssl");
  const ready = core.length > 0 && core.every((model) => model.loaded);
  return { ready, poll: !ready || models.some((model) => model.key === "audio_ssl" && !model.loaded) };
}
