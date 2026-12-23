"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { splitTags } from "@/lib/tags";

export { splitTags };

/**
 * Words typed as separate tags: a comma or Enter turns what was typed into a
 * tag, Backspace in the empty box takes the last one off, and leaving the box
 * keeps what was typed. The value stays one comma-separated text
 * ("ICT, Mathematics"), so what is saved does not change.
 */
export function TagInput({
  id,
  value,
  onChange,
  placeholder,
  invalid,
  className,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  invalid?: boolean;
  className?: string;
}) {
  const tags = splitTags(value);
  const [draft, setDraft] = useState("");
  const save = (next: string[]) => onChange(next.join(", "));
  const commit = (text: string) => {
    const added = splitTags(text);
    if (added.length) save(splitTags([...tags, ...added].join(",")));
    setDraft("");
  };

  return (
    <div
      className={cn(
        "flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-lg border border-input bg-transparent px-2 py-1 text-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30",
        invalid && "border-destructive ring-3 ring-destructive/20",
        className,
      )}
      onClick={(e) => (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.focus()}
    >
      {tags.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium" data-no-translate>
          {tag}
          <button
            type="button"
            className="rounded-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            aria-label={`Remove ${tag}`}
            title={`Remove ${tag}`}
            onClick={(e) => {
              e.stopPropagation();
              save(tags.filter((t) => t !== tag));
            }}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={draft}
        aria-invalid={invalid || undefined}
        placeholder={tags.length ? undefined : placeholder}
        className="min-w-24 flex-1 bg-transparent py-1 outline-none placeholder:text-muted-foreground"
        onChange={(e) => {
          const text = e.target.value;
          // A comma (typed or pasted) ends a tag; whatever follows the last comma is still being typed.
          if (text.includes(",")) {
            const parts = text.split(",");
            commit(parts.slice(0, -1).join(","));
            setDraft(parts[parts.length - 1]!.trimStart());
          } else setDraft(text);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && draft.trim()) {
            e.preventDefault();
            commit(draft);
          } else if (e.key === "Backspace" && !draft && tags.length) {
            save(tags.slice(0, -1));
          }
        }}
        onBlur={() => draft.trim() && commit(draft)}
      />
    </div>
  );
}
