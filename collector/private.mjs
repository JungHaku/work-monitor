// Keeps private text private: removes secrets when reading, and checks that
// nothing quoted from prompts or video titles ends up on the webapp.

const SECRETS = [
  /-----BEGIN [A-Z ]+-----[\s\S]*?(-----END [A-Z ]+-----|$)/g,
  /\b(sk|pk|rk|ghp|gho|ghs|github_pat|xox[abprs]|glpat|AKIA|AIza|npm|hf)[-_]?[A-Za-z0-9_-]{16,}/g,
  /\beyJ[\w-]+\.[\w-]+\.[\w-]+/g,
  /\b[\w.+-]+@[\w-]+\.[\w.]+\b/g,
  /(?<=\b(pass(word|code|phrase)?|pwd|secret|token|api[ _-]?key|otp|pin)\b\s*(is|:|=)\s*)\S+/gi,
  /(?<=\b[A-Z][A-Z0-9_]{3,}=)\S+/g,
  /(?<=:\/\/[^\s/:@]+:)[^\s/@]+(?=@)/g,
  /\b(?=[\w+/-]*\d)(?=[\w+/-]*[A-Za-z])[\w+/-]{32,}={0,2}/g,
  /\b(?:\d[ -]?){13,19}\b/g,
];

export const removeSecrets = (text) => SECRETS.reduce((kept, secret) => kept.replace(secret, '[removed]'), text);

const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const runs = (list, length) =>
  Array.from({ length: Math.max(0, list.length - length + 1) }, (_, i) => list.slice(i, i + length).join(' '));

/** True if text repeats 6 words in a row from a prompt, or a video's title (4 words in a row, or all of a shorter one). */
export function isQuoting(text, prompts, titles) {
  const written = words(text);
  const has = (length, sources) => {
    const phrases = new Set(runs(written, length));
    return sources.some((source) => runs(words(source), length).some((phrase) => phrases.has(phrase)));
  };
  const shortTitles = titles.filter((title) => [2, 3].includes(words(title).length));
  return has(6, prompts) || has(4, titles) || has(2, shortTitles.filter((t) => words(t).length === 2)) || has(3, shortTitles);
}
