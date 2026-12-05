import { useSyncExternalStore } from "react";
import { getActivity, IDLE, subscribeActivity } from "@/lib/activity";

export function useActivity() {
  return useSyncExternalStore(subscribeActivity, getActivity, () => IDLE);
}
