// Kept free of React and Next so that it can be tested on its own.

// Saves the channel list to compare with after the scan. A failure is logged and must
// not block the restart.
export async function saveLineup(post: () => Promise<{ ok: boolean; status: number }>): Promise<void> {
  const failed = "Could not save the channel list before the restart:";
  try {
    const res = await post();
    if (!res.ok) console.error(failed, `API status ${res.status}`);
  } catch (e) {
    console.error(failed, String(e));
  }
}
