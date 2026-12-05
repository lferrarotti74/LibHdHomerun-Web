// Restart logic for the browser, kept free of React and Next so that it can be tested on its own.

export type RestartReply = { ready?: boolean; scanning?: boolean };

export type RestartResult = { next: string } | { error: string };

type Response = { ok: boolean; json: () => Promise<unknown> };

// Asks for a restart and says what to do next: open a page, or show an error
export async function requestRestart(ip: string, post: () => Promise<Response>): Promise<RestartResult> {
  try {
    const res = await post();
    if (!res.ok) return { error: "The restart request failed. Reload the page to see the device state." };
    const reply = (await res.json()) as RestartReply;
    if (!reply.ready) return { error: "The device did not come back after the restart. Reload the page to check it." };
    const query = new URLSearchParams({ ip, scan: reply.scanning ? "1" : "failed" });
    return { next: `/device?${query}` };
  } catch {
    return { error: "Lost contact with the dashboard. Reload the page to see the device state." };
  }
}
