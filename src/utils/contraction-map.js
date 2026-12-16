/**
 * contraction-map.js
 * Maps contractions, numbers, and spoken forms to their expanded forms
 * for more accurate string comparison in Speaking/Shadowing exercises.
 */

export const CONTRACTIONS = {
  // Be
  "i'm": ["i am"],
  "you're": ["you are"],
  "he's": ["he is", "he has"],
  "she's": ["she is", "she has"],
  "it's": ["it is", "it has"],
  "we're": ["we are"],
  "they're": ["they are"],
  "that's": ["that is", "that has"],
  "who's": ["who is", "who has"],
  "what's": ["what is", "what has"],
  "where's": ["where is", "where has"],
  "there's": ["there is", "there has"],
  "here's": ["here is"],

  // Have
  "i've": ["i have"],
  "you've": ["you have"],
  "we've": ["we have"],
  "they've": ["they have"],
  "could've": ["could have"],
  "should've": ["should have"],
  "would've": ["would have"],
  "might've": ["might have"],
  "must've": ["must have"],

  // Will
  "i'll": ["i will", "i shall"],
  "you'll": ["you will", "you shall"],
  "he'll": ["he will", "he shall"],
  "she'll": ["she will", "she shall"],
  "it'll": ["it will", "it shall"],
  "we'll": ["we will", "we shall"],
  "they'll": ["they will", "they shall"],
  "that'll": ["that will"],

  // Would/Had
  "i'd": ["i would", "i had"],
  "you'd": ["you would", "you had"],
  "he'd": ["he would", "he had"],
  "she'd": ["she would", "she had"],
  "we'd": ["we would", "we had"],
  "they'd": ["they would", "they had"],

  // Not
  "aren't": ["are not"],
  "can't": ["cannot", "can not"],
  "couldn't": ["could not"],
  "didn't": ["did not"],
  "doesn't": ["does not"],
  "don't": ["do not"],
  "hadn't": ["had not"],
  "hasn't": ["has not"],
  "haven't": ["have not"],
  "isn't": ["is not"],
  "mustn't": ["must not"],
  "needn't": ["need not"],
  "shouldn't": ["should not"],
  "wasn't": ["was not"],
  "weren't": ["were not"],
  "won't": ["will not"],
  "wouldn't": ["would not"],

  // Spoken / Informal Linking
  "gonna": ["going to"],
  "wanna": ["want to"],
  "gotta": ["got to", "have got to"],
  "kinda": ["kind of"],
  "sorta": ["sort of"],
  "lemme": ["let me"],
  "gimme": ["give me"],
  "outta": ["out of"],
  "dunno": ["do not know", "don't know"],
  "ain't": ["am not", "is not", "are not", "has not", "have not"],

  // Us
  "let's": ["let us"]
};

export const NUMBER_WORDS = {
  "0": "zero",
  "1": "one",
  "2": "two",
  "3": "three",
  "4": "four",
  "5": "five",
  "6": "six",
  "7": "seven",
  "8": "eight",
  "9": "nine",
  "10": "ten",
  "11": "eleven",
  "12": "twelve",
  "13": "thirteen",
  "14": "fourteen",
  "15": "fifteen",
  "16": "sixteen",
  "17": "seventeen",
  "18": "eighteen",
  "19": "nineteen",
  "20": "twenty",
  "30": "thirty",
  "40": "forty",
  "50": "fifty",
  "60": "sixty",
  "70": "seventy",
  "80": "eighty",
  "90": "ninety",
  "100": "hundred"
};

/**
 * Lists out token options considering contractions. 
 * E.g., if target string is "dog's", returns ["dogs", "dog is", "dog has"]
 * Or if it's "gonna", returns ["gonna", "going to"]
 * Or if it's a raw string, returns an array of its cleaned components.
 * This is used for generating an index-less flattened array for LCS.
 */
export function expandContractions(text) {
  let processed = text.toLowerCase();
  
  // Straight replace known contractions in text with primary expanding to a list of tokens.
  // Actually, for alignment, we should just map standard things to a normalized format. 
  // We don't map every variation (like "she's" -> both "she is" and "she has"),
  // we just want to ensure we don't penalize. The easiest way is to convert 
  // user transcript into expanded forms or target into expanded forms.
  // We'll provide a helper to normalize an entire string.
  
  // Replace numbers
  Object.keys(NUMBER_WORDS).forEach(num => {
    // replace exact word
    const regex = new RegExp("\\b" + num + "\\b", 'g');
    processed = processed.replace(regex, NUMBER_WORDS[num]);
  });
  
  // Replace common contractions/linking
  Object.keys(CONTRACTIONS).forEach(cont => {
    // use the first expansion (most common, e.g., "i'm" -> "i am")
    const expansion = CONTRACTIONS[cont][0];
    const escaped = cont.replace(/'/g, "\\'");
    const regex = new RegExp("\\b" + escaped + "\\b", 'g');
    processed = processed.replace(regex, expansion);
  });
  
  // Replace any leftover "'s" and "'re"
  processed = processed.replace(/\b're\b/g, " are").replace(/\b's\b/g, " is").replace(/\b've\b/g, " have").replace(/\b'll\b/g, " will");
  
  return processed;
}

/**
 * Normalizes a word by expanding it if it's a contraction or a number.
 * Returns an array of possible normalized words/phrases.
 * @param {string} word - The raw word to normalize.
 * @returns {string[]} An array of variations.
 */
export function expandWordVariations(word) {
  const lower = word.toLowerCase().trim();
  const variations = [lower];

  // If number, add the spelled-out version
  if (NUMBER_WORDS[lower]) {
    variations.push(NUMBER_WORDS[lower]);
  }

  // If contraction/linking, add the expanded forms
  if (CONTRACTIONS[lower]) {
    variations.push(...CONTRACTIONS[lower]);
  }

  // Handle plural possessive or edge cases where 's or 're is attached
  if (!CONTRACTIONS[lower] && lower.endsWith("'s")) {
    const base = lower.slice(0, -2);
    variations.push(base + " is");
    variations.push(base + " has");
  }

  return [...new Set(variations)];
}
