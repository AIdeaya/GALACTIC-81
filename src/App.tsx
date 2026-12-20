import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Coins, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { GalacticEngine } from './game/engine';
import { EngineSnapshot } from './game/types';

const INITIAL_SNAPSHOT: EngineSnapshot = {
  mode: 'ATTRACT_TITLE',
  score: 0,
  highScore: 0,
  stage: 1,
  lives: 3,
  credits: 0,
  dual: false,
  muted: false,
  isChallenge: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GalacticEngine | null>(null);
  const [snap, setSnap] = useState<EngineSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GalacticEngine(canvas, (next) => {
      setSnap(next);
    });
    engineRef.current = engine;
    engine.start();

    const heldKeys = new Set<string>();
    const isShiftKey = (e: KeyboardEvent) =>
      e.code === 'ShiftRight' ||
      e.code === 'ShiftLeft' ||
      e.key === 'Shift' ||
      e.keyCode === 16 ||
      e.which === 16;

    const resolveActionKey = (e: KeyboardEvent): string | null => {
      if (isShiftKey(e)) return 'ShiftFire';
      if (
        e.code === 'ArrowLeft' ||
        e.code === 'KeyA' ||
        e.code === 'ArrowRight' ||
        e.code === 'KeyD' ||
        e.code === 'Space' ||
        e.code === 'KeyZ'
      ) {
        return e.code;
      }
      if (e.key === ' ') return 'Space';
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') return 'ArrowLeft';
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') return 'ArrowRight';
      if (e.key === 'z' || e.key === 'Z') return 'KeyZ';
      return null;
    };

    const syncHeldInputs = () => {
      engine.setInput({
        left: heldKeys.has('ArrowLeft') || heldKeys.has('KeyA'),
        right: heldKeys.has('ArrowRight') || heldKeys.has('KeyD'),
        fire:
          heldKeys.has('Space') ||
          heldKeys.has('KeyZ') ||
          heldKeys.has('ShiftFire'),
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        ['ArrowLeft', 'ArrowRight', 'Space', 'Enter'].includes(e.code) ||
        e.key === ' ' ||
        isShiftKey(e)
      ) {
        e.preventDefault();
      }
      if (e.repeat && (e.code === 'KeyC' || e.code === 'Enter' || e.code === 'KeyP' || e.code === 'KeyM')) {
        return;
      }

      const actionKey = resolveActionKey(e);
      if (actionKey) {
        heldKeys.add(actionKey);
        syncHeldInputs();
      }
      if (e.code === 'KeyC') engine.insertCoin();
      if (e.code === 'Enter') engine.startGame();
      if (e.code === 'KeyP') engine.togglePause();
      if (e.code === 'KeyM') engine.toggleMute();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      let changed = false;
      const actionKey = resolveActionKey(e);
      if (actionKey && heldKeys.delete(actionKey)) changed = true;
      if (!e.shiftKey && heldKeys.delete('ShiftFire')) changed = true;
      if (changed) syncHeldInputs();
    };

    const onBlur = () => {
      heldKeys.clear();
      engine.setInput({ left: false, right: false, fire: false });
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);

    // Focus canvas automatically so iframe receives keyboard events immediately
    canvas.focus({ preventScroll: true });

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const bindHold = (key: 'left' | 'right' | 'fire') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      engineRef.current?.setInput({ [key]: true });
    },
    onPointerUp: () => engineRef.current?.setInput({ [key]: false }),
    onPointerCancel: () => engineRef.current?.setInput({ [key]: false }),
    onLostPointerCapture: () => engineRef.current?.setInput({ [key]: false }),
  });

  const isInPlay =
    snap.mode === 'PLAYING' ||
    snap.mode === 'STAGE_INTRO' ||
    snap.mode === 'FIGHTER_CAPTURE' ||
    snap.mode === 'FIGHTER_RESCUE' ||
    snap.mode === 'CHALLENGE_RESULT';
  const isPaused = snap.mode === 'PAUSED';
  const isAttract =
    snap.mode === 'ATTRACT_TITLE' || snap.mode === 'ATTRACT_CAST' || snap.mode === 'ATTRACT_DEMO';

  return (
    <main className="h-[100dvh] w-full flex flex-col items-center justify-center px-3 py-3 sm:py-4 select-none overflow-hidden bg-[#05060b] text-[#e5e9f5]">
      <div className="w-full max-w-[560px] h-full flex flex-col items-center justify-center gap-3">
        {/* CRT Monitor Bezel */}
        <div className="relative flex-1 min-h-0 w-full flex items-center justify-center">
          <div className="relative h-full max-h-full aspect-[336/432] max-w-full rounded-[18px] p-[10px] sm:p-[12px] bg-[#141824] border border-white/[0.08] crt-glass">
            {/* Inner recessed screen frame */}
            <div className="relative h-full w-full rounded-[8px] overflow-hidden bg-black">
              <canvas
                ref={canvasRef}
                width={336}
                height={432}
                tabIndex={0}
                onPointerDown={() => canvasRef.current?.focus({ preventScroll: true })}
                aria-label="GALACTIC 81 아케이드 게임 화면"
                className="block h-full w-full arcade-canvas outline-none"
              />
              {/* Subtle phosphor bloom & scanlines */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 crt-bloom" />
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 crt-scanlines" />
            </div>
          </div>
        </div>

        {/* Arcade Action Bar */}
        <div className="w-full max-w-[460px] flex flex-col items-center gap-2.5 shrink-0">
          <div className="w-full flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => engineRef.current?.insertCoin()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#181d2c] hover:bg-[#232a40] text-[#ffe038] border border-white/[0.08] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#ffe038]"
              >
                <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                <span>동전 투입</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#d92638] hover:bg-[#ef3346] text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white"
              >
                <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                <span>{isPaused ? '계속하기' : isAttract || snap.mode === 'GAME_OVER' ? '시작' : '재시작'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {(isInPlay || isPaused) && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  aria-label={isPaused ? '게임 재개' : '일시정지'}
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg bg-[#181d2c] hover:bg-[#232a40] text-[#dce3f5] border border-white/[0.08] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#5ce8ff]"
                >
                  {isPaused ? (
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">{isPaused ? '재개' : '일시정지'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={snap.muted ? '소리 켜기' : '음소거'}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg bg-[#181d2c] hover:bg-[#232a40] text-[#dce3f5] border border-white/[0.08] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#5ce8ff]"
              >
                {snap.muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#ff6b7a]" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#5ce8ff]" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">{snap.muted ? '음소거됨' : '소리'}</span>
              </button>
            </div>
          </div>

          {/* Touch Controls (Mobile / Pointer) */}
          <div className="w-full grid grid-cols-3 gap-2 sm:hidden">
            <button
              type="button"
              aria-label="왼쪽 이동"
              {...bindHold('left')}
              className="h-12 flex items-center justify-center rounded-lg bg-[#181d2c] active:bg-[#2a334e] border border-white/[0.08] text-white touch-none"
            >
              <ChevronLeft className="w-6 h-6" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="발사"
              {...bindHold('fire')}
              className="h-12 flex items-center justify-center rounded-lg bg-[#8c1d2c] active:bg-[#c92a3e] border border-white/[0.12] text-xs font-bold tracking-wider text-white touch-none"
            >
              발사
            </button>
            <button
              type="button"
              aria-label="오른쪽 이동"
              {...bindHold('right')}
              className="h-12 flex items-center justify-center rounded-lg bg-[#181d2c] active:bg-[#2a334e] border border-white/[0.08] text-white touch-none"
            >
              <ChevronRight className="w-6 h-6" aria-hidden="true" />
            </button>
          </div>

          {/* Quiet Key Hint */}
          <p className="hidden sm:flex items-center justify-center gap-2 text-[11px] text-[#8c98b5] tabular-nums">
            <span>← → 이동</span>
            <span aria-hidden="true">·</span>
            <span>Space / Shift 발사</span>
            <span aria-hidden="true">·</span>
            <span>C 동전</span>
            <span aria-hidden="true">·</span>
            <span>Enter 시작</span>
            <span aria-hidden="true">·</span>
            <span>P 일시정지</span>
            <span aria-hidden="true">·</span>
            <span>M 소리</span>
          </p>
        </div>
      </div>
    </main>
  );
}
