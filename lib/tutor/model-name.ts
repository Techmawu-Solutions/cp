const MAKERS: Record<string, string> = { anthropic: "Anthropic", google: "Google", openai: "OpenAI", deepseek: "DeepSeek", meta: "Meta", "meta-llama": "Meta", mistralai: "Mistral" };
const WORDS: Record<string, string> = { gpt: "GPT", deepseek: "DeepSeek" };

/** "anthropic/claude-haiku-5.5" as people say it: "Claude Haiku 5.5 (Anthropic)". */
export function modelName(id: string): string {
  const slash = id.indexOf("/");
  const maker = slash < 0 ? "" : id.slice(0, slash);
  const name = id
    .slice(slash + 1)
    .split("-")
    .map((w) => WORDS[w] ?? w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  return maker ? `${name} (${MAKERS[maker] ?? maker})` : name;
}
