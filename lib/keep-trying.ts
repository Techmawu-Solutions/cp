/** Downloads a part of the app's code again when the connection drops, a few times, before giving up. */
export async function keepTrying<T>(load: () => Promise<T>, tries = 5, waitMs = 2500): Promise<T> {
  for (let left = tries - 1; ; left--) {
    try {
      return await load();
    } catch (e) {
      if (left <= 0) throw e;
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}
