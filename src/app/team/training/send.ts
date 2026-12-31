const LOST = "We lost the connection before hearing back. Your work is still on this page. Check your signal, then try again.";
/** Always settles, so a dropped connection never leaves a form stuck on "Saving…". */
export async function sendTraining<T extends { error?: string }>(work: () => Promise<T>, waitMs = 60_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work(),
      new Promise<T>(resolve => { timer = setTimeout(() => resolve({ error: LOST } as T), waitMs); }),
    ]);
  } catch { return { error: LOST } as T; }
  finally { clearTimeout(timer); }
}
