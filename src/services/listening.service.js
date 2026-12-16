import { supabaseFetch, supabaseSave, supabaseDelete, supabaseUpload } from '../core/db.js';

export const listeningService = {
  // CONTENT
  async listContent({ band, topic, type, limit = 500 } = {}) {
    const filters = {};
    if (band) filters.band_level = band;
    if (topic) filters.topic = topic;
    
    let result = await supabaseFetch('listening_content', {
      select: '*',
      filters,
      order: 'band_level',
      ascending: true,
      limit
    });

    if (type) {
      const prefix = type === 'shadowing' ? 'Shadowing:' : 'Dictation:';
      result = (result || []).filter(item => item.title && item.title.startsWith(prefix));
    }
    
    return result;
  },

  async listContentByType(mediaType, { band, topic, limit = 50 } = {}) {
    const filters = { media_type: mediaType };
    if (band) filters.band_level = band;
    if (topic) filters.topic = topic;
    
    return await supabaseFetch('listening_content', {
      select: '*',
      filters,
      order: 'band_level',
      ascending: true,
      limit
    });
  },

  async listTopics() {
    const all = await supabaseFetch('listening_content', {
      select: 'topic',
    });
    return [...new Set((all || []).map(r => r.topic).filter(Boolean))].sort();
  },

  async getContent(id) {
    const list = await supabaseFetch('listening_content', {
      select: '*',
      filters: { id }
    });
    return list?.[0] || null;
  },

  // SESSIONS
  async createSession(data) {
    return await supabaseSave('listening_practice_sessions', data);
  },

  async updateSession(id, data) {
    return await supabaseSave('listening_practice_sessions', { id, ...data }, true);
  },

  async getSession(id) {
    const list = await supabaseFetch('listening_practice_sessions', {
      select: '*, shadow_records:shadowing_records(*), dictation_records:dictation_records(*)',
      filters: { id }
    });
    return list?.[0] || null;
  },

  async listUserSessions(userId, mode = null) {
    const filters = { user_id: userId };
    if (mode) filters.mode = mode;
    
    return await supabaseFetch('listening_practice_sessions', {
      select: '*, content:listening_content(title, band_level, topic)',
      filters,
      order: 'started_at',
      ascending: false
    });
  },

  // SHADOWING RECORDS
  async saveShadowingRecord(data) {
    return await supabaseSave('shadowing_records', data);
  },

  async getShadowingRecords(sessionId) {
    return await supabaseFetch('shadowing_records', {
      select: '*',
      filters: { session_id: sessionId },
      order: 'sentence_index',
      ascending: true
    });
  },

  // DICTATION RECORDS
  async saveDictationRecord(data) {
    return await supabaseSave('dictation_records', data);
  },

  async getDictationRecords(sessionId) {
    return await supabaseFetch('dictation_records', {
      select: '*',
      filters: { session_id: sessionId },
      order: 'sentence_index',
      ascending: true
    });
  },

  // PROGRESS
  async getProgress(userId, mode = 'overall') {
    const list = await supabaseFetch('listening_progress', {
      select: '*',
      filters: { user_id: userId, mode }
    });
    return list?.[0] || null;
  },

  async updateProgress(userId, mode, data) {
    // Check if progress row exists
    const existing = await this.getProgress(userId, mode);
    if (!existing) {
      return await supabaseSave('listening_progress', {
        user_id: userId,
        mode,
        ...data
      });
    } else {
      return await supabaseSave('listening_progress', {
        id: existing.id,
        ...data
      }, true);
    }
  },

  // MEDIA UPLOAD
  async uploadRecording(sessionId, index, blob) {
    const fileName = `shadow_${sessionId}_sent${index}_${Date.now()}.webm`;
    const path = `listening-shadowing/${sessionId}/${fileName}`;
    await supabaseUpload('exam-pdfs', path, blob); // Use existing bucket or 'listening-media'
    
    const { SUPABASE_URL } = await import('../core/db.js');
    return `${SUPABASE_URL}/storage/v1/object/public/exam-pdfs/${path}`;
  }
};
