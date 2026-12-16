/* ============================================
   LexiLearn — TTS (Text-to-Speech) Service
   ============================================
   Uses the browser's SpeechSynthesis API to read
   sentences aloud for Shadowing & Dictation modes.
   Falls back to audio_url playback when available.
*/

let currentUtterance = null;
let currentAudio = null;

/**
 * Get the best available English voice
 */
function getEnglishVoice(locale = 'en-US') {
  const voices = speechSynthesis.getVoices();
  // Prefer native English voices
  const preferred = voices.find(v => v.lang === locale && !v.localService) 
    || voices.find(v => v.lang === locale)
    || voices.find(v => v.lang.startsWith('en') && !v.localService)
    || voices.find(v => v.lang.startsWith('en'))
    || voices[0];
  return preferred;
}

/**
 * Ensure voices are loaded (they load async in some browsers)
 */
function ensureVoicesLoaded() {
  return new Promise((resolve) => {
    const voices = speechSynthesis.getVoices();
    if (voices.length > 0) {
      resolve(voices);
      return;
    }
    speechSynthesis.addEventListener('voiceschanged', () => {
      resolve(speechSynthesis.getVoices());
    }, { once: true });
    // Fallback timeout
    setTimeout(() => resolve(speechSynthesis.getVoices()), 1000);
  });
}

export const ttsService = {
  /**
   * Check if TTS is supported in the current browser
   */
  isSupported() {
    return 'speechSynthesis' in window;
  },

  /**
   * Get all available voices
   */
  async getVoices() {
    await ensureVoicesLoaded();
    return speechSynthesis.getVoices();
  },

  /**
   * Speak a text string using SpeechSynthesis
   * @param {string} text - Text to speak
   * @param {object} options - { rate, pitch, volume, voice, onEnd, onStart, onBoundary }
   * @returns {Promise} Resolves when speech completes
   */
  speak(text, options = {}) {
    return new Promise(async (resolve, reject) => {
      if (!this.isSupported()) {
        reject(new Error('SpeechSynthesis not supported in this browser'));
        return;
      }

      // Stop any current speech
      this.stop();

      await ensureVoicesLoaded();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = options.rate || 1.0;
      utterance.pitch = options.pitch || 1.0;
      utterance.volume = options.volume || 1.0;
      utterance.voice = getEnglishVoice(options.voice || 'en-US');

      utterance.onstart = () => {
        if (options.onStart) options.onStart();
      };

      utterance.onend = () => {
        currentUtterance = null;
        if (options.onEnd) options.onEnd();
        resolve();
      };

      utterance.onerror = (e) => {
        currentUtterance = null;
        if (e.error !== 'interrupted') {
          reject(new Error(`TTS Error: ${e.error}`));
        } else {
          resolve(); // interrupted is normal when we call stop()
        }
      };

      utterance.onboundary = (e) => {
        if (options.onBoundary) options.onBoundary(e);
      };

      currentUtterance = utterance;
      speechSynthesis.speak(utterance);
    });
  },

  /**
   * Speak a sentence with difficulty-based rate
   * @param {string} text - Sentence text
   * @param {string} difficulty - 'easy' | 'normal' | 'hard'
   * @param {object} options - Additional options
   */
  speakSentence(text, difficulty = 'normal', options = {}) {
    const rateMap = {
      easy: 0.8,
      normal: 1.0,
      hard: 1.15,
    };
    return this.speak(text, {
      ...options,
      rate: rateMap[difficulty] || 1.0,
    });
  },

  /**
   * Play audio from a URL (for pre-uploaded audio files)
   * @param {string} url - Audio file URL
   * @param {object} options - { startTime, endTime, rate, onEnd }
   * @returns {Promise}
   */
  playAudioUrl(url, options = {}) {
    return new Promise((resolve, reject) => {
      this.stop();

      const audio = new Audio(url);
      audio.playbackRate = options.rate || 1.0;

      if (options.startTime != null) {
        audio.currentTime = options.startTime;
      }

      audio.onended = () => {
        currentAudio = null;
        if (options.onEnd) options.onEnd();
        resolve();
      };

      audio.onerror = (e) => {
        currentAudio = null;
        reject(new Error('Audio playback error'));
      };

      // Auto-stop at endTime
      if (options.endTime != null) {
        audio.ontimeupdate = () => {
          if (audio.currentTime >= options.endTime) {
            audio.pause();
            audio.ontimeupdate = null;
            currentAudio = null;
            if (options.onEnd) options.onEnd();
            resolve();
          }
        };
      }

      currentAudio = audio;
      audio.play().catch(reject);
    });
  },

  /**
   * Play a sentence - uses audio_url if available, otherwise TTS
   * @param {object} sentence - { start, end, text }
   * @param {object} content - The listening_content row (may have audio_url)
   * @param {string} difficulty - 'easy' | 'normal' | 'hard'
   * @param {object} options - { onEnd, onStart }
   */
  playSentence(sentence, content, difficulty = 'normal', options = {}) {
    const rateMap = { easy: 0.8, normal: 1.0, hard: 1.15 };
    const rate = rateMap[difficulty] || (content?.tts_rate || 1.0);

    if (content?.audio_url) {
      return this.playAudioUrl(content.audio_url, {
        startTime: sentence.start,
        endTime: sentence.end,
        rate,
        onEnd: options.onEnd,
      });
    }

    return this.speak(sentence.text, {
      rate,
      voice: content?.tts_voice || 'en-US',
      onEnd: options.onEnd,
      onStart: options.onStart,
    });
  },

  /**
   * Stop all current speech and audio playback
   */
  stop() {
    if (currentUtterance) {
      speechSynthesis.cancel();
      currentUtterance = null;
    }
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
  },

  /**
   * Check if currently speaking/playing
   */
  isSpeaking() {
    return speechSynthesis.speaking || (currentAudio && !currentAudio.paused);
  },

  /**
   * Estimate the duration of a sentence for TTS (rough heuristic)
   * @param {string} text - The text to estimate
   * @param {string} difficulty - Affects rate
   * @returns {number} Estimated seconds
   */
  estimateDuration(text, difficulty = 'normal') {
    const wordsPerMinute = { easy: 100, normal: 130, hard: 155 };
    const wpm = wordsPerMinute[difficulty] || 130;
    const wordCount = text.split(/\s+/).length;
    return Math.max(2, Math.ceil((wordCount / wpm) * 60));
  },
};
