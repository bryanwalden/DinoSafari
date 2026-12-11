import type { Dinosaur } from '../data/dinosaurs';

// Module-level utterance & audio refs prevent Chromium garbage-collection stalls
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeAudio: HTMLAudioElement | null = null;
let activeRoarAudio: HTMLAudioElement | null = null;
let currentRunId = 0;
let roarRunId = 0;
let pendingTimers: number[] = [];
let cachedDefaultVoice: SpeechSynthesisVoice | null = null;
let preferredVoiceURI = '';
const voiceListeners = new Set<() => void>();
let voicesListenerAttached = false;
const audioCache = new Map<string, HTMLAudioElement>();
let retryCycleIndex = 0;

const AUDIO_BASE = '/audio/dino-safari';

const UI_FALLBACK_LINES: Record<UIClipName, string> = {
  welcome: "g'day explorer! keep your eyes peeled on the jungle trail!",
  rustle: "hold up! something's moving in the bushes!",
  retry_1: 'good try, mate! have another close look!',
  retry_2: 'not quite that one! check out its head and tail!',
  retry_3: 'close! listen to the choices again and give it another crack!',
  wrong_prefix: "good try, mate! that one's",
  wrong_suffix: 'have another close look!',
  rank_up: 'ripper job, explorer! you just reached a brand new safari rank!',
};

export type UIClipName =
  | 'welcome'
  | 'rustle'
  | 'retry_1'
  | 'retry_2'
  | 'retry_3'
  | 'wrong_prefix'
  | 'wrong_suffix'
  | 'rank_up';

function clearTimers(): void {
  if (typeof window === 'undefined') return;
  for (const id of pendingTimers) {
    window.clearTimeout(id);
  }
  pendingTimers = [];
}

function addTimer(fn: () => void, ms: number): void {
  if (typeof window === 'undefined') return;
  const id = window.setTimeout(fn, ms);
  pendingTimers.push(id);
}

export function scoreVoice(v: SpeechSynthesisVoice): number {
  let score = 0;
  const lang = v.lang.toLowerCase();
  const name = v.name.toLowerCase();

  if (lang === 'en-au' || lang === 'en_au' || name.includes('australia')) {
    score += 200;
  } else if (lang.startsWith('en-gb') || lang.startsWith('en-nz')) {
    score += 25;
  }

  if (/natural|neural|online/i.test(v.name)) {
    score += 90;
  }

  if (/\b(william|liam|james|lee|gordon|russell)\b/i.test(v.name)) {
    score += 120;
  } else if (
    /\b(george|daniel|ryan|thomas|oliver|david|mark|guy|christopher|eric|andrew)\b/i.test(v.name)
  ) {
    score += 45;
  }

  if (
    /\b(natasha|karen|catherine|hayley|zira|aria|jenny|samantha|hazel|susan|libby|sonia|victoria)\b/i.test(
      v.name
    )
  ) {
    score -= 60;
  }

  return score;
}

export function getEnglishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const all = window.speechSynthesis.getVoices();
  const english = all.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const list = english.length > 0 ? english : all;
  return [...list].sort((a, b) => scoreVoice(b) - scoreVoice(a));
}

export function getDefaultVoice(): SpeechSynthesisVoice | null {
  if (cachedDefaultVoice) return cachedDefaultVoice;
  const sorted = getEnglishVoices();
  cachedDefaultVoice = sorted[0] ?? null;
  return cachedDefaultVoice;
}

export function setPreferredVoiceURI(uri: string): void {
  preferredVoiceURI = uri;
}

function resolveActiveVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  if (preferredVoiceURI) {
    const match = window.speechSynthesis
      .getVoices()
      .find((v) => v.voiceURI === preferredVoiceURI);
    if (match) return match;
  }
  return getDefaultVoice();
}

function ensureVoicesListener(): void {
  if (
    voicesListenerAttached ||
    typeof window === 'undefined' ||
    !('speechSynthesis' in window)
  ) {
    return;
  }
  voicesListenerAttached = true;
  const handleVoicesChanged = () => {
    cachedDefaultVoice = null;
    getDefaultVoice();
    for (const listener of voiceListeners) {
      listener();
    }
  };
  const synth = window.speechSynthesis;
  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', handleVoicesChanged);
  } else {
    (synth as SpeechSynthesis).onvoiceschanged = handleVoicesChanged;
  }
}

