import { useLayoutEffect, useMemo, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Compass, Package, Play, Route } from 'lucide-react';
import { bikes, categories, heroSlides, text } from '../content';
import type { Bike } from '../content';
import { bikePath, cataloguePath } from '../site';
import { BikeGrid } from '../components/Bikes';
import { Eyebrow, Mark } from '../components/Primitives';
import type { Locale } from '../components/Primitives';
import { useModelStage, wrapOffset } from '../motion/use-model-stage';
import { usePublicModels } from '../ops/public';
import { availabilityLabels, money } from '../ops/labels';

export type FilmTrigger = (element: HTMLElement) => void;

interface Slide {
  bike: Bike;
  flip: boolean;
  scale: number;
  wash: readonly [string, string, string];
}

/* Intrinsic sizes of the transparent cutouts, for a layout-stable stage. */
const CUTOUT_SIZE: Record<string, readonly [number, number]> = {
  '/media/fenghao-125.webp': [451, 347],
  '/media/fenghao-200-silver.webp': [1100, 727],
  '/media/fenghao-fh150-7.webp': [1100, 791],
};

const rides = [
  { use: 'street', icon: Route, note: text('Daily rides', 'Safari za kila siku') },
  { use: 'adventure', icon: Compass, note: text('Beyond the city', 'Nje ya jiji') },
  { use: 'utility', icon: Package, note: text('Work & deliveries', 'Kazi na mizigo') },
] as const;

