/**
 * LexiLearn — String Similarity Utilities
 * Provides Levenshtein distance, word-by-word diffing, 
 * and similarity scoring for Speaking and Listening modules.
 */

import { escapeHtml } from './helpers.js';
import { expandWordVariations, expandContractions } from './contraction-map.js';

/**
 * Standard Levenshtein distance algorithm.
 * Measures the minimum number of single-character edits needed.
 */
export function levenshteinDistance(a, b) {
  const matrix = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }

  return matrix[b.length][a.length];
}

/**
 * Normalizes a string for comparison by removing punctuation and extra whitespace.
 */
export function normalizeText(text) {
  return text.toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()'"]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

/**
 * Calculates a similarity percentage between two strings.
 */
export function similarityPercent(original, user) {
  const normOrig = normalizeText(original);
  const normUser = normalizeText(user);

  if (!normOrig || !normUser) return 0;
  if (normOrig === normUser) return 100;

  const distance = levenshteinDistance(normOrig, normUser);
  const maxLength = Math.max(normOrig.length, normUser.length);

  return Math.max(0, Math.round((1 - distance / maxLength) * 100));
}

/**
 * Normalizes a string for strict comparison.
 */
export function normalizeForComparison(word) {
  return word.toLowerCase().replace(/[^\w]/g, '');
}

/**
 * Performs a strict word-by-word diff analysis using LCS (Longest Common Subsequence).
 * Uses expanded variations for contractions and numbers.
 * @param {string} original - The target sentence.
 * @param {string} user - The user transcript.
 * @returns {object} { segments: Array, accuracy: number, exactMatches: number }
 */
export function strictWordCompare(original, user) {
  // Normalize entire strings first to handle contractions and linking globally
  const expandedOrig = expandContractions(original);
  const expandedUser = expandContractions(user);

  const oWordsRaw = original.trim().split(/\s+/);
  const oWordsExpanded = expandedOrig.trim().split(/\s+/).filter(Boolean);
  const uWordsExpanded = expandedUser.trim().split(/\s+/).filter(Boolean);

  // 1. Prepare normalized target arrays
  // Note: We use the expanded tokens for matching, but keep reference to original counts
  const targetTokens = oWordsExpanded.map(w => ({
    originalToken: w, // The expanded version
    clean: normalizeForComparison(w)
  }));

  const userTokens = uWordsExpanded.map(w => ({
    originalToken: w,
    clean: normalizeForComparison(w)
  }));

  // 2. Compute LCS DP Matrix
  const m = targetTokens.length;
  const n = userTokens.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (targetTokens[i - 1].clean === userTokens[j - 1].clean) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  // 3. Backtrack to find alignment
  let i = m, j = n;
  const alignment = []; // stores matched pairs or unmatches

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && targetTokens[i - 1].clean === userTokens[j - 1].clean) {
      alignment.unshift({
        type: 'correct',
        text: targetTokens[i - 1].originalToken,
        userText: userTokens[j - 1].originalToken,
        targetIdx: i - 1,
        userIdx: j - 1
      });
      i--; j--;
      continue;
    }
    
    // Determine path based on DP table to minimize errors
    if (i > 0 && (j === 0 || dp[i - 1][j] >= dp[i][j - 1])) {
      // Missing word in user transcript
      alignment.unshift({
        type: 'missing',
        text: targetTokens[i - 1].originalToken,
        targetIdx: i - 1,
        userIdx: null
      });
      i--;
    } else {
      // Extra word in user transcript
      alignment.unshift({
        type: 'extra',
        text: null,
        userText: userTokens[j - 1].originalToken,
        targetIdx: null,
        userIdx: j - 1
      });
      j--;
    }
  }

  // 4. Transform alignment into contiguous segments for display, 
  // linking missing target words with extra user words as "wrong" replacements
  const segments = [];
  let exactMatches = 0;

  for (let k = 0; k < alignment.length; k++) {
    const item = alignment[k];
    if (item.type === 'correct') {
      segments.push(item);
      exactMatches++;
    } else if (item.type === 'missing') {
      // Look ahead to see if the next item is 'extra' (a direct mistranscription)
      if (k + 1 < alignment.length && alignment[k+1].type === 'extra') {
        segments.push({
          type: 'wrong',
          text: item.text,
          userText: alignment[k+1].userText,
          targetIdx: item.targetIdx,
          userIdx: alignment[k+1].userIdx
        });
        k++; // skip the 'extra'
      } else {
        segments.push(item);
      }
    } else if (item.type === 'extra') {
      segments.push(item);
    }
  }

  // Ensure every original word is accounted for at least as missing or wrong
  // Final segments for UI rendering needs to handle the mapping back to raw tokens better?
  // Let's keep it simple: the segments now refer to EXPANDED words.
  const accuracy = m > 0 ? (exactMatches / m) * 100 : 0;

  return { segments, accuracy, exactMatches, expandedOrigWords: oWordsExpanded };
}

/**
 * Generates diffed HTML by mapping strict comparison back to original words.
 * This ensures the UI remains recognizable to the user.
 */
export function createDiffHtml(original, user) {
  const { segments, expandedOrigWords } = strictWordCompare(original, user);

  // For the UI, we may prefer to show segments based on the original words if possible.
  // But LCS on expanded text changes the token count.
  // The simplest professional UI approach is to show the EXPANDED diff if it matches, 
  // or show the original words with markings.
  // Given the "Shadowing" context, users expect to see their transcript compared.
  
  return segments.map(seg => {
    switch (seg.type) {
      case 'correct':
        return `<span class="word-diff word-correct">${escapeHtml(seg.userText || seg.text)}</span>`;
      case 'missing':
        return `<span class="word-diff word-missing">${escapeHtml(seg.text)}</span>`;
      case 'wrong':
        return `<span class="word-diff word-wrong">${escapeHtml(seg.userText)}</span> <span class="text-[10px] text-slate-400">(${escapeHtml(seg.text)})</span>`;
      case 'extra':
        return `<span class="word-diff word-extra">${escapeHtml(seg.userText)}</span>`;
      default:
        return escapeHtml(seg.text);
    }
  }).join(' ');
}
