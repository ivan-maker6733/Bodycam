import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Crosshair,
  Download,
  Eye,
  Flashlight,
  Maximize2,
  Minimize2,
  Pause,
  RotateCcw,
  Shield,
  Target,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BodycamEngine } from './game/BodycamEngine';
import {
  DEFAULT_LOADOUT,
  computeBulletButtonState,
  computeJoystickVector,
} from './game/rules';
import {
  CareerStats,
  loadAudioMuted,
  loadCareerStats,
  loadSavedLoadout,
  saveAudioMuted,
  saveLoadout,
} from './game/storage';
import {
  BodycamMount,
  GamePhase,
  HelmetStyle,
  HudSnapshot,
  OperatorLoadout,
  OpticType,
  PatchInsignia,
  PlateCarrierStyle,
  UniformPreset,
  WeaponCamo,
  WeaponId,
} from './game/types';

type BarracksTab = 'operator' | 'm4a1' | 'glock17';

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  stamina: 100,
  weaponId: 'm4a1',
  weaponName: 'M4A1 SOPMOD II',
  fireMode: 'AUTO',
  ammoInMag: 30,
  magSize: 30,
  ammoReserve: 150,
  reloading: false,
  reloadProgress: 0,
  flashlightOn: true,
  laserOn: true,
  nvgOn: false,
  crouching: false,
  sprinting: false,
  ads: false,
  adsLocked: false,
  cantedAds: false,
  lean: 0,
  bodycamMount: 'chest',
  freeAimYaw: 0,
  freeAimPitch: 0,
  exposure: 1.15,
  glare: 0,
  kills: 0,
  botsRemaining: 4,
  totalBots: 4,
  shotsFired: 0,
  shotsHit: 0,
  elapsedSeconds: 0,
  wave: 1,
  networkStatus: 'solo',
  peerCount: 0,
  outcome: 'none',
  damageFlash: 0,
  hitMarker: 'none',
  alertText: '',
};

