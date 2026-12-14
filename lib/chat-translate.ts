/**
 * Message translation in the prototype uses the browser's own on-device
 * translator where it has one (Chrome and Edge on computers), so no message
 * leaves the machine. Katon AI does it for every device in production.
 */
interface BrowserTranslator {
  translate(text: string): Promise<string>;
}
interface TranslatorFactory {
  create(options: { sourceLanguage: string; targetLanguage: string }): Promise<BrowserTranslator>;
}
interface DetectorFactory {
  create(): Promise<{ detect(text: string): Promise<{ detectedLanguage: string; confidence: number }[]> }>;
}

const api = () => (typeof window === "undefined" ? {} : (window as unknown as { Translator?: TranslatorFactory; LanguageDetector?: DetectorFactory }));

export const canTranslate = () => !!api().Translator && !!api().LanguageDetector;

const translators = new Map<string, Promise<BrowserTranslator>>();

/** The text in the target language, or null when it is already in it. */
export async function translateText(text: string, target: string): Promise<string | null> {
  const { Translator, LanguageDetector } = api();
  if (!Translator || !LanguageDetector) throw new Error("No translator in this browser");
  const source = (await (await LanguageDetector.create()).detect(text))[0]?.detectedLanguage;
  if (!source || source === "und" || source === target) return null;
  const pair = `${source}>${target}`;
  const made = translators.get(pair) ?? Translator.create({ sourceLanguage: source, targetLanguage: target });
  translators.set(pair, made);
  try {
    return await (await made).translate(text);
  } catch (e) {
    translators.delete(pair);
    throw e;
  }
}