export function subscribeVoicesChanged(listener: () => void): () => void {
  ensureVoicesListener();
  voiceListeners.add(listener);
  return () => {
    voiceListeners.delete(listener);
  };
}

export function warmSpeechEngine(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  ensureVoicesListener();
  getDefaultVoice();
}

export function stopSpeech(): void {
  currentRunId++;
  clearTimers();
  if (activeAudio) {
    try {
      activeAudio.onplay = null;
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore media reset quirks
    }
    activeAudio = null;
  }
  activeUtterance = null;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech cancel quirks
    }
  }
}

export const cancelSpeech = stopSpeech;

function getOrCreateAudio(url: string): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  let audio = audioCache.get(url);
  if (!audio) {
    audio = new Audio(url);
    audio.preload = 'auto';
    audioCache.set(url, audio);
  }
  return audio;
}

export function preloadUIAudio(): void {
  if (typeof Audio === 'undefined') return;
  const clips: UIClipName[] = [
    'welcome',
    'rustle',
    'retry_1',
    'retry_2',
    'retry_3',
    'wrong_prefix',
    'wrong_suffix',
    'rank_up',
  ];
  for (const name of clips) {
    const audio = getOrCreateAudio(`${AUDIO_BASE}/ui/${name}.mp3`);
    audio?.load();
  }
}

export const ROAR_CLIP_IDS = [
  'roar_apex',
  'roar_raptor',
  'roar_sauropod',
  'roar_ceratopsian',
  'roar_armored',
  'roar_hadrosaur',
  'roar_bizarre',
  'roar_tiny',
] as const;

export type RoarClipId = (typeof ROAR_CLIP_IDS)[number];

const TINY_ROAR_IDS = new Set([
  'compsognathus',
  'microceratus',
  'yi',
  'eoraptor',
  'epidexipteryx',
  'pegomastax',
  'archaeopteryx',
  'microraptor',
  'sinosauropteryx',
  'micropachycephalosaurus',
  'hypsilophodon',
  'incisivosaurus',
  'minmi',
  'psittacosaurus',
]);

const RAPTOR_ROAR_IDS = new Set([
  'velociraptor',
  'deinonychus',
  'utahraptor',
  'dromaeosaurus',
  'dilophosaurus',
  'coelophysis',
  'troodon',
  'herrerasaurus',
  'monolophosaurus',
  'ornithomimus',
  'struthiomimus',
  'irritator',
  'sinraptor',
]);

export function getRoarClipForSpecies(species: Dinosaur): string {
  let clipId: RoarClipId;
  if (TINY_ROAR_IDS.has(species.id) || species.visualConfig.scale <= 0.67) {
    clipId = 'roar_tiny';
  } else if (species.group === 'carnivore') {
    clipId = RAPTOR_ROAR_IDS.has(species.id) ? 'roar_raptor' : 'roar_apex';
  } else if (species.group === 'sauropod') {
    clipId = 'roar_sauropod';
  } else if (species.group === 'ceratopsian') {
    clipId = 'roar_ceratopsian';
  } else if (species.group === 'armored') {
    clipId = 'roar_armored';
  } else if (species.group === 'hadrosaur') {
    clipId = 'roar_hadrosaur';
  } else {
    clipId = 'roar_bizarre';
  }
  return `${AUDIO_BASE}/roars/${clipId}.mp3`;
}

export function preloadAllRoarAudio(): void {
  if (typeof Audio === 'undefined') return;
  for (const id of ROAR_CLIP_IDS) {
    const audio = getOrCreateAudio(`${AUDIO_BASE}/roars/${id}.mp3`);
    audio?.load();
  }
}

export function preloadSpeciesRoar(species: Dinosaur): void {
  if (typeof Audio === 'undefined') return;
  const audio = getOrCreateAudio(getRoarClipForSpecies(species));
  audio?.load();
}

export function stopRoar(): void {
  roarRunId++;
  if (activeRoarAudio) {
    try {
      activeRoarAudio.onended = null;
      activeRoarAudio.onerror = null;
      activeRoarAudio.pause();
      activeRoarAudio.currentTime = 0;
    } catch {
      // Ignore media reset quirks
    }
    activeRoarAudio = null;
  }
}

