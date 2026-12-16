/* ============================================
   LexiLearn — Vocabulary Service
   ============================================
   Handles logic for reading vocabulary features.
*/

import { supabaseFetch, supabaseSave, supabaseDelete } from '../core/db.js';
import { getCurrentUser } from '../core/auth.js';

export const vocabularyService = {
  readings: {
    list: () => {
      const user = getCurrentUser();
      if (!user) return [];
      return supabaseFetch('readings', { filters: { user_id: user.id }, order: 'created_at.desc' });
    },
    create: (data) => {
      const user = getCurrentUser();
      return supabaseSave('readings', { ...data, user_id: user?.id });
    },
    delete: (id) => supabaseDelete('readings', id)
  }
};
