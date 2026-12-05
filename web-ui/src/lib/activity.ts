// What the device is busy with, shared by the parts of the device page.

export type Activity = {
  restarting: boolean;
  // null until the live scan progress has reported
  scanning: boolean | null;
};

export const IDLE: Activity = { restarting: false, scanning: null };

let activity = IDLE;
const listeners = new Set<() => void>();

export const getActivity = () => activity;

export function setActivity(change: Partial<Activity>): void {
  const next = { ...activity, ...change };
  if (next.restarting === activity.restarting && next.scanning === activity.scanning) return;
  activity = next;
  listeners.forEach((listener) => listener());
}

export function subscribeActivity(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
