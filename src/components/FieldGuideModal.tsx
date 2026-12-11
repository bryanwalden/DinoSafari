import React, { useEffect, useRef, useState } from 'react';
import { DINOSAURS, GROUP_META, type DinoGroup, type Dinosaur } from '../data/dinosaurs';
import { getExplorerRank } from '../data/safariLogic';
import { drawDinosaur } from './DinoRenderer';
import { DinoStageView } from './DinoStageView';
import { speakCorrectFeedback, stopRoar, stopSpeech } from './SpeechEngine';

interface DinoThumbProps {
  dino: Dinosaur;
  locked: boolean;
  animateHappy?: boolean;
}

const DinoThumb: React.FC<DinoThumbProps> = ({ dino, locked, animateHappy = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          obs.disconnect();
        }
      },
      { rootMargin: '250px' }
    );
    obs.observe(canvas);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!inView && !animateHappy) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = 180;
    const h = 128;
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const renderFrame = (timeSec: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      drawDinosaur(ctx, dino, {
        x: 6,
        y: 4,
        width: w - 12,
        height: h - 8,
        time: timeSec,
        mood: animateHappy ? 'happy' : 'idle',
        silhouetteOnly: locked,
        rimLight: !locked,
        reducedMotion: !animateHappy,
      });
    };

    if (!animateHappy || locked) {
      renderFrame(0.4);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      renderFrame((now - start) / 1000);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [dino, locked, animateHappy, inView]);

  return (
    <canvas
      ref={canvasRef}
      className="guide-thumb-canvas"
      width={180}
      height={128}
      aria-hidden="true"
    />
  );
};

interface FieldGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  discoveredIds: string[];
  firstTryIds: string[];
  encounters: Record<string, number>;
  muted: boolean;
  onPlayDinoCall?: (dino: Dinosaur) => void;
  onFeedSound?: () => void;
  onRoarSound?: (dino: Dinosaur) => void;
  onStartDance?: () => void;
  onStopDance?: () => void;
  onResetProgress?: () => void;
}

type StatusFilter = 'all' | 'found' | 'missing';

const GROUP_FILTERS: Array<{ id: 'all' | DinoGroup; label: string }> = [
  { id: 'all', label: 'All Groups' },
  { id: 'carnivore', label: 'Carnivores' },
  { id: 'sauropod', label: 'Sauropods' },
  { id: 'ceratopsian', label: 'Ceratopsians' },
  { id: 'armored', label: 'Armored' },
  { id: 'hadrosaur', label: 'Hadrosaurs' },
  { id: 'bizarre', label: 'Bizarre' },
];

