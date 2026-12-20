"use client";

import { MotionConfig, motion } from "framer-motion";

// Shared page-load motion: children marked <Rise> come in one after another inside a <Stagger>.
// Server components can use these as wrappers. Respects the system "reduce motion" setting.
export const spring = { type: "spring", stiffness: 260, damping: 22 } as const;

export function Stagger({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial="hidden"
        animate="show"
        variants={{ show: { transition: { staggerChildren: 0.07, delayChildren: delay } } }}
        className={className}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}

export function Rise({ children, className, as }: { children: React.ReactNode; className?: string; as?: "section" }) {
  const Tag = as === "section" ? motion.section : motion.div;
  return (
    <Tag variants={{ hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: spring } }} className={className}>
      {children}
    </Tag>
  );
}

// The lime swoosh on the blue hero, drawn in once on load.
export function Swoosh({ className }: { className?: string }) {
  return (
    <MotionConfig reducedMotion="user">
      <svg width="480" height="300" viewBox="0 0 480 300" fill="none" aria-hidden className={className}>
        <motion.path
          d="M20 240 C 130 110, 240 320, 350 150 S 480 60, 520 110"
          stroke="#C5F23A"
          strokeWidth="52"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.1, ease: "easeOut" }}
        />
      </svg>
    </MotionConfig>
  );
}
