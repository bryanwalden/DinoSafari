import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DINOSAURS, GROUP_META, type Dinosaur } from '../data/dinosaurs';
import {
  DEFAULT_PROGRESS,
  getExplorerRank,
  parseSavedProgress,
  pickNextEncounter,
  type SavedProgress,
} from '../data/safariLogic';
import { AudioEngine } from './AudioEngine';
import type { DinoMood } from './DinoRenderer';
import { FieldGuideModal } from './FieldGuideModal';
import { JungleScene, type ScenePhase } from './JungleCanvas';
import {
  getDefaultVoice,
  getEnglishVoices,
  preloadEncounterAudio,
  preloadUIAudio,
  setPreferredVoiceURI,
  speakChoiceSequence,
  speakCorrectFeedback,
  speakRetryFeedback,
  speakText,
  speakUI,
  stopSpeech,
  subscribeVoicesChanged,
  warmSpeechEngine,
} from './SpeechEngine';

function formatVoiceLabel(v: SpeechSynthesisVoice): string {
  const shortName = v.name
    .replace(/^Microsoft\s+/i, '')
    .replace(/^Google\s+/i, '')
    .replace(/\s+Online\s+\(Natural\)\s*-\s*English.*$/i, ' Natural')
    .replace(/\s+-\s+English.*$/i, '')
    .trim();
  return `${shortName} (${v.lang})`;
}

const STORAGE_KEY = 'dino_safari_progress_v1';

