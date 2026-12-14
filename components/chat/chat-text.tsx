import { Fragment } from "react";
import { parseMessage, type Inline } from "@/lib/chat";

/** A message's text with its formatting. What people write is never translated by the interface. */
export function ChatText({ body }: { body: string }) {
  return (
    <div className="space-y-1.5 text-sm leading-relaxed break-words" data-no-translate>
      {parseMessage(body).map((b, i) =>
        b.kind === "code" ? (
          <pre key={i} className="overflow-x-auto rounded-lg border bg-muted/60 p-2.5 font-mono text-xs">
            {b.text}
          </pre>
        ) : b.kind === "list" ? (
          <ul key={i} className="list-disc space-y-0.5 pl-5">
            {b.items.map((x, j) => (
              <li key={j}>{inline(x)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            {b.lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}

const inline = (parts: Inline[]) =>
  parts.map((x, i) =>
    x.kind === "bold" ? (
      <strong key={i}>{x.text}</strong>
    ) : x.kind === "italic" ? (
      <em key={i}>{x.text}</em>
    ) : x.kind === "code" ? (
      <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
        {x.text}
      </code>
    ) : x.kind === "link" ? (
      <a key={i} href={x.href} target="_blank" rel="noreferrer noopener" className="text-primary underline underline-offset-2">
        {x.text}
      </a>
    ) : (
      <Fragment key={i}>{x.text}</Fragment>
    ),
  );