export function playRoarClip(
  species: Dinosaur,
  options: {
    muted: boolean;
    volume?: number;
    onFallback?: () => void;
  }
): void {
  const { muted, volume = 0.95, onFallback } = options;
  if (muted) return;

  stopRoar();
  const myRoarRun = roarRunId;
  const url = getRoarClipForSpecies(species);
  const audio = getOrCreateAudio(url);

  if (!audio) {
    onFallback?.();
    return;
  }

  let handled = false;
  const triggerFallback = (err: unknown) => {
    if (handled || myRoarRun !== roarRunId) return;
    handled = true;
    audio.onended = null;
    audio.onerror = null;
    if (activeRoarAudio === audio) {
      activeRoarAudio = null;
    }
    console.warn('[DinoSafari Roar Fallback]', url, err);
    onFallback?.();
  };

  try {
    audio.pause();
    audio.currentTime = 0;
  } catch {
    // Ignore reset errors on unloaded audio
  }

  // Slight organic playback-rate variation per roar without pitch preservation
  const extendedAudio = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  extendedAudio.preservesPitch = false;
  extendedAudio.mozPreservesPitch = false;
  extendedAudio.webkitPreservesPitch = false;
  audio.playbackRate = 0.94 + Math.random() * 0.12;
  audio.volume = Math.max(0, Math.min(1, volume));

  activeRoarAudio = audio;
  audio.onended = () => {
    if (activeRoarAudio === audio) {
      activeRoarAudio = null;
    }
  };
  audio.onerror = () => {
    triggerFallback(audio.error || new Error('Audio element error'));
  };

  try {
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err: unknown) => {
        if (myRoarRun !== roarRunId) return;
        const errName =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name: unknown }).name)
            : '';
        if (errName === 'AbortError') return;
        triggerFallback(err);
      });
    }
  } catch (err) {
    triggerFallback(err);
  }
}

export function preloadEncounterAudio(choiceIds: string[], targetId: string): void {
  if (typeof Audio === 'undefined') return;
  for (const id of choiceIds) {
    const nameAudio = getOrCreateAudio(`${AUDIO_BASE}/names/${id}.mp3`);
    nameAudio?.load();
  }
  if (targetId) {
    const factAudio = getOrCreateAudio(`${AUDIO_BASE}/facts/${targetId}.mp3`);
    factAudio?.load();
    const clueAudio = getOrCreateAudio(`${AUDIO_BASE}/clues/${targetId}.mp3`);
    clueAudio?.load();
  }
}

function speakFallbackUtterance(
  text: string,
  runId: number,
  onStart?: () => void,
  onEnd?: () => void,
  watchdogMs = 9000
): Promise<void> {
  return new Promise((resolve) => {
    const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;
    if (!hasSpeech || runId !== currentRunId) {
      onStart?.();
      addTimer(() => {
        if (runId === currentRunId) onEnd?.();
        resolve();
      }, 650);
      return;
    }

    const sanitizedText = formatSentenceForTTS(text);
    const utt = new SpeechSynthesisUtterance(sanitizedText);
    activeUtterance = utt;
    const voice = resolveActiveVoice();
    if (voice) utt.voice = voice;
    utt.lang = voice?.lang || 'en-AU';
    utt.rate = 0.96;
    utt.pitch = 0.92;
    utt.volume = 1;

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      activeUtterance = null;
      if (runId === currentRunId) onEnd?.();
      resolve();
    };

    utt.onstart = () => {
      if (runId === currentRunId) onStart?.();
    };
    utt.onend = done;
    utt.onerror = done;

    addTimer(done, watchdogMs);
    try {
      window.speechSynthesis.speak(utt);
    } catch {
      done();
    }
  });
}

