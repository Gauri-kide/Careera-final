// Simple NLP helper utilities for the Careerra backend.
// Currently only provides a keyword extractor using the `compromise` library.

import nlp from 'compromise';

/**
 * Extracts a set of keyword strings from a piece of text.
 *
 * The implementation is lightweight: it uses `compromise` to find nouns and "Topic"
 * tags, normalises them to lower‑case, removes duplicates and very short tokens.
 *
 * @param text Free‑form text (e.g., event description).
 * @returns Array of unique keyword strings.
 */
export function extractKeywordsWithCompromise(text: string): string[] {
  if (!text) return [];

  // Run the text through compromise.
  const doc = nlp(text);

  // Extract nouns and any #Topic matches.
  const nouns = doc.nouns().out('array');
  const topics = doc.match('#Topic').out('array');

  // Combine, deduplicate, lower‑case, and filter very short words.
  const combined = [...nouns, ...topics];
  const unique = Array.from(new Set(combined))
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length > 2);

  return unique;
}

