import { cn } from "@/lib/utils";

/** Moving sound bars, shown on someone's video while they talk (spec section 32). */
export function Talking({ className }: { className?: string }) {
  return (
    <span role="img" aria-label="Talking" title="Talking" className={cn("flex h-5 shrink-0 items-center gap-0.5 rounded-full bg-emerald-500 px-1.5", className)}>
      {[0, 0.25, 0.1].map((delay) => (
        <span key={delay} className="h-3 w-0.5 animate-talking rounded-full bg-white" style={{ animationDelay: `-${delay}s` }} />
      ))}
    </span>
  );
}
