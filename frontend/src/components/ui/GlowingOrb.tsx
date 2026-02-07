import { cn } from "@/lib/utils";

interface GlowingOrbProps {
  className?: string;
  color?: "primary" | "accent" | "purple";
  size?: "sm" | "md" | "lg" | "xl";
}

const sizeClasses = {
  sm: "w-32 h-32",
  md: "w-48 h-48",
  lg: "w-64 h-64",
  xl: "w-96 h-96",
};

const colorClasses = {
  primary: "from-primary/30 via-primary/10 to-transparent",
  accent: "from-accent/30 via-accent/10 to-transparent",
  purple: "from-purple-500/30 via-purple-500/10 to-transparent",
};

export const GlowingOrb = ({ className, color = "primary", size = "lg" }: GlowingOrbProps) => {
  return (
    <div
      className={cn(
        "absolute rounded-full blur-3xl animate-pulse-slow pointer-events-none",
        "bg-gradient-radial",
        sizeClasses[size],
        colorClasses[color],
        className
      )}
      style={{
        background: `radial-gradient(circle, ${
          color === "primary" ? "hsl(var(--primary) / 0.3)" :
          color === "accent" ? "hsl(var(--accent) / 0.3)" :
          "hsl(280, 70%, 50%, 0.3)"
        } 0%, transparent 70%)`,
      }}
    />
  );
};
