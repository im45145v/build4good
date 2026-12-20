export type DiscordPayload = { content: string };

// Fire-and-forget. Never throws, never blocks the caller, never surfaces
// errors to the user — failures are logged for the operator only.
export async function postToDiscord(
  url: string | null | undefined,
  payload: DiscordPayload
): Promise<void> {
  if (!url) return;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.error(
        `[build4good] Discord webhook responded ${response.status}`
      );
    }
  } catch (error) {
    console.error(
      '[build4good] Discord webhook failed:',
      (error as Error).message
    );
  }
}