function playAudioClip(
  relPath: string,
  fallbackText: string,
  runId: number,
  options: {
    onStart?: () => void;
    onEnd?: () => void;
    watchdogMs?: number;
  } = {}
): Promise<void> {
  const { onStart, onEnd, watchdogMs = 12000 } = options;
  const url = `${AUDIO_BASE}/${relPath}`;
  const audio = getOrCreateAudio(url);

  if (!audio) {
    return speakFallbackUtterance(fallbackText, runId, onStart, onEnd, watchdogMs);
  }

  return new Promise((resolve) => {
    let settled = false;
    let started = false;

    const cleanup = () => {
      audio.onplay = null;
      audio.onended = null;
      audio.onerror = null;
      if (activeAudio === audio) {
        activeAudio = null;
      }
    };

    const finishSuccess = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (runId === currentRunId) {
        onEnd?.();
      }
      resolve();
    };

    const finishAborted = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const fallbackToTTS = (reason: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (runId !== currentRunId) {
        resolve();
        return;
      }
      console.warn('[DinoSafari Audio Fallback]', url, reason);
      void speakFallbackUtterance(
        fallbackText,
        runId,
        started ? undefined : onStart,
        onEnd,
        watchdogMs
      ).then(resolve);
    };

    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore reset errors on unloaded elements
    }

    activeAudio = audio;

    audio.onplay = () => {
      if (settled || runId !== currentRunId) return;
      started = true;
      onStart?.();
    };
    audio.onended = finishSuccess;
    audio.onerror = () => {
      if (runId !== currentRunId) {
        finishAborted();
        return;
      }
      fallbackToTTS(audio.error || 'media error');
    };

    addTimer(() => {
      if (!settled) {
        finishSuccess();
      }
    }, watchdogMs);

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          const isAbort =
            err instanceof Error && err.name === 'AbortError';
          if (isAbort || runId !== currentRunId) {
            finishAborted();
            return;
          }
          fallbackToTTS(err);
        });
      }
    } catch (err) {
      if (runId !== currentRunId) {
        finishAborted();
      } else {
        fallbackToTTS(err);
      }
    }
  });
}

