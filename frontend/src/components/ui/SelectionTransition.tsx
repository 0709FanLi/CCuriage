import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Check, Sparkles } from "lucide-react";

interface SelectionTransitionProps {
  isActive: boolean;
  title: string;
  onComplete: () => void;
}

export const SelectionTransition = ({ isActive, title, onComplete }: SelectionTransitionProps) => {
  const [phase, setPhase] = useState<"idle" | "selecting" | "flying" | "done">("idle");

  useEffect(() => {
    if (isActive) {
      setPhase("selecting");
      
      const timer1 = setTimeout(() => setPhase("flying"), 600);
      const timer2 = setTimeout(() => {
        setPhase("done");
        onComplete();
      }, 1200);

      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
      };
    } else {
      setPhase("idle");
    }
  }, [isActive, onComplete]);

  if (phase === "idle" || phase === "done") return null;

  return (
    <div className="fixed inset-0 z-50 pointer-events-none">
      {/* Overlay */}
      <div 
        className={cn(
          "absolute inset-0 bg-background/80 backdrop-blur-sm transition-opacity duration-300",
          phase === "selecting" ? "opacity-100" : "opacity-0"
        )}
      />

      {/* Flying Card */}
      <div
        className={cn(
          "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2",
          "px-8 py-6 rounded-2xl bg-card border border-primary/50 shadow-2xl",
          "transition-all duration-700 ease-out",
          phase === "selecting" && "scale-110 opacity-100",
          phase === "flying" && "!left-16 !top-1/2 scale-75 opacity-0 -translate-x-0"
        )}
        style={{
          boxShadow: "0 0 60px -10px hsl(var(--primary) / 0.5), 0 0 100px -20px hsl(var(--accent) / 0.3)",
        }}
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl gradient-brand flex items-center justify-center animate-pulse">
            <Check className="w-6 h-6 text-primary-foreground" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">已选择</p>
            <p className="font-semibold text-lg text-gradient">{title}</p>
          </div>
          <Sparkles className="w-5 h-5 text-accent animate-spin-slow ml-2" />
        </div>
      </div>

      {/* Particle Trail */}
      {phase === "flying" && (
        <div className="absolute inset-0 overflow-hidden">
          {[...Array(12)].map((_, i) => (
            <div
              key={i}
              className="absolute w-2 h-2 rounded-full"
              style={{
                left: `${50 - i * 4}%`,
                top: `${50 + Math.sin(i) * 5}%`,
                background: `linear-gradient(135deg, hsl(var(--primary)), hsl(var(--accent)))`,
                opacity: 1 - i * 0.08,
                transform: `scale(${1 - i * 0.05})`,
                animation: `fadeOut 0.5s ${i * 0.03}s forwards`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
};
