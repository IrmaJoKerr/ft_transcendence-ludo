import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GameViewState } from '../../game/reducer';
import type { ActiveMatch } from '../../store';
import {
  DESKTOP_LAYOUT_QUERY,
  MIN_FIT_BOARD_PX,
  TABLET_LANDSCAPE_QUERY,
} from './gameLayoutConstants';

type UseGameLayoutFitOptions = {
  rosterOverhang: number;
  status: GameViewState['status'];
  clashMode: boolean;
  isGameEnded: boolean;
  mode: NonNullable<ActiveMatch>['mode'] | undefined;
};

export function useGameLayoutFit({
  rosterOverhang,
  status,
  clashMode,
  isGameEnded,
  mode,
}: UseGameLayoutFitOptions) {
  const [desktopLayout, setDesktopLayout] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(DESKTOP_LAYOUT_QUERY).matches,
  );
  const [tabletLayout, setTabletLayout] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(TABLET_LANDSCAPE_QUERY).matches,
  );
  const fittedLayout = desktopLayout || tabletLayout;
  // One fitted rhythm: the board's floor needs the closer rows, and a height
  // breakpoint would make the board shrink as the window grew past it.
  const compactFit = fittedLayout;
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const desktop = window.matchMedia(DESKTOP_LAYOUT_QUERY);
    const tablet = window.matchMedia(TABLET_LANDSCAPE_QUERY);
    const sync = () => {
      setDesktopLayout(desktop.matches);
      setTabletLayout(tablet.matches);
    };
    sync();
    desktop.addEventListener('change', sync);
    tablet.addEventListener('change', sync);
    return () => {
      desktop.removeEventListener('change', sync);
      tablet.removeEventListener('change', sync);
    };
  }, []);
  // The banner's corner cluster belongs to the three-column 1280 px layout: below it the
  // stacked header has the full width and the flanks have nowhere to sit.
  const [cornerBanner, setCornerBanner] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(DESKTOP_LAYOUT_QUERY).matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(DESKTOP_LAYOUT_QUERY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCornerBanner(mq.matches);
    const sync = () => setCornerBanner(mq.matches);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  // Fitted board placement: split the slack left after the roster's overhang and the
  // grid gap evenly on both sides, so the blank gutter before the board equals the one
  // after it. The max() clamps the margin to 0 when the column width binds first.
  const fitRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const controlsRef = useRef<HTMLDivElement | null>(null);
  const actionsRef = useRef<HTMLDivElement | null>(null);
  const [fitHeights, setFitHeights] = useState({ header: 0, controls: 0, actions: 0 });
  const [fitZoom, setFitZoom] = useState(1);
  const [fitPass, setFitPass] = useState(0);

  // Measure the three rows the board must share the viewport with: the header, the
  // controls row and the action stack. The observer catches a wrapped name or a
  // mode change; the dependency list re-attaches it when a row mounts.
  useLayoutEffect(() => {
    if (!fittedLayout) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFitHeights((prev) =>
        prev.header === 0 && prev.controls === 0 && prev.actions === 0
          ? prev
          : { header: 0, controls: 0, actions: 0 },
      );
      return;
    }
    const measure = () => {
      const next = {
        header: headerRef.current?.offsetHeight ?? 0,
        controls: controlsRef.current?.offsetHeight ?? 0,
        actions: actionsRef.current?.offsetHeight ?? 0,
      };
      setFitHeights((prev) =>
        prev.header === next.header &&
        prev.controls === next.controls &&
        prev.actions === next.actions
          ? prev
          : next,
      );
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    for (const element of [headerRef.current, controlsRef.current, actionsRef.current]) {
      if (element) observer?.observe(element);
    }
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [fittedLayout, status, clashMode, isGameEnded, mode]);

  // `document.fonts.ready` and a resize are fresh measurement passes, not a second
  // layout system: they only bump the key the zoom pass reads.
  useEffect(() => {
    const bump = () => setFitPass((value) => value + 1);
    window.addEventListener('resize', bump);
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (!cancelled) bump();
    });
    return () => {
      cancelled = true;
      window.removeEventListener('resize', bump);
    };
  }, []);

  // The one measured correction. Each pass clears the inline zoom and divided
  // height, reads the wrapper's natural overflow, then sets the factor. A one-way
  // shrink cannot oscillate, and the stacked layout is never zoomed.
  useLayoutEffect(() => {
    if (!fittedLayout || !fitRef.current) {
      setFitZoom((prev) => (prev === 1 ? prev : 1));
      return;
    }
    const element = fitRef.current;
    const previous = {
      zoom: element.style.zoom,
      height: element.style.height,
      maxHeight: element.style.maxHeight,
    };
    element.style.zoom = '1';
    element.style.height = '100dvh';
    element.style.maxHeight = '100dvh';
    const width = Math.max(1, element.scrollWidth);
    const height = Math.max(1, element.scrollHeight);
    element.style.zoom = previous.zoom;
    element.style.height = previous.height;
    element.style.maxHeight = previous.maxHeight;
    const factor = Math.min(
      1,
      Math.max(0.8, Math.min(window.innerWidth / width, window.innerHeight / height)),
    );
    setFitZoom((prev) => (Math.abs(prev - factor) < 0.001 ? prev : factor));
  }, [
    fittedLayout,
    fitHeights,
    fitPass,
    status,
    clashMode,
    isGameEnded,
    mode,
  ]);

  // The fitted height cap is the viewport less the wrapper's vertical padding
  // (8 + 8), the header's 6 px bottom margin, the controls and action stacks' 6 px
  // top margins, and a 4 px subpixel guard. The board is square, so this cap is also
  // its width. `max()` is the board's 480 px floor: the measured rows give up their
  // air first, and only below 480 px does the fitted room use its existing
  // whole-layout zoom.
  const fitChrome = 38;
  const boardCap = fittedLayout
    ? `max(${MIN_FIT_BOARD_PX}px, min(650px, calc(100dvh - ${fitHeights.header}px - ${fitHeights.controls}px - ${fitHeights.actions}px - ${fitChrome}px)))`
    : 'min(650px, 66vh)';
  const boardMaxWidth = fittedLayout ? `min(${boardCap}, 100% - ${rosterOverhang}px)` : boardCap;
  const boardSlack = `100% - ${boardMaxWidth}`;
  const boardMarginRight = fittedLayout
    ? `max(0px, calc((${boardSlack} - ${rosterOverhang}px + var(--game-gap)) / 2))`
    : undefined;


  return {
    fittedLayout,
    tabletLayout,
    compactFit,
    cornerBanner,
    fitRef,
    headerRef,
    controlsRef,
    actionsRef,
    fitHeights,
    fitZoom,
    boardMaxWidth,
    boardMarginRight,
  };
}
