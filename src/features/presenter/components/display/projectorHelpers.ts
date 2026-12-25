import { ILogo, ILogoGroup, PresenterSettings } from '@/core/types';
import { PRELOADED_LOGOS } from '@/core/data/logoData';

export const PROJECTOR_RELAY_KEY_CODES = [
  'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp',
  'Space', 'Enter', 'Escape',
  'KeyB', 'KeyW', 'KeyL', 'KeyF', 'KeyH', 'KeyZ', 'KeyY', 'KeyC',
];

export const findProjectorLogo = (
  id: string | null,
  logoSettings: PresenterSettings['logo']
): ILogo | null => {
  if (!id) return null;

  const allLogos = [
    ...(logoSettings.customLogos || []),
    ...(logoSettings.customGroups?.flatMap((g: ILogoGroup) => g.logos) || []),
    ...(logoSettings.logoGroups?.flatMap((g: ILogoGroup) => g.logos) || []),
    ...PRELOADED_LOGOS.flatMap((g) => g.logos),
  ];

  return allLogos.find((l) => l.id === id) || null;
};

export const sendProjectorRelaySignal = (sig: unknown): void => {
  if (window.electron?.ipcRenderer?.remote?.sendRelaySignal) {
    window.electron.ipcRenderer.remote.sendRelaySignal(sig);
  } else if (window.electron?.ipcRenderer?.send) {
    window.electron.ipcRenderer.send('remote:send-relay-signal', sig);
  }
};