export const FieldGuideModal: React.FC<FieldGuideModalProps> = ({
  isOpen,
  onClose,
  discoveredIds,
  firstTryIds,
  encounters,
  muted,
  onPlayDinoCall,
  onFeedSound,
  onRoarSound,
  onStartDance,
  onStopDance,
  onResetProgress,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [filter, setFilter] = useState<'all' | DinoGroup>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [selectedDino, setSelectedDino] = useState<Dinosaur | null>(null);

  // Auto-cancel 2-step reset prompt after 5 seconds
  useEffect(() => {
    if (!confirmReset) return;
    const id = window.setTimeout(() => setConfirmReset(false), 5000);
    return () => window.clearTimeout(id);
  }, [confirmReset]);

  // Sync open state with native <dialog>.showModal()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      stopSpeech();
      stopRoar();
      onStopDance?.();
      setSpeakingId(null);
      setSelectedDino(null);
      dialog.close();
    }
  }, [isOpen, onStopDance]);

  // Listen for native close event (Esc, backdrop click, close button)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      stopSpeech();
      stopRoar();
      onStopDance?.();
      setSpeakingId(null);
      setSelectedDino(null);
      onClose();
    };

    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('close', handleClose);
    };
  }, [onClose, onStopDance]);

  // Safari fallback for closedby="any" light dismiss
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const discoveredSet = new Set(discoveredIds);
  const firstTrySet = new Set(firstTryIds);
  const rank = getExplorerRank(discoveredIds.length);

  const filteredDinos = DINOSAURS.filter((d) => {
    if (filter !== 'all' && d.group !== filter) return false;
    const isFound = discoveredSet.has(d.id);
    if (statusFilter === 'found' && !isFound) return false;
    if (statusFilter === 'missing' && isFound) return false;
    return true;
  });

  const handleSpeakDino = (dino: Dinosaur) => {
    if (speakingId === dino.id) {
      stopSpeech();
      stopRoar();
      setSpeakingId(null);
      return;
    }

    onPlayDinoCall?.(dino);
    void speakCorrectFeedback(dino.id, `${dino.phonetic}! ${dino.fact}`, {
      muted,
      onStart: () => setSpeakingId(dino.id),
      onEnd: () => setSpeakingId((prev) => (prev === dino.id ? null : prev)),
    });
  };

  const openStage = (dino: Dinosaur) => {
    stopSpeech();
    stopRoar();
    setSpeakingId(null);
    setSelectedDino(dino);
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={selectedDino ? undefined : 'field-guide-title'}
      aria-label={selectedDino ? `${selectedDino.name} Interactive Stage` : undefined}
      className="field-guide-dialog"
    >
      {selectedDino ? (
        <DinoStageView
          dino={selectedDino}
          seenCount={encounters[selectedDino.id] || 0}
          isFirstTry={firstTrySet.has(selectedDino.id)}
          muted={muted}
          onBack={() => {
            stopSpeech();
            stopRoar();
            onStopDance?.();
            setSelectedDino(null);
          }}
          onClose={() => dialogRef.current?.close()}
          onFeedSound={onFeedSound}
          onRoarSound={onRoarSound}
          onStartDance={onStartDance}
          onStopDance={onStopDance}
        />
      ) : (
        <div className="field-guide-shell">
        <div className="field-guide-header">
          <div className="field-guide-title-row">
            <h1 id="field-guide-title" className="field-guide-title">
              Dino Field Guide
            </h1>
            <span className="field-guide-count">
              {discoveredIds.length} / {DINOSAURS.length} Found
            </span>
          </div>
          <button
            type="button"
            className="guide-close-btn"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close Field Guide"
          >
            ✕ Close
          </button>
        </div>

        <div className="guide-rank-banner">
          <div className="guide-rank-info">
            <span className="guide-rank-badge" aria-hidden="true">{rank.badge}</span>
            <div>
              <div className="guide-rank-title">{rank.title}</div>
              <div className="guide-rank-sub">
                {discoveredIds.length >= DINOSAURS.length
                  ? 'Every dinosaur discovered!'
                  : `Next rank at ${rank.nextMilestone} dinosaurs`}
              </div>
            </div>
          </div>
          <div className="guide-progress-track" aria-label={`${rank.progressPct}% discovered`}>
            <div
              className="guide-progress-fill"
              style={{ width: `${rank.progressPct}%` }}
            />
          </div>
        </div>

        <div className="field-guide-filters">
          <div className="filter-group" role="group" aria-label="Filter by discovery status">
            {(['all', 'found', 'missing'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`filter-pill is-status-pill ${statusFilter === st ? 'is-active' : ''}`}
                aria-pressed={statusFilter === st}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'all'
                  ? `All (${DINOSAURS.length})`
                  : st === 'found'
                  ? `Found (${discoveredIds.length})`
                  : `Missing (${DINOSAURS.length - discoveredIds.length})`}
              </button>
            ))}
          </div>

          <div className="filter-group" role="group" aria-label="Filter dinosaurs by group">
            {GROUP_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`filter-pill ${filter === f.id ? 'is-active' : ''}`}
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field-guide-scroll">
          <div className="field-guide-grid">
            {filteredDinos.length === 0 && (
              <p className="guide-empty-state">
                No dinosaurs match this filter yet. Keep exploring the trail!
              </p>
            )}
            {filteredDinos.map((dino) => {
            const isFound = discoveredSet.has(dino.id);
            const isFirstTry = firstTrySet.has(dino.id);
            const meta = GROUP_META[dino.group];
            const seenCount = encounters[dino.id] || 0;
            const isSpeaking = speakingId === dino.id;

            return (
              <article
                key={dino.id}
                className={`guide-card ${isFound ? 'is-unlocked' : 'is-locked'}`}
                onClick={isFound ? () => openStage(dino) : undefined}
              >
                <div className="guide-card-art">
                  {isFound ? (
                    <button
                      type="button"
                      className="guide-art-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        openStage(dino);
                      }}
                      aria-label={`Open ${dino.name} interactive stage`}
                    >
                      <DinoThumb dino={dino} locked={false} animateHappy={isSpeaking} />
                    </button>
                  ) : (
                    <DinoThumb dino={dino} locked={true} />
                  )}

                  {isFound && isFirstTry && (
                    <span className="guide-star-pill" title="Identified on first try">
                      ★
                    </span>
                  )}
                  {isFound && seenCount > 0 && (
                    <span className="guide-seen-pill" title={`Spotted ${seenCount} times`}>
                      ×{seenCount}
                    </span>
                  )}
                </div>

                {isFound ? (
                  <div className="guide-card-body">
                    <div className="guide-card-top">
                      <h2
                        className={`guide-dino-name ${
                          dino.name.length >= 18 ? 'is-long-name' : ''
                        }`}
                      >
                        {dino.name}
                      </h2>
                      <button
                        type="button"
                        className={`guide-speak-btn ${isSpeaking ? 'is-speaking' : ''}`}
                        aria-label={`Hear ${dino.name} and fun fact`}
                        aria-pressed={isSpeaking}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSpeakDino(dino);
                        }}
                      >
                        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                          <path
                            fill="currentColor"
                            d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"
                          />
                        </svg>
                      </button>
                    </div>
                    <div className="guide-dino-phonetic">{dino.phonetic}</div>
                    <span
                      className="group-badge"
                      style={{
                        backgroundColor: meta.bg,
                        color: meta.text,
                        borderColor: meta.border,
                      }}
                    >
                      {meta.label}
                    </span>
                    <p className="guide-dino-clue">{dino.clue}</p>
                  </div>
                ) : (
                  <div className="guide-card-body is-locked-body">
                    <h2 className="guide-dino-name is-mystery">???</h2>
                    <span className="group-badge is-mystery-badge">Undiscovered</span>
                    <p className="guide-dino-clue">Keep walking the jungle trail to spot this dino!</p>
                  </div>
                )}
              </article>
            );
          })}
          </div>
        </div>

        {onResetProgress && discoveredIds.length > 0 && (
          <div className="field-guide-footer">
            {!confirmReset ? (
              <button
                type="button"
                className="guide-reset-btn"
                onClick={() => setConfirmReset(true)}
              >
                Reset Safari Progress
              </button>
            ) : (
              <div className="guide-reset-confirm">
                <span className="guide-reset-warn">Clear all discovered dinosaurs?</span>
                <button
                  type="button"
                  className="guide-reset-confirm-btn"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  className="guide-reset-cancel-btn"
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
        </div>
      )}
    </dialog>
  );
};
