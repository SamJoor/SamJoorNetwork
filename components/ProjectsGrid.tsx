"use client";

import { useEffect, useState, type PointerEvent } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring } from "framer-motion";
import ProjectFlipCard, { type ProjectCardData } from "@/components/ProjectFlipCard";

const PREVIEW_W = 360;
const PREVIEW_H = 225; // 16:10
const GAP = 24;

// Project grid with a screenshot that follows the cursor while hovering a card.
// Only on devices with a real mouse; touch screens just get the cards.
export default function ProjectsGrid({ projects }: { projects: ProjectCardData[] }) {
  const [active, setActive] = useState<string | null>(null);
  const [fine, setFine] = useState(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 260, damping: 30, mass: 0.6 });
  const sy = useSpring(y, { stiffness: 260, damping: 30, mass: 0.6 });

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setFine(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const move = (e: PointerEvent) => {
    // Sit to the right of the cursor, flip to the left near the screen edge.
    const right = e.clientX + GAP;
    const nextX = right + PREVIEW_W > window.innerWidth ? e.clientX - GAP - PREVIEW_W : right;
    const nextY = Math.min(Math.max(e.clientY - PREVIEW_H / 2, 12), window.innerHeight - PREVIEW_H - 12);
    x.set(nextX);
    y.set(nextY);
  };

  const current = projects.find((p) => p.title === active && p.image);

  return (
    <div
      className="projects-fit-grid"
      onPointerMove={fine ? move : undefined}
      onPointerLeave={() => setActive(null)}
    >
      {projects.map((project) => (
        <div key={project.title} className="project-hover-slot" onPointerEnter={() => setActive(project.title)}>
          <ProjectFlipCard project={project} />
        </div>
      ))}

      {fine && (
        <motion.div className="project-preview" style={{ x: sx, y: sy }} aria-hidden>
          <AnimatePresence mode="popLayout">
            {current && (
              <motion.img
                key={current.title}
                src={current.image}
                alt=""
                initial={{ opacity: 0, scale: 0.96, filter: "blur(4px)" }}
                animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, scale: 0.98, filter: "blur(4px)" }}
                transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}
