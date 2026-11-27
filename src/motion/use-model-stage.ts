import { useCallback, useEffect, useRef, useState } from 'react';

/* The home hero runs on one progress value, exactly like the HalvenMotos
   study: `pos` is a float over the slide ring, and every visual in the stage
   (offset, scale, rise, blur, opacity, page wash) is derived from it each
   frame. Moves run 1400 ms on the site's ease curve; a drag release joins the
   curve instead of restarting it; autoplay rests between moves and stands
   down for a held pointer, a focused control, a hidden tab, or reduced
   motion. */

const MOVE_MS = 1400;
const bezierPoint = (u: number, a: number, b: number) => 3 * a * u * (1 - u) ** 2 + 3 * b * u ** 2 * (1 - u) + u ** 3;
function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, u = x;
    for (let i = 0; i < 24; i++) {
      if (bezierPoint(u, x1, x2) < x) lo = u; else hi = u;
      u = (lo + hi) / 2;
    }
    return bezierPoint(u, y1, y2);
  };
}
const ease = cubicBezier(0.2, 0.75, 0.24, 1);
const wrapIndex = (i: number, count: number) => ((i % count) + count) % count;

export interface ModelStage {
  index: number;
  announced: number;
  busy: boolean;
  pos: { current: number };
  step: (direction: 1 | -1) => void;
  goTo: (index: number) => void;
  dragBy: (delta: number) => void;
  settle: () => void;
  setPaused: (paused: boolean) => void;
  onFrame: (callback: (pos: number) => void) => () => void;
}

export function useModelStage(count: number, holdMs = 5200): ModelStage {
  const [index, setIndex] = useState(0);
  const [announced, setAnnounced] = useState(0);
  const [busy, setBusy] = useState(false);
  const pos = useRef(0);
  const motion = useRef({ from: 0, target: 0, started: 0, moving: false });
  const hold = useRef({ until: 0, paused: false });
  const drag = useRef({ active: false, last: 0, at: 0, velocity: 0 });
  const frames = useRef(new Set<(value: number) => void>());
  const reduced = useRef(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const read = () => { reduced.current = query.matches; };
    read();
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);

  const onFrame = useCallback((callback: (value: number) => void) => {
    frames.current.add(callback);
    callback(pos.current);
    return () => { frames.current.delete(callback); };
  }, []);

  const notify = useCallback(() => {
    for (const callback of frames.current) callback(pos.current);
  }, []);

  const begin = useCallback((target: number) => {
    const state = motion.current;
    if (count < 2) return;
    state.from = pos.current;
    state.target = target;
    state.started = performance.now();
    state.moving = true;
    setBusy(true);
    setAnnounced(wrapIndex(target, count));
    if (reduced.current) {
      pos.current = target;
      state.moving = false;
      setBusy(false);
      setIndex(wrapIndex(target, count));
      hold.current.until = performance.now() + holdMs;
    }
    notify();
  }, [count, holdMs, notify]);

  const step = useCallback((direction: 1 | -1) => {
    begin(Math.round(motion.current.moving ? motion.current.target : pos.current) + direction);
  }, [begin]);

  const goTo = useCallback((next: number) => {
    const current = Math.round(motion.current.moving ? motion.current.target : pos.current);
    const delta = wrapIndex(next - wrapIndex(current, count), count);
    // Take the short way round the ring.
    begin(current + (delta > count / 2 ? delta - count : delta));
  }, [begin, count]);

  const dragBy = useCallback((delta: number) => {
    const state = motion.current;
    state.moving = false;
    setBusy(false);
    const now = performance.now();
    const elapsed = Math.max(8, now - drag.current.at);
    drag.current.velocity = 0.7 * drag.current.velocity + 0.3 * (delta / elapsed);
    drag.current.last = pos.current;
    drag.current.at = now;
    pos.current += delta;
    notify();
  }, [notify]);

  const settle = useCallback(() => {
    // A pointer that rested before release flicks nothing.
    if (performance.now() - drag.current.at > 140) drag.current.velocity = 0;
    const carried = drag.current.velocity * 260;
    const target = Math.round(pos.current + (Math.abs(carried) > 0.14 ? carried : 0));
    if (Math.abs(pos.current - target) < 0.001) {
      hold.current.until = performance.now() + holdMs;
      return;
    }
    begin(target);
  }, [begin, holdMs]);

  const setPaused = useCallback((paused: boolean) => {
    hold.current.paused = paused;
    if (!paused) hold.current.until = performance.now() + holdMs;
  }, [holdMs]);

  useEffect(() => {
    let raf = 0;
    hold.current.until = performance.now() + holdMs;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const state = motion.current;
      if (state.moving) {
        const progress = Math.min(1, (now - state.started) / MOVE_MS);
        pos.current = state.from + (state.target - state.from) * ease(progress);
        if (progress >= 1) {
          state.moving = false;
          pos.current = state.target;
          hold.current.until = now + holdMs;
          setBusy(false);
          setIndex(wrapIndex(state.target, count));
        }
        notify();
      } else if (count > 1 && !hold.current.paused && !reduced.current && now >= hold.current.until) {
        begin(Math.round(pos.current) + 1);
      } else {
        const arrived = wrapIndex(Math.round(pos.current), count);
        setIndex(previous => (previous === arrived ? previous : arrived));
      }
    };
    raf = requestAnimationFrame(loop);
    const onVisibility = () => { if (!document.hidden) hold.current.until = performance.now() + holdMs; };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [begin, count, holdMs, notify]);

  // Keep the live pointer velocity available to the release handler.
  return {
    index: count ? index % count : 0,
    announced: count ? announced % count : 0,
    busy,
    pos,
    step,
    goTo,
    dragBy,
    settle,
    setPaused,
    onFrame,
  };
}

export function wrapOffset(offset: number, count: number) {
  if (count < 2) return 0;
  return ((offset + count / 2) % count + count) % count - count / 2;
}
