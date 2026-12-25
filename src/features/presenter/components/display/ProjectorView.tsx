import React, { useEffect, useState } from 'react';
import { Verse, ISlide, PresenterSettings, ILogo } from '@/core/types';
import SlideDisplay from './SlideDisplay';
import { DEFAULT_SETTINGS } from '@/features/presenter/store/presenterStore';
import { db } from '@/core/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLogoUrl } from '@/core/hooks/useLogoUrl';
import { PresenterService } from '../../services/presenterService';
import { IpcService } from '@/core/services/ipcService';
import { usePresentationStore } from '../../store/presentationStore';
import { WebRtcRelayService, WebRtcSignal } from '@/core/services/WebRtcRelayService';
import {
  PROJECTOR_RELAY_KEY_CODES,
  findProjectorLogo,
  sendProjectorRelaySignal,
} from './projectorHelpers';
import { ProjectorOverrideLayers, ProjectorOverrideType } from './ProjectorOverrideLayers';

const ProjectorView: React.FC = () => {
  const [verse, setVerse] = useState<Verse | null>(null);
  const [multiVerses, setMultiVerses] = useState<Verse[] | null>(null);
  const [isMultiVerseMode, setIsMultiVerseMode] = useState(false);
  const [slide, setSlide] = useState<ISlide | null>(null);
  const [appMode, setAppMode] = useState<'scripture' | 'presentation'>('scripture');
  const [secondTranslationId, setSecondTranslationId] = useState<string | null>(null);
  const [settings, setSettings] = useState<PresenterSettings>(DEFAULT_SETTINGS);
  const [relayStream, setRelayStream] = useState<MediaStream | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const webRtcReceiverRef = React.useRef<WebRtcRelayService | null>(null);
  const settingsRef = React.useRef(settings);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Live Overrides
  const [activeOverride, setActiveOverride] = useState<ProjectorOverrideType | null>(null);
  const [mountedOverrides, setMountedOverrides] = useState<Record<ProjectorOverrideType, boolean>>({
    blackout: false,
    whiteout: false,
    logo: false,
  });
  const [activeLogo, setActiveLogo] = useState<ILogo | null>(null);
  const logoUrl = useLogoUrl(activeLogo);

  // Keep each override layer mounted during its 700ms opacity fade-out so it crossfades
  // smoothly directly into the slide underneath without flashing black.
  useEffect(() => {
    const types: ProjectorOverrideType[] = ['blackout', 'whiteout', 'logo'];
    const timers: ReturnType<typeof setTimeout>[] = [];

    if (activeOverride) {
      setMountedOverrides((prev) => (prev[activeOverride] ? prev : { ...prev, [activeOverride]: true }));
    }

    for (const type of types) {
      if (type !== activeOverride) {
        const timer = setTimeout(() => {
          setMountedOverrides((prev) => (prev[type] ? { ...prev, [type]: false } : prev));
        }, 750);
        timers.push(timer);
      }
    }

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [activeOverride]);

  // Fetch parallel verse if second translation is active
  const parallelVerse = useLiveQuery(
    async () => {
      if (!verse || !secondTranslationId) return null;
      return await db.verses
        .where('[translationId+bookId+chapter]')
        .equals([secondTranslationId, verse.bookId, verse.chapter])
        .and((v) => v.verseNumber === verse.verseNumber)
        .first();
    },
    [verse?.id, secondTranslationId]
  );

  // 1. Lifecycle and IPC Initialization
  useEffect(() => {
    document.body.classList.add('projector-mode');

    const reportRatio = (isResize = false) => {
      const ratio = window.innerWidth / window.innerHeight;
      IpcService.send('projector-ready', { ratio, isResize });
    };
    const handleResize = () => reportRatio(true);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!IpcService.isElectron()) return;

      if (e.key === 'F11' || (e.code === 'KeyF' && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        IpcService.invoke('projector:toggle-fullscreen');
        return;
      }

      if (PROJECTOR_RELAY_KEY_CODES.includes(e.code) || e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        IpcService.send('relay-keydown', {
          key: e.key,
          code: e.code,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
        });
      }
    };

    const handleCommand = (command: string, rawPayload: unknown) => {
      const payload = (rawPayload ?? {}) as Record<string, unknown>;
      switch (command) {
        case 'show-verse':
          setAppMode('scripture');
          setVerse(payload.verse as Verse);
          setMultiVerses(null);
          setIsMultiVerseMode(false);
          setSecondTranslationId(payload.secondTranslationId as string | null);
          setSlide(null);
          break;
        case 'show-multiverses':
          setAppMode('scripture');
          setMultiVerses(payload.verses as Verse[]);
          setIsMultiVerseMode(true);
          setVerse(null);
          setSecondTranslationId(payload.secondTranslationId as string | null);
          setSlide(null);
          break;
        case 'show-slide': {
          const slideObj = payload.slide as ISlide;
          setAppMode('presentation');
          setSlide(slideObj);
          setVerse(null);
          setMultiVerses(null);
          setIsMultiVerseMode(false);
          if (slideObj) {
            usePresentationStore.getState().setLiveSlide(
              slideObj.id,
              payload.presentationId as string | undefined,
              payload.rootPresentationId as string | undefined,
              payload.navigationParentSlideId as string | null | undefined
            );
          }
          break;
        }
        case 'show-preview-slide':
          break;
        case 'set-app-mode':
          setAppMode(rawPayload as 'scripture' | 'presentation');
          break;
        case 'set-override':
          setActiveOverride(payload.type as ProjectorOverrideType | null);
          if (payload.type === 'logo') {
            if (payload.logo) {
              setActiveLogo(payload.logo as ILogo);
            } else {
              const active = findProjectorLogo(settingsRef.current.logo.activeLogoId, settingsRef.current.logo);
              setActiveLogo(active);
            }
          } else if (payload.url) {
            setActiveLogo({ id: 'legacy', name: 'Legacy', url: payload.url as string });
          }
          break;
        case 'update-theme':
          document.documentElement.setAttribute('data-theme', String(rawPayload));
          break;
        case 'sync-state':
        case 'update-settings': {
          const settingsPayload = rawPayload as PresenterSettings;
          const logoId = settingsPayload.logo?.activeLogoId;
          if (logoId) {
            const active = findProjectorLogo(logoId, settingsPayload.logo);
            if (active) setActiveLogo(active);
          }
          setSettings(settingsPayload);
          break;
        }
        case 'relay-signal':
          if (!webRtcReceiverRef.current) {
            webRtcReceiverRef.current = new WebRtcRelayService();
          }
          if (payload.type === 'offer') {
            webRtcReceiverRef.current.initReceiver(
              rawPayload as RTCSessionDescriptionInit,
              (stream) => setRelayStream(stream),
              (answerSignal) => sendProjectorRelaySignal(answerSignal)
            ).then((answer) => {
              sendProjectorRelaySignal(answer);
            });
          } else {
            webRtcReceiverRef.current.handleSignal(rawPayload as WebRtcSignal);
          }
          break;
        case 'stop-relay':
          if (webRtcReceiverRef.current) {
            webRtcReceiverRef.current.cleanup();
            webRtcReceiverRef.current = null;
          }
          setRelayStream(null);
          break;
        case 'clear':
          setVerse(null);
          setSlide(null);
          setMultiVerses(null);
          setIsMultiVerseMode(false);
          setSecondTranslationId(null);
          setActiveOverride(null);
          setActiveLogo(null);
          break;
      }
    };

    const unsubscribe = PresenterService.subscribeToCommands(handleCommand);

    reportRatio(false);
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.body.classList.remove('projector-mode');
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown, true);
      if (webRtcReceiverRef.current) {
        webRtcReceiverRef.current.cleanup();
        webRtcReceiverRef.current = null;
      }
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (videoRef.current && relayStream) {
      videoRef.current.srcObject = relayStream;
    }
  }, [relayStream]);

  const handleDoubleClick = () => {
    if (IpcService.isElectron()) {
      IpcService.invoke('projector:toggle-fullscreen');
    }
  };

  return (
    <div
      className="w-screen h-dvh overflow-hidden bg-black relative select-none"
      onDoubleClick={handleDoubleClick}
    >
      {relayStream ? (
        <div className="w-full h-full flex items-center justify-center bg-black">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            className="w-full h-full object-contain"
          />
        </div>
      ) : (
        <div className="w-full h-full">
          <SlideDisplay
            isProjector={true}
            activeVerse={verse}
            selectedSlide={slide}
            parallelVerse={parallelVerse}
            multiVerses={multiVerses}
            isMultiVerseMode={isMultiVerseMode}
            appMode={appMode}
            settings={settings}
          />
        </div>
      )}

      <ProjectorOverrideLayers
        activeOverride={activeOverride}
        mountedOverrides={mountedOverrides}
        settings={settings}
        logoUrl={logoUrl}
      />
    </div>
  );
};

export default ProjectorView;