function formatPhoneticForTTS(text: string): string {
  return text
    .toLowerCase()
    .replace(/-/g, ' ')
    .replace(/[^a-z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatSentenceForTTS(text: string): string {
  return text
    .toLowerCase()
    .replace(/-/g, ' ')
    .replace(/[^a-z0-9\s.,!']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ChoiceReadoutItem {
  index: number;
  id: string;
  phonetic: string;
}

export function speakChoiceSequence(
  items: ChoiceReadoutItem[],
  options: {
    muted: boolean;
    onHighlight: (index: number | null) => void;
    onDone?: () => void;
  }
): void {
  stopSpeech();
  const runId = currentRunId;
  const { muted, onHighlight, onDone } = options;

  if (items.length === 0) {
    onHighlight(null);
    onDone?.();
    return;
  }

  // Muted fallback: deterministic 650ms sequential glow sweep per button
  if (muted) {
    const step = (pos: number) => {
      if (runId !== currentRunId) return;
      if (pos >= items.length) {
        onHighlight(null);
        onDone?.();
        return;
      }
      const item = items[pos];
      onHighlight(item.index);
      addTimer(() => {
        if (runId !== currentRunId) return;
        onHighlight(null);
        addTimer(() => step(pos + 1), 180);
      }, 650);
    };
    addTimer(() => step(0), 100);
    return;
  }

  const playNext = (pos: number) => {
    if (runId !== currentRunId) return;
    if (pos >= items.length) {
      onHighlight(null);
      onDone?.();
      return;
    }

    const item = items[pos];
    const spokenPhonetic = formatPhoneticForTTS(item.phonetic);
    const fallbackLine = `${item.index + 1}, ${spokenPhonetic}`;

    void playAudioClip(`names/${item.id}.mp3`, fallbackLine, runId, {
      watchdogMs: 5500,
      onStart: () => {
        if (runId === currentRunId) {
          onHighlight(item.index);
        }
      },
      onEnd: () => {
        if (runId !== currentRunId) return;
        onHighlight(null);
        addTimer(() => playNext(pos + 1), 180);
      },
    });
  };

  addTimer(() => playNext(0), 100);
}

export function speakCorrectFeedback(
  speciesId: string,
  fallbackText: string,
  options: {
    muted: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }
): Promise<void> {
  stopSpeech();
  const runId = currentRunId;
  const { muted, onStart, onEnd } = options;

  if (muted) {
    onStart?.();
    return new Promise((resolve) => {
      addTimer(() => {
        if (runId === currentRunId) onEnd?.();
        resolve();
      }, 1200);
    });
  }

  return playAudioClip(`facts/${speciesId}.mp3`, fallbackText, runId, {
    onStart,
    onEnd,
    watchdogMs: 14000,
  });
}

export function speakUI(
  clipName: UIClipName,
  options: {
    muted: boolean;
    fallbackText?: string;
    onStart?: () => void;
    onEnd?: () => void;
  }
): Promise<void> {
  stopSpeech();
  const runId = currentRunId;
  const { muted, fallbackText, onStart, onEnd } = options;

  if (muted) {
    onStart?.();
    return new Promise((resolve) => {
      addTimer(() => {
        if (runId === currentRunId) onEnd?.();
        resolve();
      }, 650);
    });
  }

  return playAudioClip(
    `ui/${clipName}.mp3`,
    fallbackText || UI_FALLBACK_LINES[clipName],
    runId,
    {
      onStart,
      onEnd,
      watchdogMs: 7000,
    }
  );
}

export function speakRetryFeedback(options: {
  muted: boolean;
  fallbackText?: string;
  onStart?: () => void;
  onEnd?: () => void;
}): Promise<void> {
  const retryClips: UIClipName[] = ['retry_1', 'retry_2', 'retry_3'];
  const clip = retryClips[retryCycleIndex % retryClips.length];
  retryCycleIndex++;
  return speakUI(clip, options);
}

export interface QueuedAudioItem {
  relPath: string;
  fallbackText: string;
  gapAfterMs?: number;
  watchdogMs?: number;
}

function playAudioSequence(
  items: QueuedAudioItem[],
  runId: number,
  options: {
    onStart?: () => void;
    onEnd?: () => void;
  }
): Promise<void> {
  const { onStart, onEnd } = options;
  if (items.length === 0) {
    if (runId === currentRunId) onEnd?.();
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let startedNotified = false;

    const runStep = (idx: number) => {
      if (runId !== currentRunId) {
        resolve();
        return;
      }
      if (idx >= items.length) {
        onEnd?.();
        resolve();
        return;
      }

      const item = items[idx];
      void playAudioClip(item.relPath, item.fallbackText, runId, {
        watchdogMs: item.watchdogMs ?? 7000,
        onStart: () => {
          if (!startedNotified && runId === currentRunId) {
            startedNotified = true;
            onStart?.();
          }
        },
        onEnd: () => {
          if (runId !== currentRunId) {
            resolve();
            return;
          }
          const gap = item.gapAfterMs ?? 60;
          if (gap > 0 && idx < items.length - 1) {
            addTimer(() => runStep(idx + 1), gap);
          } else {
            runStep(idx + 1);
          }
        },
      });
    };

    runStep(0);
  });
}

export function speakWrongGuessFeedback(
  wrongOptionId: string,
  wrongPhonetic: string,
  options: {
    muted: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }
): Promise<void> {
  stopSpeech();
  const runId = currentRunId;
  const { muted, onStart, onEnd } = options;

  if (muted) {
    onStart?.();
    return new Promise((resolve) => {
      addTimer(() => {
        if (runId === currentRunId) onEnd?.();
        resolve();
      }, 950);
    });
  }

  return playAudioSequence(
    [
      {
        relPath: 'ui/wrong_prefix.mp3',
        fallbackText: UI_FALLBACK_LINES.wrong_prefix,
        gapAfterMs: 40,
      },
      {
        relPath: `names/${wrongOptionId}.mp3`,
        fallbackText: formatPhoneticForTTS(wrongPhonetic),
        gapAfterMs: 60,
      },
      {
        relPath: 'ui/wrong_suffix.mp3',
        fallbackText: UI_FALLBACK_LINES.wrong_suffix,
        gapAfterMs: 0,
      },
    ],
    runId,
    { onStart, onEnd }
  );
}

export function speakClueFeedback(
  speciesId: string,
  fallbackText: string,
  options: {
    muted: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }
): Promise<void> {
  stopSpeech();
  const runId = currentRunId;
  const { muted, onStart, onEnd } = options;

  if (muted) {
    onStart?.();
    return new Promise((resolve) => {
      addTimer(() => {
        if (runId === currentRunId) onEnd?.();
        resolve();
      }, 1400);
    });
  }

  return playAudioClip(`clues/${speciesId}.mp3`, fallbackText, runId, {
    onStart,
    onEnd,
    watchdogMs: 11000,
  });
}

export function speakText(
  text: string,
  options: {
    muted: boolean;
    onStart?: () => void;
    onEnd?: () => void;
  }
): Promise<void> {
  stopSpeech();
  const runId = currentRunId;
  const { muted, onStart, onEnd } = options;

  if (muted) {
    onStart?.();
    return new Promise((resolve) => {
      addTimer(() => {
        if (runId === currentRunId) onEnd?.();
        resolve();
      }, 1200);
    });
  }

  return speakFallbackUtterance(text, runId, onStart, onEnd, 9000);
}