function Hero({ lang, t, openFilm }: Locale & { openFilm: FilmTrigger }) {
  const inventory = usePublicModels();
  const slides = useMemo<Slide[]>(() => heroSlides.flatMap(slide => {
    const bike = bikes.find(item => item.id === slide.id && item.image);
    if (!bike || inventory[bike.id]?.listed === false) return [];
    return [{ bike, flip: !!slide.flip, scale: slide.scale ?? 1, wash: slide.wash }];
  }), [inventory]);

  const stage = useModelStage(slides.length);
  const graph = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLHeadingElement>(null);
  const washBase = useRef<HTMLDivElement>(null);
  const washNext = useRef<HTMLDivElement>(null);
  const slideEls = useRef<(HTMLDivElement | null)[]>([]);
  const metrics = useRef({ step: 520, blur: 7, lift: 54 });
  const pointer = useRef<{ id: number; x: number; at: number } | null>(null);
  const applyRef = useRef<(value: number) => void>(() => {});

  /* Every visual in the stage is derived from the one progress value. */
  applyRef.current = (value: number) => {
    const count = slides.length;
    const { step, blur, lift } = metrics.current;
    for (let i = 0; i < slideEls.current.length; i++) {
      const el = slideEls.current[i];
      if (!el) continue;
      const raw = count ? wrapOffset(i - value, count) : 0;
      const offset = Math.min(1.5, Math.abs(raw));
      const side = Math.min(1, offset);
      el.style.transform = `translate3d(${(raw * step).toFixed(2)}px, ${(-lift * side).toFixed(2)}px, 0) scale(${(1 - 0.38 * side).toFixed(4)})`;
      el.style.filter = offset < 0.03 ? 'none' : `blur(${(blur * side).toFixed(2)}px)`;
      el.style.opacity = offset > 1.08 ? '0' : offset < 0.55 ? '1' : (1 - (offset - 0.55) / 0.53).toFixed(3);
      el.style.zIndex = String(20 - Math.round(offset * 10));
    }
    if (!count) return;
    const floor = Math.floor(value);
    const frac = value - floor;
    const a = ((floor % count) + count) % count;
    const b = (a + 1) % count;
    const base = washBase.current, next = washNext.current;
    if (base) {
      base.style.setProperty('--w0', slides[a].wash[0]);
      base.style.setProperty('--w1', slides[a].wash[1]);
      base.style.setProperty('--w2', slides[a].wash[2]);
    }
    if (next) {
      next.style.setProperty('--w0', slides[b].wash[0]);
      next.style.setProperty('--w1', slides[b].wash[1]);
      next.style.setProperty('--w2', slides[b].wash[2]);
      next.style.opacity = frac.toFixed(3);
    }
  };

  // Apply before paint so the pre-hydration document never shows a stacked fleet.
  useLayoutEffect(() => stage.onFrame(value => applyRef.current(value)), [stage]);

  /* Fit the shout to the frame and size the fleet for the current stage. */
  useLayoutEffect(() => {
    const measure = () => {
      const box = graph.current, heading = word.current;
      if (!box || !heading) return;
      const width = box.clientWidth, height = box.clientHeight;
      if (width < 40 || height < 40) return;
      const size = parseFloat(getComputedStyle(heading).fontSize);
      // Shrink-to-fit the box so the measurement sees the text, not the box.
      heading.style.width = 'max-content';
      const natural = heading.getBoundingClientRect().width;
      heading.style.width = '';
      const fitted = natural > 0 && size > 0 ? Math.max(30, (size * width) / natural) : size;
      if (natural > 0 && size > 0) heading.style.fontSize = `${fitted.toFixed(2)}px`;
      // Phones give the centred bike the whole frame; desks keep the peek.
      const centre = Math.min(width * (width < 640 ? 1.05 : 0.52), height * 1.29);
      // Hang the shout over the fleet: its cap straddles the tallest bike's top.
      const tall = slides.reduce((max, slide) => {
        const [w, h] = CUTOUT_SIZE[slide.bike.image ?? ''] ?? [1100, 727];
        return Math.max(max, slide.scale / (w / h));
      }, 0.66);
      box.style.setProperty('--word-top', `${Math.max(8, height * 0.875 - tall * centre - fitted * 0.36).toFixed(1)}px`);
      metrics.current = { step: centre * 1.04, blur: Math.min(10, centre * 0.012), lift: height * 0.115 };
      slides.forEach((slide, i) => {
        const el = slideEls.current[i];
        if (!el) return;
        el.style.width = `${(centre * slide.scale).toFixed(1)}px`;
      });
      applyRef.current(stage.pos.current);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (graph.current) observer.observe(graph.current);
    window.addEventListener('orientationchange', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('orientationchange', measure);
    };
  }, [slides, stage, lang]);

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (slides.length < 2 || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if ((event.target as HTMLElement).closest('a,button,summary,dialog,video')) return;
    pointer.current = { id: event.pointerId, x: event.clientX, at: performance.now() };
    stage.setPaused(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const hold = pointer.current;
    if (!hold || hold.id !== event.pointerId) return;
    const dx = event.clientX - hold.x;
    hold.x = event.clientX;
    hold.at = performance.now();
    stage.dragBy(-dx / metrics.current.step);
  }
  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    const hold = pointer.current;
    if (!hold || hold.id !== event.pointerId) return;
    pointer.current = null;
    stage.settle();
    stage.setPaused(false);
  }
  function onPointerCancel(event: ReactPointerEvent<HTMLElement>) {
    const hold = pointer.current;
    if (!hold || hold.id !== event.pointerId) return;
    pointer.current = null;
    stage.setPaused(false);
    stage.goTo(stage.index);
  }

  const active = slides[stage.index]?.bike;
  const stock = active ? inventory[active.id] : undefined;
  const price = active
    ? stock?.priceTzs != null ? money(stock.priceTzs) : !stock && active.price ? t('See posted price', 'Tazama bei iliyotajwa') : t('Ask for price', 'Uliza bei')
    : '';
  const shown = slides[stage.announced]?.bike;

  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-stage" data-slides={slides.length}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
      onPointerEnter={() => stage.setPaused(true)} onPointerLeave={() => { if (!pointer.current) stage.setPaused(false); }}
      onFocus={() => stage.setPaused(true)} onBlur={() => stage.setPaused(false)}
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'ArrowRight') { event.preventDefault(); stage.step(1); }
        if (event.key === 'ArrowLeft') { event.preventDefault(); stage.step(-1); }
      }}>
      <div className="hero-wash" ref={washBase} aria-hidden="true" />
      <div className="hero-wash hero-wash-next" ref={washNext} aria-hidden="true" />
      <div className="hero-graph" ref={graph}>
        <h1 className="display hero-word" id="hero-title" ref={word}>
          <span className="title-mask"><span>{t('THE ROAD ', 'BARABARA ')}<span className="accent">{t('IS YOURS.', 'NI YAKO.')}</span></span></span>
        </h1>
        <div className="hero-ground" aria-hidden="true" />
        <div className="hero-track">
          {slides.map((slide, i) => <div className="hero-slide" key={slide.bike.id} data-flip={slide.flip || undefined} ref={el => { slideEls.current[i] = el; }}>
            <img src={slide.bike.image} alt="" width={CUTOUT_SIZE[slide.bike.image ?? '']?.[0] ?? 1100} height={CUTOUT_SIZE[slide.bike.image ?? '']?.[1] ?? 727} fetchPriority={i === 0 ? 'high' : 'auto'} decoding="async" draggable={false} />
          </div>)}
        </div>
        <div className="hero-mark micro" aria-hidden="true"><i /> ALTRAWARE / DSM <i /></div>
      </div>
      <div className="hero-shade" aria-hidden="true" />
      <div className="hero-sweep" aria-hidden="true" />
      <div className="hero-panel">
        {active && <div className="panel-model">
          <span className="panel-number" aria-hidden="true">{active.number}</span>
          <div className="panel-copy">
            <a className="display panel-name" href={bikePath(active.id)}>{active.brand ? `${active.brand} ` : ''}{active.name}</a>
            <p className="panel-meta micro">
              <span>{categories[active.category][lang]}</span><i aria-hidden="true" /><span>{active.cc[lang]}</span><i aria-hidden="true" /><span>{price}</span>
            </p>
            {stock && stock.availability !== 'ask' && <span className="bike-stock-tag" data-availability={stock.availability}>{availabilityLabels[stock.availability][lang]}</span>}
          </div>
          <a className="text-link panel-view" href={bikePath(active.id)}>{t('View model', 'Tazama modeli')} <ArrowUpRight size={15} aria-hidden="true" /></a>
        </div>}
        <div className="panel-pitch">
          <Eyebrow className="hero-eyebrow">{t('Kigamboni, Dar es Salaam', 'Kigamboni, Dar es Salaam')}</Eyebrow>
          <p className="hero-lead">{t('Fenghao motorcycles and spare parts. For the daily ride, the day’s work, and the road out of town.', 'Pikipiki za Fenghao na vipuri. Kwa safari za kila siku, kazi zako, na njia za nje ya mji.')}</p>
          <div className="hero-buttons">
            <a className="button button-lime" href="/motorcycles">{t('Explore motorcycles', 'Tazama pikipiki')} <ArrowUpRight size={19} aria-hidden="true" /></a>
            <button className="play-link" type="button" aria-haspopup="dialog" onClick={event => openFilm(event.currentTarget)}><span className="play-badge"><Play size={13} fill="currentColor" aria-hidden="true" /></span>{t('Play the film', 'Cheza video')}</button>
          </div>
        </div>
        {slides.length > 1 && <div className="hero-controls" role="group" aria-label={t('Model carousel', 'Mzunguko wa modeli')} data-busy={stage.busy || undefined}>
          <p className="scene-caption" aria-live="polite">
            <span className="scene-count">0{stage.index + 1}<i />0{slides.length}</span>
            <span className="scene-label">{shown?.name}</span>
          </p>
          <div className="hero-dots">
            {slides.map((slide, i) => <button key={slide.bike.id} className="hero-dot" type="button" aria-label={t(`Show model ${i + 1}: ${slide.bike.name}`, `Onyesha modeli ${i + 1}: ${slide.bike.name}`)} aria-current={i === stage.index ? 'true' : undefined} onClick={() => stage.goTo(i)} />)}
          </div>
          <button className="icon-button" type="button" aria-label={t('Previous model', 'Modeli iliyotangulia')} onClick={() => stage.step(-1)}><ArrowLeft size={17} aria-hidden="true" /></button>
          <button className="icon-button" type="button" aria-label={t('Next model', 'Modeli inayofuata')} onClick={() => stage.step(1)}><ArrowRight size={17} aria-hidden="true" /></button>
        </div>}
      </div>
    </div>
  </section>;
}

