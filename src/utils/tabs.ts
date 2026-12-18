// The toolbar belongs to the current window. Only the standalone fallback
// window needs a separate source, passed directly in its URL.
// eslint-disable-next-line import/prefer-default-export
export async function getCurrentTab(): Promise<chrome.tabs.Tab | null> {
  try {
    const source = new URLSearchParams(window.location.search).get('tabId');
    if (source !== null) {
      if (!/^\d+$/.test(source)) return null;
      return await chrome.tabs.get(Number(source));
    }
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    return tab ?? null;
  } catch {
    return null;
  }
}
