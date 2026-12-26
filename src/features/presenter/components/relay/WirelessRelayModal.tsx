// @harness-ignore: silent-catch-ui (non-blocking background/best-effort fallback logged to console)
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useRelayStore, ConnectedSpeaker } from '@/core/store/relayStore';
import { ScreenCaptureService, DesktopCaptureSource } from '@/core/services/ScreenCaptureService';
import { useRemoteSocket } from '@/remote/hooks/useRemoteSocket';
import { WebRtcRelayService } from '@/core/services/WebRtcRelayService';
import { relayTransmitterService } from '@/core/services/RelayTransmitterService';
import { ReceiverTab } from './ReceiverTab';
import { DeckCastTab } from './DeckCastTab';
import { WirelessRelaySidebar, RelayTabType } from './WirelessRelaySidebar';
import { WirelessRelayModalHeader } from './WirelessRelayModalHeader';
import {
  resolveRelayTab,
  getSavedRelayHost,
  saveRelayHost,
  discoverRelayReceiverHost,
} from './wirelessRelayHelpers';

export interface WirelessRelayModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'receiver' | 'transmitter' | 'deck_cast' | 'screen_stream';
}

export const WirelessRelayModal: React.FC<WirelessRelayModalProps> = React.memo(({
  isOpen,
  onClose,
  initialTab = 'receiver',
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<RelayTabType>(() => resolveRelayTab(initialTab));

  const isReceiverActive = useRelayStore((s) => s.isReceiverActive);
  const pin = useRelayStore((s) => s.pin);
  const receiverIp = useRelayStore((s) => s.receiverIp);
  const connectedSpeaker = useRelayStore((s) => s.connectedSpeaker);
  const isPrivacyActive = useRelayStore((s) => s.isPrivacyActive);
  const isTransmitterConnected = useRelayStore((s) => s.isTransmitterConnected);
  const isSharingScreen = useRelayStore((s) => s.isSharingScreen);
  const startReceiver = useRelayStore((s) => s.startReceiver);
  const stopReceiver = useRelayStore((s) => s.stopReceiver);
  const setPrivacyMode = useRelayStore((s) => s.setPrivacyMode);
  const setScreenSharing = useRelayStore((s) => s.setScreenSharing);

  const [enteredPin, setEnteredPin] = useState('');
  const [receiverHost, setReceiverHost] = useState(getSavedRelayHost);
  const [discoveryState, setDiscoveryState] = useState<'idle' | 'searching' | 'found' | 'not_found'>('idle');
  const [sources, setSources] = useState<DesktopCaptureSource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [isLoadingSources, setIsLoadingSources] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  const webRtcSenderRef = useRef<WebRtcRelayService | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const wasConnectingRef = useRef(false);

  const handleDiscover = useCallback(async () => {
    setDiscoveryState('searching');
    const foundHost = await discoverRelayReceiverHost(receiverHost);
    if (foundHost) {
      setReceiverHost(foundHost);
      setDiscoveryState('found');
      return;
    }
    setDiscoveryState('not_found');
  }, [receiverHost]);

  const socket = useRemoteSocket({
    host: receiverHost || '127.0.0.1',
    role: 'transmitter',
    speakerName: 'Спикер на сцене',
    onSignal: (signal) => {
      webRtcSenderRef.current?.handleSignal(signal as Parameters<WebRtcRelayService['handleSignal']>[0]);
    },
    onPrivacyChange: (active) => {
      setPrivacyMode(active);
    },
  });

  useEffect(() => {
    if (socket.connected || socket.authError) {
      setIsConnecting(false);
    }
  }, [socket.connected, socket.authError]);

  useEffect(() => {
    if (!isOpen) return;
    if (wasConnectingRef.current && (isTransmitterConnected || socket.connected)) {
      wasConnectingRef.current = false;
      setIsConnecting(false);
      const timer = setTimeout(() => onClose(), 350);
      return () => clearTimeout(timer);
    }
  }, [isOpen, isTransmitterConnected, socket.connected, onClose]);

  const previousSpeakerRef = useRef<ConnectedSpeaker | null>(null);
  useEffect(() => {
    if (!isOpen || activeTab !== 'receiver') {
      previousSpeakerRef.current = connectedSpeaker;
      return;
    }
    if (connectedSpeaker && !previousSpeakerRef.current) {
      previousSpeakerRef.current = connectedSpeaker;
      const timer = setTimeout(() => onClose(), 350);
      return () => clearTimeout(timer);
    }
    previousSpeakerRef.current = connectedSpeaker;
  }, [isOpen, activeTab, connectedSpeaker, onClose]);

  useEffect(() => {
    if (isOpen) setActiveTab(resolveRelayTab(initialTab));
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (isOpen && activeTab !== 'receiver') handleDiscover();
  }, [isOpen, activeTab, handleDiscover]);

  useEffect(() => {
    if (isOpen && activeTab === 'receiver' && window.electron?.ipcRenderer?.remote) {
      window.electron.ipcRenderer.remote
        .getInfo()
        .then((info) => {
          if (info?.success && info?.pin) {
            startReceiver(info.pin, info.ip, info.port);
          }
        })
        .catch(() => {});
    }
  }, [isOpen, activeTab, startReceiver]);

  const handleRefreshSources = useCallback(() => {
    setIsLoadingSources(true);
    ScreenCaptureService.getSources()
      .then((res) => {
        setSources(res);
        setSelectedSourceId((prev) => (res.length > 0 && !prev ? res[0].id : prev));
      })
      .catch((err) => console.error('[AirDeck] Failed to fetch sources:', err))
      .finally(() => setIsLoadingSources(false));
  }, []);

  useEffect(() => {
    if (isOpen) handleRefreshSources();
  }, [isOpen, handleRefreshSources]);

  const handleToggleReceiver = useCallback(async () => {
    if (isReceiverActive) {
      if (window.electron?.ipcRenderer?.remote) {
        try {
          await window.electron.ipcRenderer.remote.stop();
        } catch (e) {
          console.error('Failed to stop remote via electron:', e);
        }
      }
      stopReceiver();
    } else {
      if (window.electron?.ipcRenderer?.remote) {
        try {
          const info = await window.electron.ipcRenderer.remote.start();
          if (info?.success && info.pin) {
            startReceiver(info.pin, info.ip, info.port);
            return;
          }
        } catch (e) {
          console.error('Failed to start remote via electron:', e);
        }
      }
      const generated = Math.floor(1000 + Math.random() * 9000).toString();
      startReceiver(generated);
    }
  }, [isReceiverActive, startReceiver, stopReceiver]);

  const handleStopScreenShare = useCallback(() => {
    if (activeStreamRef.current) {
      ScreenCaptureService.stopStream(activeStreamRef.current);
      activeStreamRef.current = null;
    }
    if (webRtcSenderRef.current) {
      webRtcSenderRef.current.cleanup();
      webRtcSenderRef.current = null;
    }
    setScreenSharing(false);
    socket.sendCommand('stop-relay');
    relayTransmitterService.sendProjectorCommand('stop-relay', null);
  }, [socket, setScreenSharing]);

  const handleStartScreenShare = useCallback(async () => {
    try {
      const stream = await ScreenCaptureService.startCapture(selectedSourceId || undefined);
      activeStreamRef.current = stream;

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        handleStopScreenShare();
      });

      const webRtc = new WebRtcRelayService();
      webRtcSenderRef.current = webRtc;
      const offer = await webRtc.initSender(stream, (sig) => {
        socket.sendSignal(sig);
      });

      socket.sendSignal({ type: 'offer', sdp: offer.sdp });
      setScreenSharing(true);
    } catch (err) {
      console.error('[AirDeck] Screen share start failed:', err);
      handleStopScreenShare();
    }
  }, [selectedSourceId, socket, setScreenSharing, handleStopScreenShare]);

  const handleToggleScreenShare = useCallback(() => {
    if (isSharingScreen) handleStopScreenShare();
    else handleStartScreenShare();
  }, [isSharingScreen, handleStartScreenShare, handleStopScreenShare]);

  const handleConnectTransmitter = useCallback(() => {
    if (enteredPin.length !== 4) return;
    wasConnectingRef.current = true;
    setIsConnecting(true);
    socket.connect(enteredPin);
    relayTransmitterService.connect(receiverHost || '127.0.0.1', enteredPin);
  }, [enteredPin, receiverHost, socket]);

  const handleDisconnectTransmitter = useCallback(() => {
    handleStopScreenShare();
    socket.sendCommand('CAST_STOP');
    socket.disconnect();
    relayTransmitterService.disconnect();
    useRelayStore.getState().setTransmitterConnected(false);
    setEnteredPin('');
    setIsConnecting(false);
  }, [socket, handleStopScreenShare]);

  const handleTogglePrivacy = useCallback(() => {
    const next = !isPrivacyActive;
    setPrivacyMode(next);
    socket.setPrivacy(next);
    relayTransmitterService.setPrivacy(next);
  }, [isPrivacyActive, setPrivacyMode, socket]);

  const handleHostChange = useCallback((host: string) => {
    setReceiverHost(host);
    saveRelayHost(host);
  }, []);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center bg-stone-950/80 backdrop-blur-2xl apple-backdrop p-4 md:p-8 animate-in fade-in duration-200">
      <div className="w-full max-w-[1000px] h-full max-h-[750px] bg-stone-950/90 border border-white/10 rounded-2xl shadow-[0_0_100px_rgba(0,0,0,0.8)] flex overflow-hidden ring-1 ring-white/5 relative group/modal apple-modal">
        <div className="absolute inset-0 bg-linear-to-b from-white/2 to-transparent pointer-events-none" />
        <div className="absolute -top-1/2 -left-1/2 w-full h-full bg-accent/5 blur-[120px] rounded-full pointer-events-none" />
        <div className="absolute -bottom-1/2 -right-1/2 w-full h-full bg-blue-500/5 blur-[120px] rounded-full pointer-events-none" />

        <WirelessRelaySidebar activeTab={activeTab} setActiveTab={setActiveTab} />

        <div className="flex-1 flex flex-col relative z-10 bg-black/20 overflow-hidden min-w-0">
          <WirelessRelayModalHeader activeTab={activeTab} onClose={onClose} />

          <div className="flex-1 overflow-y-auto p-8 min-h-0">
            {activeTab === 'receiver' ? (
              <ReceiverTab
                isReceiverActive={isReceiverActive}
                pin={pin}
                receiverIp={receiverIp || null}
                connectedSpeaker={connectedSpeaker}
                onToggleReceiver={handleToggleReceiver}
              />
            ) : (
              <DeckCastTab
                isConnected={isTransmitterConnected || socket.connected}
                isConnecting={isConnecting}
                authError={socket.authError}
                enteredPin={enteredPin}
                onPinChange={setEnteredPin}
                receiverHost={receiverHost}
                onHostChange={handleHostChange}
                discoveryState={discoveryState}
                onRefreshDiscovery={handleDiscover}
                onConnect={handleConnectTransmitter}
                onDisconnect={handleDisconnectTransmitter}
                onCloseModal={onClose}
                isPrivacyActive={isPrivacyActive}
                onTogglePrivacy={handleTogglePrivacy}
                sendCommand={socket.sendCommand}
                isScreenSharing={isSharingScreen}
                onToggleScreenShare={handleToggleScreenShare}
                sources={sources}
                selectedSourceId={selectedSourceId}
                onSelectSourceId={setSelectedSourceId}
                onRefreshSources={handleRefreshSources}
                isLoadingSources={isLoadingSources}
              />
            )}
          </div>

          <div className="h-6 bg-linear-to-t from-stone-950/40 to-transparent pointer-events-none shrink-0" />
        </div>
      </div>

      <button
        type="button"
        aria-label={t('close', 'Close')}
        className="absolute inset-0 -z-10 w-full h-full cursor-default bg-transparent"
        onClick={onClose}
      />
    </div>
  );
});

WirelessRelayModal.displayName = 'WirelessRelayModal';