function loadProgress(): SavedProgress {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS;
  try {
    return parseSavedProgress(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_PROGRESS;
  }
}

function saveProgress(progress: SavedProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

const CHOICE_BADGES = [
  { id: 'circle', label: 'Blue Circle', colorClass: 'badge-blue' },
  { id: 'triangle', label: 'Amber Triangle', colorClass: 'badge-amber' },
  { id: 'square', label: 'Emerald Square', colorClass: 'badge-emerald' },
  { id: 'diamond', label: 'Purple Diamond', colorClass: 'badge-purple' },
] as const;

const ShapeBadge: React.FC<{ shape: (typeof CHOICE_BADGES)[number]['id'] }> = ({ shape }) => {
  return (
    <svg className="choice-shape-svg" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
      {shape === 'circle' && <circle cx="16" cy="16" r="11" fill="currentColor" />}
      {shape === 'triangle' && <polygon points="16,4 28,27 4,27" fill="currentColor" />}
      {shape === 'square' && <rect x="5" y="5" width="22" height="22" rx="4" fill="currentColor" />}
      {shape === 'diamond' && <polygon points="16,3 29,16 16,29 3,16" fill="currentColor" />}
    </svg>
  );
};

export const DinoSafariGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<JungleScene | null>(null);
  const audioRef = useRef<AudioEngine | null>(null);

  const [progress, setProgress] = useState<SavedProgress>(DEFAULT_PROGRESS);
  const [hydrated, setHydrated] = useState(false);

  const [phase, setPhase] = useState<ScenePhase>('TITLE');
  const [activeDino, setActiveDino] = useState<Dinosaur | null>(null);
  const [choices, setChoices] = useState<Dinosaur[]>([]);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [dinoMood, setDinoMood] = useState<DinoMood>('idle');
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [isReadingSequence, setIsReadingSequence] = useState(false);
  const [feedbackHint, setFeedbackHint] = useState<string>('');
  const [fieldGuideOpen, setFieldGuideOpen] = useState(false);
  const [streak, setStreak] = useState(0);
  const [isNewDiscovery, setIsNewDiscovery] = useState(false);
  const [clueActive, setClueActive] = useState(false);
  const [encounterCount, setEncounterCount] = useState(0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const biomeIndex = Math.floor(encounterCount / 2) % 4;
  const recentIdsRef = useRef<string[]>([]);
  const pendingEncounterRef = useRef<{ target: Dinosaur; choices: Dinosaur[] } | null>(null);
  const rustlePromiseRef = useRef<Promise<void> | null>(null);
  const encounterGenRef = useRef(0);
  const walkTimerRef = useRef<number | null>(null);
  const introSpeechTimerRef = useRef<number | null>(null);
  const clueTimerRef = useRef<number | null>(null);
  const tapBounceTimerRef = useRef<number | null>(null);

  const stateRef = useRef<{
    phase: ScenePhase;
    activeDino: Dinosaur | null;
    dinoMood: DinoMood;
    paused: boolean;
    biomeIndex: number;
    clueActive: boolean;
  }>({
    phase: 'TITLE',
    activeDino: null,
    dinoMood: 'idle',
    paused: false,
    biomeIndex: 0,
    clueActive: false,
  });

  stateRef.current = {
    phase,
    activeDino,
    dinoMood,
    paused: fieldGuideOpen,
    biomeIndex,
    clueActive,
  };

  // Load saved localStorage progress & initialize audio/speech
  useEffect(() => {
    const loaded = loadProgress();
    setProgress(loaded);
    setPreferredVoiceURI(loaded.voiceURI);
    setHydrated(true);

    const audio = new AudioEngine();
    audio.setMuted(loaded.muted);
    audioRef.current = audio;

    warmSpeechEngine();
    preloadUIAudio();
    setVoices(getEnglishVoices());
    const unsubVoices = subscribeVoicesChanged(() => {
      setVoices(getEnglishVoices());
    });

    return () => {
      unsubVoices();
      stopSpeech();
      audio.stopAmbient();
    };
  }, []);

  // Persist changes to localStorage
  useEffect(() => {
    if (!hydrated) return;
    saveProgress(progress);
    audioRef.current?.setMuted(progress.muted);
    setPreferredVoiceURI(progress.voiceURI);
  }, [progress, hydrated]);

  // Setup JungleCanvas & animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scene = new JungleScene();
    sceneRef.current = scene;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    scene.reducedMotion = motionQuery.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      scene.reducedMotion = e.matches;
    };
    motionQuery.addEventListener('change', onMotionChange);

    scene.onFootstep = (stepIndex) => {
      if (!stateRef.current.paused) {
        audioRef.current?.playFootstep(stepIndex);
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      scene.update(dt, stateRef.current, w, h);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene.render(ctx, w, h, stateRef.current);

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  const readChoicesAloud = useCallback(
    (optionList: Dinosaur[], excludedIds: string[], mutedOverride?: boolean) => {
      const excluded = new Set(excludedIds);
      const items = optionList
        .map((dino, index) => ({ index, id: dino.id, phonetic: dino.phonetic }))
        .filter((item) => !excluded.has(item.id));

      if (items.length === 0) return;

      setIsReadingSequence(true);
      speakChoiceSequence(items, {
        muted: mutedOverride ?? progress.muted,
        onHighlight: (idx) => setSpeakingIndex(idx),
        onDone: () => {
          setSpeakingIndex(null);
          setIsReadingSequence(false);
        },
      });
    },
    [progress.muted]
  );

  const beginRustleAlert = useCallback(() => {
    const next = pickNextEncounter(
      recentIdsRef.current,
      progress.discovered,
      progress.difficulty
    );
    recentIdsRef.current = [...recentIdsRef.current, next.target.id].slice(-10);
    pendingEncounterRef.current = next;
    preloadEncounterAudio(
      next.choices.map((c) => c.id),
      next.target.id
    );
    audioRef.current?.playRustleAlert();
    rustlePromiseRef.current = speakUI('rustle', { muted: progress.muted });
    setPhase('RUSTLE_ALERT');
  }, [progress.discovered, progress.difficulty, progress.muted]);

  // State machine timers for WALKING -> RUSTLE_ALERT -> ENCOUNTER
  useEffect(() => {
    if (fieldGuideOpen) return;

    if (phase === 'WALKING') {
      const walkMs = 3500 + Math.random() * 2000;
      const id = window.setTimeout(() => {
        walkTimerRef.current = null;
        beginRustleAlert();
      }, walkMs);
      walkTimerRef.current = id;
      return () => {
        window.clearTimeout(id);
        if (walkTimerRef.current === id) walkTimerRef.current = null;
      };
    }

    if (phase === 'RUSTLE_ALERT') {
      const id = window.setTimeout(() => {
        const next =
          pendingEncounterRef.current ??
          pickNextEncounter(
            recentIdsRef.current,
            progress.discovered,
            progress.difficulty
          );
        pendingEncounterRef.current = null;
        if (!recentIdsRef.current.includes(next.target.id)) {
          recentIdsRef.current = [...recentIdsRef.current, next.target.id].slice(-10);
        }

        preloadEncounterAudio(
          next.choices.map((c) => c.id),
          next.target.id
        );

        const myGen = ++encounterGenRef.current;
        setActiveDino(next.target);
        setChoices(next.choices);
        setWrongIds([]);
        setDinoMood('idle');
        setFeedbackHint('');
        setClueActive(false);
        setIsNewDiscovery(false);
        setSpeakingIndex(null);
        setEncounterCount((c) => c + 1);
        setPhase('ENCOUNTER');

        const startReadout = () => {
          if (
            encounterGenRef.current === myGen &&
            stateRef.current.phase === 'ENCOUNTER' &&
            !stateRef.current.paused
          ) {
            readChoicesAloud(next.choices, []);
          }
        };

        if (!progress.muted) {
          audioRef.current?.playDinoCall(next.target);
          const rustleWait = rustlePromiseRef.current ?? Promise.resolve();
          void rustleWait.then(() => {
            if (encounterGenRef.current !== myGen) return;
            introSpeechTimerRef.current = window.setTimeout(startReadout, 200);
          });
        } else {
          startReadout();
        }
      }, 800);
      return () => {
        window.clearTimeout(id);
        if (introSpeechTimerRef.current !== null) {
          window.clearTimeout(introSpeechTimerRef.current);
          introSpeechTimerRef.current = null;
        }
      };
    }
  }, [
    phase,
    fieldGuideOpen,
    beginRustleAlert,
    progress.discovered,
    progress.difficulty,
    progress.muted,
    readChoicesAloud,
  ]);

  // Auto-advance timer in FEEDBACK state (~3.5 seconds after speech finishes)
  const feedbackTimerRef = useRef<number | null>(null);
  const clearFeedbackTimer = useCallback(() => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  }, []);

  const advanceToWalking = useCallback(() => {
    encounterGenRef.current++;
    clearFeedbackTimer();
    if (introSpeechTimerRef.current !== null) {
      window.clearTimeout(introSpeechTimerRef.current);
      introSpeechTimerRef.current = null;
    }
    if (clueTimerRef.current !== null) {
      window.clearTimeout(clueTimerRef.current);
      clueTimerRef.current = null;
    }
    stopSpeech();
    setSpeakingIndex(null);
    setIsReadingSequence(false);
    setDinoMood('idle');
    setFeedbackHint('');
    setClueActive(false);
    setPhase('WALKING');
  }, [clearFeedbackTimer]);

  useEffect(() => {
    if (fieldGuideOpen) {
      clearFeedbackTimer();
    }
  }, [fieldGuideOpen, clearFeedbackTimer]);

  const handleStartSafari = useCallback(() => {
    audioRef.current?.unlock();
    audioRef.current?.playTap();
    audioRef.current?.startAmbient();
    warmSpeechEngine();
    preloadUIAudio();
    void speakUI('welcome', { muted: progress.muted });
    setPhase('WALKING');
  }, [progress.muted]);

  const handleToggleDifficulty = useCallback(() => {
    audioRef.current?.playTap();
    setProgress((prev) => ({
      ...prev,
      difficulty: prev.difficulty === 'explorer' ? 'master' : 'explorer',
    }));
  }, []);

  const handleToggleMute = useCallback(() => {
    setProgress((prev) => {
      const nextMuted = !prev.muted;
      if (nextMuted) {
        encounterGenRef.current++;
        stopSpeech();
        setSpeakingIndex(null);
        setIsReadingSequence(false);
      } else {
        audioRef.current?.unlock();
        audioRef.current?.startAmbient();
      }
      return { ...prev, muted: nextMuted };
    });
  }, []);

  const handleSelectChoice = useCallback(
    (choice: Dinosaur) => {
      if (phase !== 'ENCOUNTER' || !activeDino) return;
      if (wrongIds.includes(choice.id)) return;

      // Interruptible input: cancel speech and clear glows immediately
      encounterGenRef.current++;
      if (introSpeechTimerRef.current !== null) {
        window.clearTimeout(introSpeechTimerRef.current);
        introSpeechTimerRef.current = null;
      }
      stopSpeech();
      setSpeakingIndex(null);
      setIsReadingSequence(false);
      setClueActive(false);

      if (choice.id === activeDino.id) {
        // Correct identification!
        const firstTry = wrongIds.length === 0;
        const nextStreak = firstTry ? streak + 1 : 0;
        const brandNew = !progress.discovered.includes(activeDino.id);
        setStreak(nextStreak);
        setIsNewDiscovery(brandNew);

        audioRef.current?.playCorrect();
        if (brandNew) {
          audioRef.current?.playNewDiscoveryFanfare();
        }
        setDinoMood('happy');
        setPhase('FEEDBACK');

        if (canvasRef.current && sceneRef.current) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          sceneRef.current.triggerCelebrationBurst(
            canvasRef.current.width / dpr,
            canvasRef.current.height / dpr
          );
        }

        setProgress((prev) => {
          const discovered = prev.discovered.includes(activeDino.id)
            ? prev.discovered
            : [...prev.discovered, activeDino.id];
          const firstTryIds =
            firstTry && !prev.firstTryIds.includes(activeDino.id)
              ? [...prev.firstTryIds, activeDino.id]
              : prev.firstTryIds;
          return {
            ...prev,
            discovered,
            firstTryIds,
            bestStreak: Math.max(prev.bestStreak, nextStreak),
            encounters: {
              ...prev.encounters,
              [activeDino.id]: (prev.encounters[activeDino.id] || 0) + 1,
            },
          };
        });

        const feedbackGen = encounterGenRef.current;
        void speakCorrectFeedback(
          activeDino.id,
          `Yes! That's ${activeDino.phonetic}! ${activeDino.fact}`,
          {
            muted: progress.muted,
          }
        ).then(() => {
          if (encounterGenRef.current !== feedbackGen) return;
          clearFeedbackTimer();
          feedbackTimerRef.current = window.setTimeout(() => {
            if (!stateRef.current.paused && stateRef.current.phase === 'FEEDBACK') {
              advanceToWalking();
            }
          }, 3500);
        });
      } else {
        // Gentle, encouraging non-punishing feedback
        setStreak(0);
        audioRef.current?.playWrong();
        setDinoMood('shy');
        setWrongIds((prev) => [...prev, choice.id]);
        setFeedbackHint(`Good try! That name was ${choice.name}. Let's look closer!`);

        void speakRetryFeedback({
          muted: progress.muted,
          fallbackText: `Good try! That's ${choice.phonetic}. Let's look closer!`,
          onEnd: () => {
            setDinoMood((curr) => (curr === 'shy' ? 'idle' : curr));
          },
        });
      }
    },
    [
      phase,
      activeDino,
      wrongIds,
      streak,
      progress.discovered,
      progress.muted,
      clearFeedbackTimer,
      advanceToWalking,
    ]
  );

  const handleReplayReadout = useCallback(() => {
    if (phase !== 'ENCOUNTER') return;
    encounterGenRef.current++;
    audioRef.current?.playTap();
    readChoicesAloud(choices, wrongIds);
  }, [phase, choices, wrongIds, readChoicesAloud]);

  const handleClueSpotlight = useCallback(() => {
    if (phase !== 'ENCOUNTER' || !activeDino) return;
    encounterGenRef.current++;
    if (introSpeechTimerRef.current !== null) {
      window.clearTimeout(introSpeechTimerRef.current);
      introSpeechTimerRef.current = null;
    }
    audioRef.current?.playClueChime();
    setClueActive(true);
    setFeedbackHint(`Look for: ${activeDino.clue}`);

    if (clueTimerRef.current !== null) window.clearTimeout(clueTimerRef.current);
    clueTimerRef.current = window.setTimeout(() => setClueActive(false), 3200);

    setSpeakingIndex(null);
    setIsReadingSequence(false);
    void speakText(activeDino.clue, {
      muted: progress.muted,
      onEnd: () => setClueActive(false),
    });
  }, [phase, activeDino, progress.muted]);

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (fieldGuideOpen) return;
      const canvas = canvasRef.current;
      const scene = sceneRef.current;
      if (!canvas || !scene) return;

      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      if (phase === 'WALKING') {
        scene.nudgeWalkBoost();
        audioRef.current?.playTap();
        if (walkTimerRef.current !== null) {
          window.clearTimeout(walkTimerRef.current);
          walkTimerRef.current = window.setTimeout(() => {
            walkTimerRef.current = null;
            if (stateRef.current.phase === 'WALKING' && !stateRef.current.paused) {
              beginRustleAlert();
            }
          }, 650);
        }
        return;
      }

      if (
        (phase === 'ENCOUNTER' || phase === 'FEEDBACK') &&
        activeDino &&
        scene.hitTestDino(px, py, rect.width, rect.height, phase)
      ) {
        scene.triggerSparklePuff(px, py);
        audioRef.current?.playDinoCall(activeDino);
        if (phase === 'ENCOUNTER') {
          setDinoMood('happy');
          if (tapBounceTimerRef.current !== null) {
            window.clearTimeout(tapBounceTimerRef.current);
          }
          tapBounceTimerRef.current = window.setTimeout(() => {
            setDinoMood((curr) => (curr === 'happy' && stateRef.current.phase === 'ENCOUNTER' ? 'idle' : curr));
          }, 950);
        }
      }
    },
    [fieldGuideOpen, phase, activeDino, beginRustleAlert]
  );

  const handleOpenFieldGuide = useCallback(() => {
    encounterGenRef.current++;
    audioRef.current?.playTap();
    if (introSpeechTimerRef.current !== null) {
      window.clearTimeout(introSpeechTimerRef.current);
      introSpeechTimerRef.current = null;
    }
    stopSpeech();
    setSpeakingIndex(null);
    setIsReadingSequence(false);
    setFieldGuideOpen(true);
  }, []);

  const handleResetProgress = useCallback(() => {
    audioRef.current?.playTap();
    setStreak(0);
    setProgress((prev) => ({
      ...DEFAULT_PROGRESS,
      muted: prev.muted,
      difficulty: prev.difficulty,
      voiceURI: prev.voiceURI,
    }));
  }, []);

  const handleVoiceChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      const nextURI = e.target.value;
      setPreferredVoiceURI(nextURI);
      setProgress((prev) => ({ ...prev, voiceURI: nextURI }));
      speakText("G'day explorer! Let's spot some wild dinosaurs!", {
        muted: false,
      });
    },
    []
  );

  // Keyboard shortcuts: 1-4 choices, R replay readout, Space advance/start
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (fieldGuideOpen) return;

      if (e.key >= '1' && e.key <= '4' && phase === 'ENCOUNTER') {
        const idx = Number(e.key) - 1;
        const targetChoice = choices[idx];
        if (targetChoice && !wrongIds.includes(targetChoice.id)) {
          e.preventDefault();
          handleSelectChoice(targetChoice);
        }
        return;
      }

      if ((e.key === 'r' || e.key === 'R') && phase === 'ENCOUNTER') {
        e.preventDefault();
        handleReplayReadout();
        return;
      }

      if ((e.key === 'h' || e.key === 'H') && phase === 'ENCOUNTER') {
        e.preventDefault();
        handleClueSpotlight();
        return;
      }

      if (e.code === 'Space') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'BUTTON' || activeTag === 'A') return;
        if (phase === 'FEEDBACK') {
          e.preventDefault();
          advanceToWalking();
        } else if (phase === 'TITLE') {
          e.preventDefault();
          handleStartSafari();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    fieldGuideOpen,
    phase,
    choices,
    wrongIds,
    handleSelectChoice,
    handleReplayReadout,
    handleClueSpotlight,
    advanceToWalking,
    handleStartSafari,
  ]);

  const activeMeta = activeDino ? GROUP_META[activeDino.group] : null;
  const rank = getExplorerRank(progress.discovered.length);
  const defaultVoice = getDefaultVoice();
  const activeVoiceURI =
    voices.some((v) => v.voiceURI === progress.voiceURI)
      ? progress.voiceURI
      : defaultVoice?.voiceURI || '';

  return (
    <div className="safari-root">
      <canvas
        ref={canvasRef}
        className={`safari-canvas ${
          phase === 'ENCOUNTER' || phase === 'FEEDBACK' || phase === 'WALKING'
            ? 'is-interactive'
            : ''
        }`}
        onPointerDown={handleCanvasPointerDown}
        aria-hidden="true"
      />

      {/* Compact Top HUD Bar */}
      {phase !== 'TITLE' && (
        <header className="top-hud">
          <div className="hud-left">
            <span className="hud-stat-pill" aria-live="polite">
              <span className="hud-stat-dot" aria-hidden="true" />
              {rank.badge} {progress.discovered.length} / {DINOSAURS.length} Found
            </span>
            {streak >= 2 && (
              <span className="hud-streak-pill" aria-label={`Streak of ${streak} in a row`}>
                ⭐ {streak}
              </span>
            )}
          </div>

          <div className="hud-actions">
            <button
              type="button"
              className="hud-btn"
              onClick={handleOpenFieldGuide}
            >
              📖 Field Guide
            </button>

            <button
              type="button"
              className={`hud-btn ${progress.difficulty === 'master' ? 'is-master' : ''}`}
              aria-pressed={progress.difficulty === 'master'}
              onClick={handleToggleDifficulty}
            >
              {progress.difficulty === 'master' ? '🦕 Dino Master' : '🌿 Explorer'}
            </button>

            {voices.length > 0 && (
              <select
                className="hud-voice-select"
                aria-label="Safari guide voice"
                value={activeVoiceURI}
                onChange={handleVoiceChange}
              >
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    🎙️ {formatVoiceLabel(v)}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              className="hud-btn hud-mute-btn"
              aria-pressed={progress.muted}
              aria-label={progress.muted ? 'Unmute sound' : 'Mute sound'}
              onClick={handleToggleMute}
            >
              {progress.muted ? '🔇 Muted' : '🔊 Sound'}
            </button>
          </div>
        </header>
      )}

      <main className="safari-stage">
        {/* TITLE SCREEN */}
        {phase === 'TITLE' && (
          <section className="title-overlay" aria-labelledby="safari-title-heading">
            <div className="title-card">
              <div className="title-badge">Jungle Dinosaur Expedition</div>
              <h1 id="safari-title-heading" className="title-heading">
                Dino Safari
              </h1>
              <p className="title-subtitle">
                Walk the sunlit jungle trail, spot 48 wild dinosaurs, and tap the matching name!
              </p>

              <div className="mode-selector" role="group" aria-label="Choose safari difficulty">
                <button
                  type="button"
                  className={`mode-card ${progress.difficulty === 'explorer' ? 'is-selected' : ''}`}
                  aria-pressed={progress.difficulty === 'explorer'}
                  onClick={() =>
                    setProgress((p) => ({ ...p, difficulty: 'explorer' }))
                  }
                >
                  <span className="mode-card-title">🌿 Explorer Mode</span>
                  <span className="mode-card-desc">
                    Distinct dino shapes from different groups
                  </span>
                </button>

                <button
                  type="button"
                  className={`mode-card ${progress.difficulty === 'master' ? 'is-selected' : ''}`}
                  aria-pressed={progress.difficulty === 'master'}
                  onClick={() =>
                    setProgress((p) => ({ ...p, difficulty: 'master' }))
                  }
                >
                  <span className="mode-card-title">🦕 Dino Master</span>
                  <span className="mode-card-desc">
                    Tricky look-alikes from the same dino family
                  </span>
                </button>
              </div>

              <div className="title-cta-row">
                <button
                  type="button"
                  className="start-safari-btn"
                  onClick={handleStartSafari}
                >
                  START SAFARI
                </button>
              </div>

              <div className="title-footer-row">
                <button
                  type="button"
                  className="hud-btn"
                  onClick={handleOpenFieldGuide}
                >
                  📖 Field Guide ({progress.discovered.length} / {DINOSAURS.length})
                </button>
                <button
                  type="button"
                  className="hud-btn"
                  aria-pressed={progress.muted}
                  onClick={handleToggleMute}
                >
                  {progress.muted ? '🔇 Sound Off' : '🔊 Sound On'}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* WALKING / RUSTLE STATUS BANNER */}
        {(phase === 'WALKING' || phase === 'RUSTLE_ALERT') && (
          <div className="trail-status-wrap" aria-live="polite">
            <div className={`trail-status-pill ${phase === 'RUSTLE_ALERT' ? 'is-alert' : ''}`}>
              {phase === 'RUSTLE_ALERT'
                ? '🌿 Something is moving in the bushes!'
                : '🐾 Exploring the jungle trail...'}
            </div>
          </div>
        )}

        {/* ENCOUNTER 4-BUTTON HUD (BOTTOM 35%) */}
        {phase === 'ENCOUNTER' && activeDino && (
          <section className="encounter-hud" aria-label="Identify the dinosaur">
            <div className="encounter-controls-bar">
              <button
                type="button"
                className={`replay-voice-btn ${isReadingSequence ? 'is-active' : ''}`}
                onClick={handleReplayReadout}
                aria-label="Hear dinosaur names again"
              >
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"
                  />
                </svg>
                <span>Hear Names</span>
              </button>

              <button
                type="button"
                className={`clue-btn ${clueActive ? 'is-active' : ''}`}
                onClick={handleClueSpotlight}
                aria-label="Hear an anatomy clue"
              >
                🔍 Clue
              </button>

              {feedbackHint && (
                <p className="gentle-try-pill" role="status">
                  {feedbackHint}
                </p>
              )}
            </div>

            <div className="choices-grid">
              {choices.map((choice, idx) => {
                const badge = CHOICE_BADGES[idx];
                const isWrong = wrongIds.includes(choice.id);
                const isGlowing = speakingIndex === idx && !isWrong;
                const isLongName = choice.name.length > 16;

                return (
                  <button
                    key={choice.id}
                    type="button"
                    aria-disabled={isWrong}
                    className={`choice-btn ${isGlowing ? 'scanner-glow' : ''} ${
                      isWrong ? 'is-wrong' : ''
                    } ${isLongName ? 'is-long-name' : ''}`}
                    onClick={() => handleSelectChoice(choice)}
                  >
                    <span className={`choice-badge ${badge.colorClass}`} aria-hidden="true">
                      <ShapeBadge shape={badge.id} />
                      {isGlowing && (
                        <span className="soundwave-bars">
                          <i />
                          <i />
                          <i />
                        </span>
                      )}
                    </span>
                    <span className="choice-label">
                      <span className="choice-first-letter">{choice.name.slice(0, 1)}</span>
                      {choice.name.slice(1)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* FEEDBACK CELEBRATION CARD */}
        {phase === 'FEEDBACK' && activeDino && activeMeta && (
          <section className="feedback-hud" aria-live="polite" aria-label="Dinosaur discovered">
            <div className="feedback-card">
              {isNewDiscovery && (
                <div className="new-discovery-pill">✨ New Discovery!</div>
              )}
              <div className="feedback-header">
                <div>
                  <h2 className="feedback-dino-name">{activeDino.name}</h2>
                  <div className="feedback-phonetic">{activeDino.phonetic}</div>
                </div>
                <span
                  className="group-badge"
                  style={{
                    backgroundColor: activeMeta.bg,
                    color: activeMeta.text,
                    borderColor: activeMeta.border,
                  }}
                >
                  {activeMeta.label}
                </span>
              </div>

              <p className="feedback-clue">
                <strong>Look for:</strong> {activeDino.clue}
              </p>
              <p className="feedback-fact">{activeDino.fact}</p>

              <button
                type="button"
                className="keep-walking-btn"
                onClick={advanceToWalking}
              >
                Keep Walking ➔
              </button>
            </div>
          </section>
        )}
      </main>

      <FieldGuideModal
        isOpen={fieldGuideOpen}
        onClose={() => setFieldGuideOpen(false)}
        discoveredIds={progress.discovered}
        firstTryIds={progress.firstTryIds}
        encounters={progress.encounters}
        muted={progress.muted}
        onPlayDinoCall={(dino) => audioRef.current?.playDinoCall(dino)}
        onResetProgress={handleResetProgress}
      />
    </div>
  );
};
