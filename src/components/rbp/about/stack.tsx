"use client";

// Source: DavidHDev/rbp-portfolio @ 1581b9b8e5876f60e5eb844970747506980c4412.
// IAVSE layout and viewport controls. The original physics values are retained. See docs/licenses/RBP-Portfolio.txt.


import { Atom, Box, Braces, Code2, Layers3, MousePointer2, Move, RotateCcw, TextCursorInput, Triangle, Zap } from "lucide-react";
import { useAboutReducedMotion } from "./use-about-motion";
import { aboutLabels } from "./copy";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";

type Chip = {
  label: string;
  slug: string;
  bg: string;
  fg: string;
  icon: ComponentType<{ className?: string; color?: string }>;
};

const CHIPS: Chip[] = [
  { label: "React", slug: "react", bg: "#1FB6CB", fg: "#112335", icon: Atom },
  { label: "Next.js", slug: "nextjs", bg: "#1f1f1f", fg: "#ffffff", icon: Triangle },
  { label: "TypeScript", slug: "typescript", bg: "#2F74C0", fg: "#ffffff", icon: Braces },
  { label: "Motion", slug: "motion", bg: "#5b54ff", fg: "#ffffff", icon: Move },
  { label: "Lenis", slug: "lenis", bg: "#111111", fg: "#ffffff", icon: MousePointer2 },
  { label: "OGL", slug: "ogl", bg: "#1f1f1f", fg: "#ffffff", icon: Box },
  { label: "Three.js", slug: "threejs", bg: "#181717", fg: "#ffffff", icon: Layers3 },
  { label: "GSAP", slug: "gsap", bg: "#0AE448", fg: "#0a0a0a", icon: Zap },
  { label: "Tiptap", slug: "tiptap", bg: "#0a0a0a", fg: "#ffffff", icon: TextCursorInput },
  { label: "Node.js", slug: "nodejs", bg: "#2F7742", fg: "#ffffff", icon: Code2 },
];

const CHIP_RADIUS = 14;
const ICON_RADIUS = 10;
const WALL_PAD = 16;

type ChipState = {
  chip: Chip;
  body: Matter.Body;
  width: number;
  height: number;
};