export function HomePage({ lang, t, openFilm }: Locale & { openFilm: FilmTrigger }) {
  const inventory = usePublicModels();
  const featured = bikes.filter(bike => inventory[bike.id]?.listed !== false).slice(0, 3);
  return <>
    <Hero lang={lang} t={t} openFilm={openFilm} />
    <section className="ride-strip" aria-labelledby="ride-strip-title">
      <div className="frame ride-inner">
        <h2 id="ride-strip-title" className="micro"><Mark /> {t('Find your ride', 'Chagua safari yako')}</h2>
        {rides.map(({ use, icon: Icon, note }) => <a key={use} href={cataloguePath(use)}>
          <Icon strokeWidth={1.55} size={24} aria-hidden="true" /><span><strong>{categories[use][lang]}</strong><small>{note[lang]}</small></span><ArrowUpRight size={17} aria-hidden="true" />
        </a>)}
      </div>
    </section>
    <section className="home-lineup paper-section" aria-labelledby="home-lineup-title">
      <div className="frame">
        <div className="section-lead" data-reveal>
          <div><Eyebrow index="01">{t('Selected motorcycles', 'Pikipiki teule')}</Eyebrow><h2 className="display section-title" id="home-lineup-title">{t('MEET THE LINEUP.', 'CHAGUA PIKIPIKI.')}</h2></div>
          <a className="button button-outline-dark" href="/motorcycles">{t('See all motorcycles', 'Tazama pikipiki zote')} <ArrowUpRight aria-hidden="true" size={17} /></a>
        </div>
        {featured.length ? <BikeGrid items={featured} lang={lang} t={t} /> : <p className="catalog-disclaimer">{t('No models are currently listed. Contact the shop for availability.', 'Hakuna modeli zilizoorodheshwa kwa sasa. Wasiliana na duka kuhusu upatikanaji.')}</p>}
      </div>
    </section>
    <section className="home-links paper-section" aria-labelledby="home-more-title">
      <div className="frame">
        <h2 className="sr-only" id="home-more-title">{t('Spare parts and our story', 'Vipuri na kuhusu sisi')}</h2>
        <div className="feature-grid">
          <a className="feature-panel" href="/parts" data-reveal>
            <img src="/media/workshop.webp" alt="" width="1200" height="669" loading="lazy" decoding="async" />
            <div className="feature-info"><Eyebrow index="02">{t('Spare parts', 'Vipuri')}</Eyebrow><h3 className="display">{t('KEEP IT RUNNING.', 'ENDELEA NA SAFARI.')}</h3><span className="feature-cta">{t('Find a part', 'Tafuta kipuri')} <ArrowUpRight aria-hidden="true" size={18} /></span></div>
          </a>
          <a className="feature-panel" href="/story" data-reveal>
            <img src="/media/roads-of-tanzania.webp" alt="" width="1264" height="848" loading="lazy" decoding="async" />
            <div className="feature-info"><Eyebrow index="03">{t('Our story', 'Kuhusu sisi')}</Eyebrow><h3 className="display">{t('ROOTED IN DAR.', 'TUNATOKA DAR.')}</h3><span className="feature-cta">{t('Meet Altraware', 'Ifahamu Altraware')} <ArrowUpRight aria-hidden="true" size={18} /></span></div>
          </a>
        </div>
      </div>
    </section>
  </>;
}
