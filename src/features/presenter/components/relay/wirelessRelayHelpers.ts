import type { RelayTabType } from './WirelessRelaySidebar';

const RELAY_HOST_KEY = 'deck_ce_relay_host';

export const resolveRelayTab = (tab: string): RelayTabType => {
  if (tab === 'receiver') return 'receiver';
  return 'transmitter';
};

export const getSavedRelayHost = (): string => {
  try {
    return localStorage.getItem(RELAY_HOST_KEY) || '127.0.0.1';
  } catch {
    return '127.0.0.1';
  }
};

export const saveRelayHost = (host: string): void => {
  try {
    localStorage.setItem(RELAY_HOST_KEY, host);
  } catch {}
};

export const discoverRelayReceiverHost = async (currentHost: string): Promise<string | null> => {
  if (window.electron?.ipcRenderer?.remote?.discoverReceiver) {
    try {
      const res = await window.electron.ipcRenderer.remote.discoverReceiver();
      if (res?.found && res?.ip) {
        saveRelayHost(res.ip);
        return res.ip;
      }
    } catch {
      // UDP discovery unavailable; fall through to HTTP health probe
    }
  }

  const candidates = Array.from(new Set([currentHost, '127.0.0.1'].filter(Boolean)));
  for (const host of candidates) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 600);
      const resp = await fetch(`http://${host}:3211/airdeck/health`, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (resp.ok) {
        const data = await resp.json();
        if (data?.service === 'deck-ce-airdeck') {
          saveRelayHost(host);
          return host;
        }
      }
    } catch {}
  }

  return null;
};
