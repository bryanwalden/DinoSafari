// Module-level utterance & audio refs prevent Chromium garbage-collection stalls
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeAudio: HTMLAudioElement | null = null;
let currentRunId = 0;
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
};

export type UIClipName = 'welcome' | 'rustle' | 'retry_1' | 'retry_2' | 'retry_3';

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
  const clips: UIClipName[] = ['welcome', 'rustle', 'retry_1', 'retry_2', 'retry_3'];
  for (const name of clips) {
    const audio = getOrCreateAudio(`${AUDIO_BASE}/ui/${name}.mp3`);
    audio?.load();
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

    const fallbackToTTS = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (runId !== currentRunId) {
        resolve();
        return;
      }
      void speakFallbackUtterance(fallbackText, runId, started ? undefined : onStart, onEnd, watchdogMs).then(resolve);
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
    audio.onerror = fallbackToTTS;

    addTimer(() => {
      if (!settled) {
        finishSuccess();
      }
    }, watchdogMs);

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(fallbackToTTS);
      }
    } catch {
      fallbackToTTS();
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