const JOYSTICK_MAX_RADIUS = 46;

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BodycamEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [loadout, setLoadout] = useState<OperatorLoadout>(() => loadSavedLoadout());
  const [careerStats, setCareerStats] = useState<CareerStats>(() => loadCareerStats());
  const [exportStatus, setExportStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [activeTab, setActiveTab] = useState<BarracksTab>('operator');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(() => loadAudioMuted());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [timestamp, setTimestamp] = useState(() => new Date().toISOString().slice(0, 19).replace('T', ' '));

  // Multi-touch pointer tracking for iPad/iPhone virtual joystick, look drag & fire button
  const joyPointerIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; sprinting: boolean }>({
    x: 0,
    y: 0,
    sprinting: false,
  });

  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const barracksTouchIdRef = useRef<number | null>(null);
  const barracksLastXRef = useRef<number>(0);

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => {
      setTimestamp(new Date().toISOString().slice(0, 19).replace('T', ' '));
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initial = loadSavedLoadout();
    const engine = new BodycamEngine(
      container,
      initial,
      (snapshot) => setHud(snapshot),
      (nextPhase) => {
        setPhase(nextPhase);
        if (nextPhase !== 'playing') {
          joyPointerIdRef.current = null;
          lookPointerIdRef.current = null;
          setJoyKnob({ x: 0, y: 0, sprinting: false });
          setCareerStats(loadCareerStats());
        }
      },
    );
    engineRef.current = engine;
    if (loadAudioMuted()) {
      engine.toggleMute();
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewMatch(false);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const updateLoadout = useCallback((updater: (prev: OperatorLoadout) => OperatorLoadout) => {
    setLoadout((prev) => {
      const next = updater(prev);
      saveLoadout(next);
      engineRef.current?.updateLoadout(next);
      return next;
    });
  }, []);

  const handleExportLinkClick = () => {
    setExportStatus('done');
    window.setTimeout(() => setExportStatus('idle'), 3500);
  };

  const handleTabChange = (tab: BarracksTab) => {
    setActiveTab(tab);
    if (tab === 'm4a1' || tab === 'glock17') {
      updateLoadout((prev) => ({ ...prev, activeWeapon: tab }));
    }
  };

  const handleDeploy = () => {
    engineRef.current?.startNewMatch(true);
  };

  const handleResume = () => {
    engineRef.current?.resumeMatch();
  };

  const handleReturnBarracks = () => {
    engineRef.current?.setPhase('title');
  };

  const handleToggleMute = (e: React.MouseEvent<HTMLButtonElement> | React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    if (engineRef.current) {
      const next = engineRef.current.toggleMute();
      setMuted(next);
      saveAudioMuted(next);
    }
  };

  const handlePauseBtn = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    engineRef.current?.setPhase('paused');
  };

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const canFullscreen =
    typeof document !== 'undefined' &&
    Boolean(
      document.documentElement?.requestFullscreen ||
        (document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void })
          ?.webkitRequestFullscreen,
    );

  const handleToggleFullscreen = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => void;
      };
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => void;
      };
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) void document.exitFullscreen();
        else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
      } else {
        if (el.requestFullscreen) void el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes / iOS WebViews
    }
  };

  // Virtual Joystick Touch Handlers
  const onJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerIdRef.current !== null) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    joyPointerIdRef.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoystick(e.clientX, e.clientY);
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - joyOriginRef.current.x;
    const dy = clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(JOYSTICK_MAX_RADIUS, dist);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0 ? Math.cos(angle) * clampedDist : 0;
    const ky = dist > 0 ? Math.sin(angle) * clampedDist : 0;
    const vec = computeJoystickVector(dx, dy, JOYSTICK_MAX_RADIUS);
    setJoyKnob({ x: kx, y: ky, sprinting: vec.sprinting });
    engineRef.current?.setTouchMovement(vec.moveRight, vec.moveForward, vec.sprinting);
  };

  const onJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const onJoyPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerIdRef.current = null;
    setJoyKnob({ x: 0, y: 0, sprinting: false });
    engineRef.current?.setTouchMovement(0, 0, false);
  };

  // Fullscreen Touch Look Pad (active behind on-screen controls during combat)
  const onLookPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && document.pointerLockElement) return;
    if (lookPointerIdRef.current !== null) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    lookPointerIdRef.current = e.pointerId;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
  };

  const onLookPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lookLastRef.current.x;
    const dy = e.clientY - lookLastRef.current.y;
    lookLastRef.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.applyTouchLook(dx, dy);
  };

  const onLookPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current === e.pointerId) {
      lookPointerIdRef.current = null;
    }
  };

  // Bullet Button & Ammo State
  const bulletBtnState = computeBulletButtonState(hud.ammoInMag, hud.magSize, hud.reloading);
  const accuracy = hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;

  return (
    <div className="relative w-screen h-dvh overflow-hidden bg-[#090b0d] text-[#e5e7eb] touch-none select-none">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Optical Bodycam Vignette, Grain, Eye-Adaptation Glare & Visceral Damage Overlays */}
      <div className="pointer-events-none fixed inset-0 z-10 bodycam-lens-overlay" />
      <div className="pointer-events-none fixed inset-[-3%] z-10 bodycam-grain" />
      {phase === 'playing' && hud.glare > 0.02 && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            backgroundColor: `rgba(235, 244, 255, ${Math.min(0.62, hud.glare * 0.56)})`,
          }}
        />
      )}
      {phase === 'playing' && (hud.damageFlash > 0.02 || hud.hp <= 35) && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            boxShadow: `inset 0 0 130px rgba(153, 27, 27, ${Math.min(
              0.88,
              Math.max(hud.damageFlash * 0.85, hud.hp <= 35 ? (35 - hud.hp) / 48 : 0),
            )})`,
          }}
        />
      )}

      {/* ===================================================================
          SCREEN 1: BARRACKS / OPERATOR + GUNSMITH (TITLE)
         =================================================================== */}
      {phase === 'title' && (
        <div
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && barracksTouchIdRef.current === null) {
              barracksTouchIdRef.current = e.pointerId;
              barracksLastXRef.current = e.clientX;
            }
          }}
          onPointerMove={(e) => {
            if (barracksTouchIdRef.current === e.pointerId) {
              const dx = e.clientX - barracksLastXRef.current;
              barracksLastXRef.current = e.clientX;
              engineRef.current?.rotateBarracks(dx);
            }
          }}
          onPointerUp={(e) => {
            if (barracksTouchIdRef.current === e.pointerId) barracksTouchIdRef.current = null;
          }}
          className="fixed inset-0 z-20 flex flex-col justify-between p-4 md:p-6 pointer-events-auto"
        >
          {/* Top Header Strip */}
          <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3 pointer-events-none">
            <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-3 bg-[#0b0e12]/88 border border-white/12 px-3 py-2 sm:px-4 sm:py-2.5 max-w-full">
              <svg viewBox="0 0 36 36" className="w-8 h-8 sm:w-9 sm:h-9 shrink-0" aria-hidden="true">
                <rect x="2" y="2" width="32" height="32" rx="4" fill="#14181f" stroke="#d97706" strokeWidth="1.8" />
                <circle cx="18" cy="18" r="8" fill="#090b0d" stroke="#e5e7eb" strokeWidth="1.5" />
                <circle cx="18" cy="18" r="3.2" fill="#d97706" />
                <rect x="25" y="6" width="4" height="2.5" fill="#ef4444" />
              </svg>
              <div className="min-w-0">
                <h1 className="font-display text-lg sm:text-xl md:text-3xl font-bold tracking-wider uppercase leading-none text-white">
                  BodyCam: Endless Warfare
                </h1>
                <p className="font-mono-tech text-[10px] sm:text-[11px] text-zinc-400 mt-1 tracking-wide">
                  Oleadas Infinitas CQB · Táctil iPad y Modo Offline
                </p>
              </div>
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-2 max-w-full">
              <div className="hidden md:block bg-[#0b0e12]/88 border border-white/12 px-3 py-2 font-mono-tech text-xs text-zinc-300">
                {hud.networkStatus === 'connected'
                  ? `Red WebSocket · ${hud.peerCount} aliados`
                  : careerStats.bestWave > 0
                    ? `Récord: Oleada ${careerStats.bestWave} · ${careerStats.bestKills} bajas`
                    : 'Oleadas Infinitas · IA Táctica'}
              </div>
              {(window as Window & { __OFFLINE_SINGLE_FILE__?: boolean }).__OFFLINE_SINGLE_FILE__ ? (
                <div className="min-h-[40px] sm:min-h-[44px] flex items-center gap-2 bg-[#0b0e12]/90 border border-emerald-500/35 px-3 sm:px-3.5 py-1.5 sm:py-2 font-mono-tech text-[11px] sm:text-xs text-emerald-300 whitespace-nowrap shrink-0">
                  MODO OFFLINE · ARCHIVO ÚNICO
                </div>
              ) : (
                <a
                  href="/BODYCAM_OFFLINE.html?download=1"
                  download="BODYCAM_OFFLINE.html"
                  onClick={handleExportLinkClick}
                  data-testid="download-offline-html"
                  className="min-h-[40px] sm:min-h-[44px] flex items-center gap-2 bg-[#0b0e12]/90 hover:bg-[#161b22] border border-amber-500/45 px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-amber-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer no-underline"
                >
                  <Download className="w-4 h-4 text-amber-400" />
                  <span>
                    {exportStatus === 'done'
                      ? 'BODYCAM_OFFLINE.html Listo'
                      : 'Exportar HTML Offline'}
                  </span>
                </a>
              )}
            </div>
          </div>

          {/* Bottom Unified Control Dock */}
          <div className="pointer-events-auto mx-auto w-full max-w-[960px] max-h-[62vh] overflow-y-auto">
            <div className="flex justify-center mb-1.5">
              <button
                type="button"
                onClick={() => setDockCollapsed((c) => !c)}
                className="min-h-[38px] bg-[#0d1116]/90 border border-white/12 px-3.5 py-1 font-mono-tech text-[11px] text-zinc-300 hover:text-white transition-colors"
              >
                {dockCollapsed ? 'Mostrar Armero y Barracones' : 'Ocultar Panel'}
              </button>
            </div>

            {!dockCollapsed && (
              <div className="bg-[#0d1116]/92 border border-white/12 p-3.5 md:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3 mb-3.5">
                  <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 bg-[#080a0d] p-1 border border-white/10 max-w-full">
                    <button
                      type="button"
                      onClick={() => handleTabChange('operator')}
                      className={`min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold tracking-wide transition-colors whitespace-nowrap ${
                        activeTab === 'operator'
                          ? 'bg-amber-600 text-zinc-950'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      Operador
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTabChange('m4a1')}
                      className={`min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold tracking-wide transition-colors whitespace-nowrap ${
                        activeTab === 'm4a1'
                          ? 'bg-amber-600 text-zinc-950'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      M4A1 SOPMOD II
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTabChange('glock17')}
                      className={`min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold tracking-wide transition-colors whitespace-nowrap ${
                        activeTab === 'glock17'
                          ? 'bg-amber-600 text-zinc-950'
                          : 'text-zinc-300 hover:text-white'
                      }`}
                    >
                      Glock 17 Táctica
                    </button>
                  </div>

                  <button
                    type="button"
                    data-start="true"
                    onClick={handleDeploy}
                    className="min-h-[46px] bg-amber-600 hover:bg-amber-500 text-zinc-950 font-display text-base font-bold tracking-wider uppercase px-7 py-2.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Desplegar · Oleadas Infinitas
                  </button>
                </div>

                {activeTab === 'operator' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <div>
                      <div className="font-mono-tech text-[11px] text-zinc-400 uppercase mb-1.5">
                        Montaje Cámara
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['chest', 'Pecho (Axon)'],
                            ['helmet', 'Casco (Ops)'],
                          ] as Array<[BodycamMount, string]>
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => updateLoadout((p) => ({ ...p, bodycamMount: id }))}
                            className={`min-h-[38px] px-2.5 py-1.5 text-xs border transition-colors ${
                              loadout.bodycamMount === id
                                ? 'border-amber-500 bg-amber-500/20 text-white'
                                : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="font-mono-tech text-[11px] text-zinc-400 uppercase mb-1.5">
                        Uniforme Táctico
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['black', 'Negro Táctico'],
                            ['multicam', 'Multicam'],
                            ['urban', 'Urbano'],
                          ] as Array<[UniformPreset, string]>
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => updateLoadout((p) => ({ ...p, uniform: id }))}
                            className={`min-h-[38px] px-2.5 py-1.5 text-xs border transition-colors ${
                              loadout.uniform === id
                                ? 'border-amber-500 bg-amber-500/20 text-white'
                                : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="font-mono-tech text-[11px] text-zinc-400 uppercase mb-1.5">
                        Casco y Visión Nocturna
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['ops_nvg', 'OPS-Core NVG'],
                            ['ballistic', 'Balístico'],
                            ['cap_comms', 'Gorra Comms'],
                          ] as Array<[HelmetStyle, string]>
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => updateLoadout((p) => ({ ...p, helmet: id }))}
                            className={`min-h-[38px] px-2.5 py-1.5 text-xs border transition-colors ${
                              loadout.helmet === id
                                ? 'border-amber-500 bg-amber-500/20 text-white'
                                : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                        {loadout.helmet === 'ops_nvg' && (
                          <button
                            type="button"
                            onClick={() =>
                              updateLoadout((p) => ({ ...p, nvgFlippedDown: !p.nvgFlippedDown }))
                            }
                            className={`min-h-[38px] px-2.5 py-1.5 text-xs border transition-colors ${
                              loadout.nvgFlippedDown
                                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                                : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
                            }`}
                          >
                            {loadout.nvgFlippedDown ? 'NVG Abatidas' : 'NVG Arriba'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="font-mono-tech text-[11px] text-zinc-400 uppercase mb-1.5">
                        Portaplacas
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['heavy', 'Asalto Pesado'],
                            ['slick', 'Slick Ligero'],
                            ['recon', 'Recon CQB'],
                          ] as Array<[PlateCarrierStyle, string]>
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => updateLoadout((p) => ({ ...p, plateCarrier: id }))}
                            className={`min-h-[38px] px-2.5 py-1.5 text-xs border transition-colors ${
                              loadout.plateCarrier === id
                                ? 'border-amber-500 bg-amber-500/20 text-white'
                                : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="font-mono-tech text-[11px] text-zinc-400 uppercase mb-1.5">
                        Parche de Unidad
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(['SPECTRE', 'GHOST-1', 'TF-141', 'SHADOW'] as PatchInsignia[]).map(
                          (patch) => (
                            <button
                              key={patch}
                              type="button"
                              onClick={() => updateLoadout((p) => ({ ...p, patch }))}
                              className={`min-h-[38px] px-2.5 py-1.5 text-xs font-mono-tech border transition-colors ${
                                loadout.patch === patch
                                  ? 'border-amber-500 bg-amber-500/20 text-white'
                                  : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
                              }`}
                            >
                              {patch}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <WeaponGunsmithPanel
                    weaponId={activeTab}
                    attachments={loadout.weapons[activeTab]}
                    onChange={(nextAtt) =>
                      updateLoadout((p) => ({
                        ...p,
                        activeWeapon: activeTab,
                        weapons: { ...p.weapons, [activeTab]: nextAtt },
                      }))
                    }
                  />
                )}

                <div className="mt-3 pt-2.5 border-t border-white/10 font-mono-tech text-[11px] text-zinc-400 flex flex-wrap justify-between gap-2">
                  <span>100% Control Táctil en Pantalla para iPad · Joystick + Apuntado Deslizando</span>
                  <span>Botón Bala con Indicador de Munición · Botón Apuntar (Toggle Persistente)</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================
          SCREEN 2: iPAD TOUCH CONTROLS + AUTHENTIC BODYCAM FOOTAGE (PLAYING)
          Zero center crosshair — Aim via green laser or iron/optic sights
         =================================================================== */}
      {phase === 'playing' && (
        <>
          {/* Fullscreen Touch Look Pad */}
          <div
            data-testid="touch-look-pad"
            onPointerDown={onLookPointerDown}
            onPointerMove={onLookPointerMove}
            onPointerUp={onLookPointerUp}
            onPointerCancel={onLookPointerUp}
            className="fixed inset-0 z-15 touch-none"
          />

          <div className="pointer-events-none fixed inset-0 z-20 p-3 md:p-5 flex flex-col justify-between">
            {/* TOP STRIP: REC Stamp, Endless Wave Counter & Quick Equipment Toggles */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1.5 shrink-0">
                <div className="font-mono-tech text-[11px] leading-snug text-white/85 tracking-wider drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                  <div className="flex items-center gap-2">
                    <span className="text-red-500 font-bold">● REC</span>
                    <span>
                      {hud.bodycamMount === 'chest' ? 'AXON BODY-4 · PECHO' : 'OPS-VISION · CASCO'}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-300/80">
                    {timestamp} · {loadout.callsign}
                  </div>
                </div>

                {/* Wave, Hostiles & Armor Integrity Bar */}
                <div className="flex items-center gap-1.5 sm:gap-2 whitespace-nowrap font-mono-tech text-[10px] sm:text-[11px] bg-[#0a0d12]/72 border border-white/12 px-2 sm:px-2.5 py-1.5">
                  <span className="text-amber-400 font-bold">OLEADA {hud.wave}</span>
                  <span className="text-white/30">|</span>
                  <span className="text-zinc-200">HOSTILES: {hud.botsRemaining}</span>
                  <span className="text-white/30">|</span>
                  <span className="text-zinc-300">BAJAS: {hud.kills}</span>
                  <span className="text-white/30">|</span>
                  <span className={hud.hp <= 35 ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'}>
                    BLINDAJE {hud.hp}%
                  </span>
                </div>
              </div>

              {/* Floating Wave / Hit Callout below top HUD strip */}
              {hud.alertText && (
                <div className="pointer-events-none fixed top-[88px] left-1/2 -translate-x-1/2 z-20 whitespace-nowrap bg-[#0b0e12]/82 border border-amber-500/45 px-3.5 py-1 font-mono-tech text-[11px] text-amber-200 tracking-wide">
                  {hud.alertText}
                </div>
              )}

              {/* Top-Right Ergonomic Touch Equipment & Pause Bar (Single horizontal row on iPad, wraps gracefully on narrow iPhone) */}
              <div
                className="pointer-events-auto flex flex-wrap sm:flex-nowrap justify-end items-center gap-1 shrink min-w-0"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  data-testid="weapon-switch-btn"
                  aria-label="Cambiar arma"
                  onClick={() => engineRef.current?.selectWeapon(hud.weaponId === 'm4a1' ? 'glock17' : 'm4a1')}
                  className="h-[44px] min-w-[64px] px-2 bg-[#0a0d12]/75 hover:bg-[#161c24] border border-white/15 font-mono-tech text-[11px] text-white flex items-center justify-center whitespace-nowrap cursor-pointer active:scale-95 transition-transform"
                >
                  {hud.weaponId === 'm4a1' ? 'M4A1 ⇄' : 'G17 ⇄'}
                </button>
                <button
                  type="button"
                  aria-label="Linterna táctica"
                  onClick={() => engineRef.current?.toggleFlashlight()}
                  className={`min-h-[44px] min-w-[44px] px-2.5 border flex items-center justify-center gap-1 text-[11px] font-mono-tech cursor-pointer active:scale-95 transition-transform ${
                    hud.flashlightOn
                      ? 'bg-amber-500/25 border-amber-400/70 text-amber-200'
                      : 'bg-[#0a0d12]/70 border-white/15 text-zinc-400'
                  }`}
                >
                  <Flashlight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Láser PEQ"
                  onClick={() => engineRef.current?.toggleLaser()}
                  className={`min-h-[44px] min-w-[44px] px-2.5 border flex items-center justify-center text-[11px] font-mono-tech cursor-pointer active:scale-95 transition-transform ${
                    hud.laserOn
                      ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                      : 'bg-[#0a0d12]/70 border-white/15 text-zinc-400'
                  }`}
                >
                  <Target className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Visión Nocturna"
                  onClick={() => engineRef.current?.toggleNvg()}
                  className={`min-h-[44px] min-w-[44px] px-2.5 border flex items-center justify-center text-[11px] font-mono-tech cursor-pointer active:scale-95 transition-transform ${
                    hud.nvgOn
                      ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100'
                      : 'bg-[#0a0d12]/70 border-white/15 text-zinc-400'
                  }`}
                >
                  <Eye className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Cambiar montaje Bodycam"
                  onClick={() => engineRef.current?.toggleMount()}
                  className="min-h-[44px] min-w-[44px] bg-[#0a0d12]/70 border border-white/15 text-zinc-300 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label={muted ? 'Activar audio' : 'Silenciar audio'}
                  onClick={handleToggleMute}
                  className="min-h-[44px] min-w-[44px] bg-[#0a0d12]/70 border border-white/15 text-zinc-300 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                {canFullscreen && (
                  <button
                    type="button"
                    aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                    onClick={handleToggleFullscreen}
                    className="min-h-[44px] min-w-[44px] bg-[#0a0d12]/70 border border-white/15 text-zinc-300 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                  >
                    {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Pausar operación"
                  onClick={handlePauseBtn}
                  className="min-h-[44px] min-w-[44px] bg-[#0a0d12]/70 border border-white/15 text-zinc-300 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* BOTTOM THUMB ARCS: Virtual Joystick + Lean/Crouch (Left) & Bullet Fire + ADS Toggle (Right) */}
            <div className="flex items-end justify-between gap-2 sm:gap-4 pb-1">
              {/* LEFT THUMB CLUSTER */}
              <div
                className="pointer-events-auto flex items-end gap-1.5 sm:gap-3"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {/* Virtual Movement & Sprint Thumbstick */}
                <div
                  data-testid="move-joystick"
                  onPointerDown={onJoyPointerDown}
                  onPointerMove={onJoyPointerMove}
                  onPointerUp={onJoyPointerUp}
                  onPointerCancel={onJoyPointerUp}
                  className={`relative w-20 h-20 sm:w-32 sm:h-32 rounded-full border-2 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                    joyKnob.sprinting
                      ? 'border-amber-400/80 bg-[#0d1116]/65'
                      : 'border-white/25 bg-[#0a0d12]/55'
                  }`}
                >
                  <div className="pointer-events-none absolute inset-2.5 sm:inset-4 rounded-full border border-dashed border-white/15" />
                  <span className="pointer-events-none absolute top-1 sm:top-1.5 font-mono-tech text-[7px] sm:text-[9px] text-zinc-400 tracking-widest">
                    {joyKnob.sprinting ? 'SPRINT' : 'AVANZAR'}
                  </span>
                  <div
                    className={`pointer-events-none w-8 h-8 sm:w-12 sm:h-12 rounded-full border transition-colors ${
                      joyKnob.sprinting
                        ? 'bg-amber-500/80 border-amber-200'
                        : 'bg-zinc-200/35 border-white/60'
                    }`}
                    style={{
                      transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
                    }}
                  />
                </div>

                {/* Lean Q/E & Crouch Tactile Cluster */}
                <div className="flex flex-col gap-1.5 sm:gap-2">
                  <div className="flex gap-1 sm:gap-2">
                    <button
                      type="button"
                      data-testid="lean-left-btn"
                      onClick={() => engineRef.current?.toggleLean(-1)}
                      className={`min-h-[42px] sm:min-h-[48px] min-w-[40px] sm:min-w-[52px] px-2 sm:px-3 border font-mono-tech text-[11px] sm:text-xs font-bold cursor-pointer active:scale-95 transition-transform ${
                        hud.lean < -0.2
                          ? 'bg-amber-600/80 border-amber-300 text-zinc-950'
                          : 'bg-[#0a0d12]/72 border-white/20 text-zinc-200'
                      }`}
                    >
                      ↙ Q
                    </button>
                    <button
                      type="button"
                      data-testid="lean-right-btn"
                      onClick={() => engineRef.current?.toggleLean(1)}
                      className={`min-h-[42px] sm:min-h-[48px] min-w-[40px] sm:min-w-[52px] px-2 sm:px-3 border font-mono-tech text-[11px] sm:text-xs font-bold cursor-pointer active:scale-95 transition-transform ${
                        hud.lean > 0.2
                          ? 'bg-amber-600/80 border-amber-300 text-zinc-950'
                          : 'bg-[#0a0d12]/72 border-white/20 text-zinc-200'
                      }`}
                    >
                      E ↘
                    </button>
                  </div>
                  <button
                    type="button"
                    data-testid="crouch-btn"
                    onClick={() => engineRef.current?.toggleCrouch()}
                    className={`min-h-[42px] sm:min-h-[48px] w-full px-2 sm:px-3 border font-mono-tech text-[10px] sm:text-xs flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer active:scale-95 transition-transform ${
                      hud.crouching
                        ? 'bg-amber-600/75 border-amber-300 text-zinc-950 font-bold'
                        : 'bg-[#0a0d12]/72 border-white/20 text-zinc-200'
                    }`}
                  >
                    <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                    <span>{hud.crouching ? 'AGACHADO' : 'AGACHAR'}</span>
                  </button>
                </div>
              </div>

              {/* RIGHT THUMB CLUSTER: Reload, Persistent ADS Aim Toggle & Bullet-Shaped Fire Button */}
              <div
                className="pointer-events-auto flex items-end gap-1.5 sm:gap-2.5"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <div className="flex flex-col gap-1.5 sm:gap-2 items-end">
                  {/* Reload Button */}
                  <button
                    type="button"
                    data-testid="reload-btn"
                    onClick={() => engineRef.current?.triggerReload()}
                    className={`min-h-[42px] sm:min-h-[48px] min-w-[86px] sm:min-w-[116px] px-2 sm:px-3 border font-mono-tech text-[10px] sm:text-xs flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform ${
                      hud.reloading
                        ? 'bg-amber-600/35 border-amber-400 text-amber-200'
                        : bulletBtnState.isEmpty
                          ? 'bg-red-700/75 border-red-400 text-white font-bold'
                          : 'bg-[#0a0d12]/75 border-white/20 text-zinc-200'
                    }`}
                  >
                    <span className="flex items-center gap-1 sm:gap-1.5 whitespace-nowrap">
                      <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                      {hud.reloading
                        ? `${Math.round(hud.reloadProgress * 100)}%`
                        : `REC · ${hud.ammoReserve}`}
                    </span>
                  </button>

                  {/* ADS Aim Toggle Button (Stays aiming until tapped again) */}
                  <button
                    type="button"
                    data-testid="ads-toggle-btn"
                    aria-pressed={hud.adsLocked}
                    onClick={() => engineRef.current?.toggleAds()}
                    className={`min-h-[48px] sm:min-h-[58px] min-w-[86px] sm:min-w-[116px] px-2 sm:px-3.5 border-2 font-mono-tech text-[10px] sm:text-xs flex items-center justify-center gap-1 sm:gap-2 cursor-pointer active:scale-95 transition-transform whitespace-nowrap ${
                      hud.adsLocked
                        ? 'bg-amber-500/85 border-amber-200 text-zinc-950 font-bold'
                        : 'bg-[#0a0d12]/78 border-white/25 text-white'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span>{hud.adsLocked ? 'APUNTANDO' : 'APUNTAR'}</span>
                  </button>
                </div>

                {/* Bullet-Shaped Fire Button (visually drains & signals missing/empty ammo) */}
                <button
                  type="button"
                  data-testid="fire-btn"
                  aria-label="Disparar arma"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
                    engineRef.current?.setTouchFire(true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    engineRef.current?.setTouchFire(false);
                  }}
                  onPointerCancel={(e) => {
                    e.stopPropagation();
                    engineRef.current?.setTouchFire(false);
                  }}
                  className="relative w-[64px] h-[88px] sm:w-[96px] sm:h-[126px] shrink-0 flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform touch-none bg-transparent border-0 p-0"
                >
                  <BulletCartridgeSvg
                    fillFraction={bulletBtnState.fillFraction}
                    status={bulletBtnState.status}
                    ammoInMag={hud.ammoInMag}
                    magSize={hud.magSize}
                    missingBullets={bulletBtnState.missingBullets}
                  />
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ===================================================================
          SCREEN 3: PAUSE / GAME OVER MODAL
         =================================================================== */}
      {(phase === 'paused' || phase === 'gameover') && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/78 p-5">
          <div className="w-full max-w-md bg-[#10141a] border border-white/15 p-7">
            <h2 className="font-display text-3xl font-bold tracking-wide uppercase text-white">
              {phase === 'paused' ? 'Operación en Pausa' : 'Operador Abatido'}
            </h2>
            <p className="font-mono-tech text-xs text-zinc-400 mt-1">
              {phase === 'paused'
                ? `Oleada ${hud.wave} en curso · Pulsa Reanudar para volver al combate`
                : `Señal de cámara corporal perdida en la Oleada ${hud.wave}`}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 my-5 font-mono-tech">
              <div className="bg-white/5 border border-white/10 p-3">
                <div className="text-[10px] text-zinc-400">OLEADA</div>
                <div className="text-xl font-bold text-amber-400 mt-0.5">{hud.wave}</div>
              </div>
              <div className="bg-white/5 border border-white/10 p-3">
                <div className="text-[10px] text-zinc-400">BAJAS</div>
                <div className="text-xl font-bold text-white mt-0.5">{hud.kills}</div>
              </div>
              <div className="bg-white/5 border border-white/10 p-3">
                <div className="text-[10px] text-zinc-400">PRECISIÓN</div>
                <div className="text-xl font-bold text-white mt-0.5">{accuracy}%</div>
              </div>
              <div className="bg-white/5 border border-white/10 p-3">
                <div className="text-[10px] text-zinc-400">TIEMPO</div>
                <div className="text-xl font-bold text-white mt-0.5">{hud.elapsedSeconds}s</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {phase === 'paused' ? (
                <>
                  <button
                    type="button"
                    onClick={handleResume}
                    className="min-h-[46px] bg-amber-600 hover:bg-amber-500 text-zinc-950 font-display font-bold tracking-wider uppercase px-5 py-2.5 text-sm cursor-pointer"
                  >
                    Reanudar
                  </button>
                  <button
                    type="button"
                    data-start="true"
                    onClick={handleDeploy}
                    className="min-h-[46px] bg-white/10 hover:bg-white/15 border border-white/15 text-white px-4 py-2.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reiniciar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  onClick={handleDeploy}
                  className="min-h-[46px] bg-amber-600 hover:bg-amber-500 text-zinc-950 font-display font-bold tracking-wider uppercase px-6 py-2.5 text-sm cursor-pointer"
                >
                  Volver a Desplegar
                </button>
              )}
              <button
                type="button"
                onClick={handleReturnBarracks}
                className="min-h-[46px] bg-white/5 hover:bg-white/10 border border-white/12 text-zinc-200 px-4 py-2.5 text-xs font-medium cursor-pointer"
              >
                Barracones
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface BulletCartridgeSvgProps {
  fillFraction: number;
  status: 'reloading' | 'empty' | 'low' | 'partial' | 'full';
  ammoInMag: number;
  magSize: number;
  missingBullets: number;
}

function BulletCartridgeSvg({
  fillFraction,
  status,
  ammoInMag,
  magSize,
  missingBullets,
}: BulletCartridgeSvgProps) {
  const fillPercent = Math.round(fillFraction * 100);
  const clipY = 128 - 116 * fillFraction;
  const strokeColor =
    status === 'empty'
      ? '#ef4444'
      : status === 'low'
        ? '#f97316'
        : status === 'reloading'
          ? '#fbbf24'
          : '#f59e0b';

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <svg viewBox="0 0 96 132" className="w-full h-full drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]" aria-hidden="true">
        <defs>
          <clipPath id="bullet-fill-clip">
            <rect x="0" y={clipY} width="96" height="132" />
          </clipPath>
          <linearGradient id="bullet-brass" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#92400e" />
            <stop offset="45%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#78350f" />
          </linearGradient>
          <linearGradient id="bullet-copper" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#b45309" />
            <stop offset="50%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
        </defs>

        {/* Hollow chamber casing outline (reveals missing upper bullet fill clearly) */}
        <path
          d="M48 6 C57 18, 66 36, 67 52 L71 58 L71 116 L75 116 L75 124 L21 124 L21 116 L25 116 L25 58 L29 52 C30 36, 39 18, 48 6 Z"
          fill="rgba(10,13,18,0.82)"
          stroke={strokeColor}
          strokeWidth="2.5"
          strokeDasharray={status === 'empty' ? '5 4' : undefined}
        />

        {/* Active remaining ammo fill inside bullet */}
        {fillFraction > 0 && (
          <g clipPath="url(#bullet-fill-clip)">
            {/* Copper projectile tip */}
            <path d="M48 8 C56 20, 64 36, 65 52 L31 52 C32 36, 40 20, 48 8 Z" fill="url(#bullet-copper)" />
            {/* Brass casing */}
            <path d="M29 52 L67 52 L70 58 L70 116 L26 116 L26 58 Z" fill="url(#bullet-brass)" opacity="0.9" />
            <rect x="22" y="116" width="52" height="7" fill="#d97706" />
          </g>
        )}
      </svg>

      {/* Crisp centered status badge showing missing bullets / empty chamber / round count */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3.5 sm:bottom-5 flex flex-col items-center leading-none font-mono-tech">
        <span className={`text-xs sm:text-sm font-bold drop-shadow-[0_1px_2px_rgba(0,0,0,1)] ${status === 'empty' ? 'text-red-400' : 'text-white'}`}>
          {status === 'empty' ? 'VACÍO' : `${ammoInMag}/${magSize}`}
        </span>
        <span className="text-[8px] sm:text-[9px] mt-0.5 text-zinc-200 tracking-tight bg-black/65 px-1 sm:px-1.5 py-0.5">
          {status === 'empty'
            ? 'FALTA BALA'
            : missingBullets > 0
              ? `-${missingBullets} (${fillPercent}%)`
              : 'DISPARAR'}
        </span>
      </div>
    </div>
  );
}

interface WeaponGunsmithPanelProps {
  weaponId: WeaponId;
  attachments: OperatorLoadout['weapons']['m4a1'];
  onChange: (next: OperatorLoadout['weapons']['m4a1']) => void;
}

function WeaponGunsmithPanel({ weaponId, attachments, onChange }: WeaponGunsmithPanelProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div>
        <div className="font-mono-tech text-[11px] text-zinc-400 uppercase mb-2">
          Mira Óptica ({weaponId === 'm4a1' ? 'Picatinny' : 'Corredera'})
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['red_dot', 'Punto Rojo'],
              ['holographic', 'Holográfica'],
            ] as Array<[OpticType, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onChange({ ...attachments, optic: id })}
              className={`min-h-[38px] px-3 py-1.5 text-xs border transition-colors ${
                attachments.optic === id
                  ? 'border-amber-500 bg-amber-500/20 text-white'
                  : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="font-mono-tech text-[11px] text-zinc-400 uppercase mb-2">
          Acoples Tácticos
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onChange({ ...attachments, flashlight: !attachments.flashlight })}
            className={`min-h-[38px] px-3 py-1.5 text-xs border transition-colors ${
              attachments.flashlight
                ? 'border-amber-500 bg-amber-500/20 text-white'
                : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
            }`}
          >
            Linterna Táctica
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...attachments, laser: !attachments.laser })}
            className={`min-h-[38px] px-3 py-1.5 text-xs border transition-colors ${
              attachments.laser
                ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
            }`}
          >
            Láser Verde PEQ
          </button>
        </div>
      </div>

      <div>
        <div className="font-mono-tech text-[11px] text-zinc-400 uppercase mb-2">
          Acabado / Camuflaje
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['obsidian', 'Obsidiana'],
              ['fde', 'FDE Arena'],
              ['multicam', 'Multicam'],
              ['urban_gray', 'Gris Urbano'],
            ] as Array<[WeaponCamo, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onChange({ ...attachments, camo: id })}
              className={`min-h-[38px] px-2.5 py-1.5 text-xs border transition-colors ${
                attachments.camo === id
                  ? 'border-amber-500 bg-amber-500/20 text-white'
                  : 'border-white/10 bg-white/5 text-zinc-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
