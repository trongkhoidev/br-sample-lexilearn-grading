/**
 * LexiLearn — Embedding Utilities
 * Handles OpenAI vector embeddings for relevance checking (Gatekeeper).
 */

import { callEmbeddingAI } from '../services/ai-gateway.service.js';

// In-memory cache to save tokens if the same text is checked multiple times
const embeddingCache = new Map();

/**
 * Gets the vector embedding for a given text.
 */
export async function getEmbedding(text) {
  const cleanText = text.trim();
  if (embeddingCache.has(cleanText)) {
    return embeddingCache.get(cleanText);
  }

  const embedding = await callEmbeddingAI(cleanText);
  
  // Cap cache size to 100 entries
  if (embeddingCache.size > 100) {
    const firstKey = embeddingCache.keys().next().value;
    embeddingCache.delete(firstKey);
  }
  
  embeddingCache.set(cleanText, embedding);
  return embedding;
}

/**
 * Calculates cosine similarity between two vectors.
 */
export function cosineSimilarity(vecA, vecB) {
  if (vecA.length !== vecB.length) return 0;
  
  let dotProduct = 0;
  let mA = 0;
  let mB = 0;
  
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    mA += vecA[i] * vecA[i];
    mB += vecB[i] * vecB[i];
  }
  
  mA = Math.sqrt(mA);
  mB = Math.sqrt(mB);
  
  if (mA * mB === 0) return 0;
  
  return dotProduct / (mA * mB);
}
