"use client";

import { motion, HTMLMotionProps, useMotionValue, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";
import { useState, useRef, MouseEvent } from "react";

interface GlassCardProps extends HTMLMotionProps<"div"> {
  children: React.ReactNode;
  className?: string;
  glow?: "none" | "purple" | "blue" | "cyan" | "magenta";
  hoverScale?: boolean;
}

const glowVariants = {
  none: "hover:border-white/20",
  purple: "shadow-[0_0_15px_rgba(176,38,255,0.05)] border-[rgba(176,38,255,0.2)] hover:border-[rgba(176,38,255,0.5)] hover:shadow-[0_0_30px_rgba(176,38,255,0.2)]",
  blue: "shadow-[0_0_15px_rgba(0,240,255,0.05)] border-[rgba(0,240,255,0.2)] hover:border-[rgba(0,240,255,0.5)] hover:shadow-[0_0_30px_rgba(0,240,255,0.2)]",
  cyan: "shadow-[0_0_15px_rgba(15,240,252,0.05)] border-[rgba(15,240,252,0.2)] hover:border-[rgba(15,240,252,0.5)] hover:shadow-[0_0_30px_rgba(15,240,252,0.2)]",
  magenta: "shadow-[0_0_15px_rgba(255,0,255,0.05)] border-[rgba(255,0,255,0.2)] hover:border-[rgba(255,0,255,0.5)] hover:shadow-[0_0_30px_rgba(255,0,255,0.2)]",
};

export function GlassCard({
  children,
  className,
  glow = "none",
  hoverScale = true,
  ...props
}: GlassCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  
  const mouseXSpring = useSpring(x, { stiffness: 300, damping: 20 });
  const mouseYSpring = useSpring(y, { stiffness: 300, damping: 20 });
  
  const rotateX = useTransform(mouseYSpring, [-0.5, 0.5], ["10deg", "-10deg"]);
  const rotateY = useTransform(mouseXSpring, [-0.5, 0.5], ["-10deg", "10deg"]);

  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    const xPct = mouseX / width - 0.5;
    const yPct = mouseY / height - 0.5;
    x.set(xPct);
    y.set(yPct);
    
    setMousePosition({ x: mouseX, y: mouseY });
  };

  const handleMouseEnter = () => setIsHovered(true);
  const handleMouseLeave = () => {
    setIsHovered(false);
    x.set(0);
    y.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{
        rotateX: isHovered ? rotateX : 0,
        rotateY: isHovered ? rotateY : 0,
        transformStyle: "preserve-3d",
      }}
      whileHover={hoverScale ? { scale: 1.02 } : {}}
      whileTap={hoverScale ? { scale: 0.98 } : {}}
      className={cn(
        "group relative rounded-2xl p-5 overflow-hidden",
        "bg-glass-bg border border-glass-border backdrop-blur-xl",
        "transition-colors duration-300",
        glowVariants[glow],
        className
      )}
      {...props}
    >
      {/* Mouse Spotlight */}
      <motion.div
        className="pointer-events-none absolute -inset-px rounded-2xl opacity-0 transition duration-300 group-hover:opacity-100"
        style={{
          background: `radial-gradient(400px circle at ${mousePosition.x}px ${mousePosition.y}px, rgba(255,255,255,0.1), transparent 40%)`,
        }}
      />
      
      {/* Inner Content Wrapper for Parallax */}
      <div 
        className="relative z-10 w-full h-full"
        style={{ transform: isHovered ? "translateZ(30px)" : "translateZ(0)", transition: "transform 0.3s ease-out" }}
      >
        {children}
      </div>
      
      {/* Subtle shine effect overlay */}
      <div className="absolute inset-0 bg-gradient-to-tr from-white/[0.01] to-white/[0.05] pointer-events-none" />
    </motion.div>
  );
}
