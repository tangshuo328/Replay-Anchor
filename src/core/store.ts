import { create } from "zustand";
import type { Granularity, InteractionMode } from "./model";

export interface UserPrefs {
  mode: InteractionMode;
  granularity: Granularity;
}

export const usePrefs = create<UserPrefs>(() => ({
  mode: "rate",
  granularity: "clause",
}));

export async function setPref<K extends keyof UserPrefs>(
  key: K,
  value: UserPrefs[K],
) {
  usePrefs.setState({ [key]: value } as Partial<UserPrefs>);
  await chrome.storage.local.set({ ["pref_" + key]: value });
}

export async function observePrefs() {
  let changed = false;
  const listener = (
    diff: Record<string, chrome.storage.StorageChange>,
    area: string,
  ) => {
    if (area !== "local") return;
    const patch: Partial<UserPrefs> = {};
    if (diff.pref_mode?.newValue) {
      changed = true;
      patch.mode = diff.pref_mode.newValue as InteractionMode;
    }
    if (diff.pref_granularity?.newValue) {
      changed = true;
      patch.granularity = diff.pref_granularity.newValue as Granularity;
    }
    if (Object.keys(patch).length) usePrefs.setState(patch);
  };
  chrome.storage.onChanged.addListener(listener);
  const stored = await chrome.storage.local.get([
    "pref_mode",
    "pref_granularity",
  ]);
  if (!changed) {
    usePrefs.setState({
      mode: (stored.pref_mode as InteractionMode) || "rate",
      granularity: (stored.pref_granularity as Granularity) || "clause",
    });
  }
  return () => chrome.storage.onChanged.removeListener(listener);
}