export function Stack({ locale = "zh" }: { locale?: string }): ReactNode {
  const quiet = useAboutReducedMotion();
  const labels = aboutLabels(locale);
  const say = (zh: string, en: string, ja: string) => locale === "en" ? en : locale === "ja" ? ja : zh;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const chipRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure || quiet || !window.IntersectionObserver || !window.ResizeObserver) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void (async () => {
      const Matter = await import("matter-js").then(module => module.default).catch(() => null);
      if (cancelled || !Matter) return;

      const {
        Engine,
        Runner,
        World,
        Bodies,
        Body,
        Mouse,
        MouseConstraint,
        Events,
      } = Matter;

      const measureChildren = Array.from(measure.children) as HTMLElement[];
      const dims = measureChildren.map((el) => {
        const r = el.getBoundingClientRect();
        return { w: r.width, h: r.height, left: el.offsetLeft, top: el.offsetTop };
      });

      let width = container.clientWidth;
      let height = container.clientHeight;

      const engine = Engine.create();
      engine.gravity.y = 1;
      const world = engine.world;

      const wallThickness = 400;
      const floor = Bodies.rectangle(
        width / 2,
        height - WALL_PAD + wallThickness / 2,
        width * 3,
        wallThickness,
        { isStatic: true }
      );
      const leftWall = Bodies.rectangle(
        WALL_PAD - wallThickness / 2,
        height / 2,
        wallThickness,
        height * 4,
        { isStatic: true }
      );
      const rightWall = Bodies.rectangle(
        width - WALL_PAD + wallThickness / 2,
        height / 2,
        wallThickness,
        height * 4,
        { isStatic: true }
      );
      World.add(world, [floor, leftWall, rightWall]);

      const states: ChipState[] = CHIPS.map((chip, i) => {
        const { w, h, left, top } = dims[i];
        const halfW = w / 2;
        const minX = WALL_PAD + halfW + 4;
        const maxX = width - WALL_PAD - halfW - 4;
        // Begin where the static labels were. Only an explicit reset drops them from above.
        const x = resetKey ? minX + Math.random() * Math.max(1, maxX - minX) : left + halfW;
        const y = resetKey ? -80 - i * 60 - Math.random() * 120 : top + h / 2;
        const body = Bodies.rectangle(x, y, w, h, {
          chamfer: { radius: CHIP_RADIUS },
          restitution: 0.35,
          friction: 0.5,
          frictionAir: 0.025,
          density: 0.0018,
          angle: (Math.random() - 0.5) * 0.4,
        });
        World.add(world, body);
        return { chip, body, width: w, height: h };
      });

      const mouse = Mouse.create(container);

      // Matter binds these handlers to the element. Let the wheel scroll the page,
      // and release drag listeners when a reset reuses the same element.
      const handlers = mouse as Matter.Mouse & Record<"mousewheel" | "mousemove" | "mousedown" | "mouseup", EventListener>;
      container.removeEventListener("wheel", handlers.mousewheel);

      const mouseConstraint = MouseConstraint.create(engine, {
        mouse,
        constraint: {
          stiffness: 0.2,
          damping: 0.2,
          render: { visible: false },
        },
      });
      World.add(world, mouseConstraint);

      Events.on(mouseConstraint, "startdrag", () => {
        container.style.cursor = "grabbing";
      });
      Events.on(mouseConstraint, "enddrag", () => {
        container.style.cursor = "grab";
      });

      const runner = Runner.create();
      let raf = 0;
      let visible = false;
      const tick = (now: number): void => {
        Runner.tick(runner, engine, now);
        for (let i = 0; i < states.length; i++) {
          const s = states[i];
          const el = chipRefs.current[i];
          if (!s || !el) continue;
          const { x, y } = s.body.position;
          el.style.transform = `translate3d(${x - s.width / 2}px, ${y - s.height / 2}px, 0) rotate(${s.body.angle}rad)`;
        }
        if (!container.hasAttribute("data-live")) container.setAttribute("data-live", "");
        raf = requestAnimationFrame(tick);
      };
      const update = () => {
        cancelAnimationFrame(raf);
        if (visible && !document.hidden && !cancelled) raf = requestAnimationFrame(tick);
      };
      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        update();
      });
      observer.observe(container);
      document.addEventListener("visibilitychange", update);

      const onResize = (): void => {
        const newW = container.clientWidth;
        const newH = container.clientHeight;
        if (newW === width && newH === height) return;
        Body.setPosition(floor, {
          x: newW / 2,
          y: newH - WALL_PAD + wallThickness / 2,
        });
        Body.setPosition(leftWall, {
          x: WALL_PAD - wallThickness / 2,
          y: newH / 2,
        });
        Body.setPosition(rightWall, {
          x: newW - WALL_PAD + wallThickness / 2,
          y: newH / 2,
        });
        width = newW;
        height = newH;
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(container);

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        observer.disconnect();
        container.removeAttribute("data-live");
        for (const chip of chipRefs.current) chip?.style.removeProperty("transform");
        document.removeEventListener("visibilitychange", update);
        container.removeEventListener("mousemove", handlers.mousemove);
        container.removeEventListener("mousedown", handlers.mousedown);
        container.removeEventListener("mouseup", handlers.mouseup);
        container.removeEventListener("touchmove", handlers.mousemove);
        container.removeEventListener("touchstart", handlers.mousedown);
        container.removeEventListener("touchend", handlers.mouseup);
        World.clear(world, false);
        Engine.clear(engine);
      };
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [resetKey, quiet]);

  return (
    <section className="about-stack" aria-labelledby="about-stack-title">
      <h2 id="about-stack-title">{labels.stack}</h2>
      <p>{say(
        "我们用 Next.js 和 React 建站，用 Tiptap 写作，用 Matter.js 模拟标签碰撞。",
        "We build pages with Next.js and React, use Tiptap for article editing and simulate collisions between the labels with Matter.js.",
        "ページには Next.js と React、記事の編集には Tiptap、ラベルの衝突のシミュレーションには Matter.js を使っています。",
      )}</p>
      <div className="about-stack-scene">
        {!quiet && <button
          type="button"
          onClick={() => setResetKey((k) => k + 1)}
          aria-label={labels.reset}
          className="focus-ring"
        >
          <RotateCcw
            className="h-4 w-4"
            strokeWidth={2.25}
            aria-hidden="true"
          />
        </button>}

        <div
          ref={measureRef}
          aria-hidden="true"
          className="about-stack-positions"
        >
          {CHIPS.map((chip) => (
            <ChipPill key={`m-${chip.label}`} chip={chip} />
          ))}
        </div>

        <div
          ref={containerRef}
          className="about-stack-positions about-stack-chips"
        >
          {CHIPS.map((chip, i) => (
            <div
              key={`${resetKey}-${chip.label}`}
              ref={(el) => {
                chipRefs.current[i] = el;
              }}
              data-stack-chip
            >
              <ChipPill chip={chip} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ChipPill({ chip }: { chip: Chip }): ReactNode {
  const Icon = chip.icon;
  return (
    <div
      className="dark:ring-1 dark:ring-white/15 inline-flex items-center gap-2 p-1 pr-2 text-[15px] font-medium tracking-tight sm:text-[16px]"
      style={{
        backgroundColor: chip.bg,
        color: chip.fg,
        borderRadius: `${CHIP_RADIUS}px`,
      }}
    >
      <span
        className="inline-flex h-8 w-8 items-center justify-center bg-white/95"
        style={{ borderRadius: `${ICON_RADIUS}px` }}
        aria-hidden="true"
      >
        <Icon className="h-5 w-5" color="#0a0a0a" aria-hidden="true" />
      </span>
      <span>{chip.label}</span>
    </div>
  );
}
