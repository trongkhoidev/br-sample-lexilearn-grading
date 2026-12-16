import { skills } from '../utils/academic.js';

// Demo attempts and media are scoped to the signed-in account on this browser.
let database;

function openDatabase() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('lexilearn-academic', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('students');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => {
    database = undefined;
    throw error;
  });
  return database;
}

async function studentState(userId, update) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('students', update ? 'readwrite' : 'readonly');
    const store = transaction.objectStore('students');
    const request = store.get(userId);
    let result;
    let failure;
    request.onsuccess = () => {
      const state = request.result || { attempts: {}, mocks: {}, review: {}, goal: {} };
      try {
        result = update ? update(state) : state;
        if (update) store.put(state, userId);
      } catch (error) {
        failure = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(failure || transaction.error || new Error('Không lưu được dữ liệu.'));
    transaction.onerror = () => reject(transaction.error);
  });
}

const day = 86_400_000;
export const errorKey = (skill, question) => `error:${skill}:${question}`;

function schedule(item, correct) {
  item.level = correct ? Math.min((item.level || 0) + 1, 4) : 0;
  item.dueAt = Date.now() + [0, 1, 3, 7, 14][item.level] * day;
}

export const academicService = {
  read: studentState,
  startMock(userId) {
    return studentState(userId, state => {
      const id = crypto.randomUUID();
      state.mocks[id] = { id, createdAt: Date.now(), sections: {} };
      return id;
    });
  },
  start(userId, exam, mode, options = {}) {
    return studentState(userId, state => {
      const { mockId, selection, previous, volume } = options;
      const mock = state.mocks[mockId];
      if (mockId && (!mock || mode !== 'mock' || selection)) throw new Error('Phiên Full Mock không hợp lệ.');
      if (mock) {
        const sequence = skills.slice(0, 3);
        const next = sequence.find(skill => !state.attempts[mock.sections[skill]]?.result) || 'speaking';
        const existing = state.attempts[mock.sections[exam.skill]];
        if (existing) return existing;
        if (exam.skill !== next) throw new Error('Hãy hoàn thành phần thi hiện tại trước.');
      }
      const existing = Object.values(state.attempts).find(attempt =>
        attempt.exam === exam.id && attempt.mode === mode && attempt.mockId === mockId &&
        attempt.selection === selection && attempt.previous === previous && (!attempt.result || mockId)
      );
      if (existing) return existing;
      const startedAt = Date.now();
      const attempt = {
        id: crypto.randomUUID(), exam: exam.id, skill: exam.skill, mode, mockId, selection, previous, volume,
        startedAt, deadline: mode === 'mock' ? startedAt + exam.seconds * 1000 : null,
        answers: {}, notes: {}, marks: {}, highlights: {}, recordings: {}, position: {}
      };
      state.attempts[attempt.id] = attempt;
      if (mock) mock.sections[exam.skill] = attempt.id;
      return attempt;
    });
  },
  update(userId, id, update, { capturedAt = Date.now(), afterDeadline = false } = {}) {
    return studentState(userId, state => {
      const attempt = state.attempts[id];
      if (!attempt || attempt.result || (!afterDeadline && attempt.deadline && capturedAt >= attempt.deadline)) {
        return attempt;
      }
      update(attempt);
      return attempt;
    });
  },
  submit(userId, id, calculate) {
    return studentState(userId, state => {
      const attempt = state.attempts[id];
      if (!attempt.result) {
        attempt.result = { ...calculate(attempt), submittedAt: Date.now() };
        for (const item of attempt.result.items || []) {
          const key = errorKey(attempt.skill, item.n);
          if (attempt.selection === `question-${item.n}` && state.review[key]) {
            schedule(state.review[key], item.correct);
          } else if (!item.correct && String(attempt.answers[item.n] ?? '').trim()) {
            state.review[key] = { type: 'error', attemptId: id, skill: attempt.skill, question: item.n, dueAt: Date.now(), level: 0 };
          }
        }
      }
      return attempt;
    });
  },
  saveError(userId, attempt, question) {
    return studentState(userId, state => {
      const key = errorKey(attempt.skill, question);
      state.review[key] ??= { type: 'error', attemptId: attempt.id, skill: attempt.skill, question, dueAt: Date.now(), level: 0 };
    });
  },
  saveVocabulary(userId, data) {
    return studentState(userId, state => {
      const key = `vocab:${data.attemptId}:${data.question}:${data.phrase.toLowerCase()}`;
      state.review[key] = { ...data, type: 'vocabulary', level: 0, dueAt: Date.now() };
    });
  },
  reviewVocabulary(userId, key, recalled) {
    return studentState(userId, state => {
      const item = state.review[key];
      if (item?.type === 'vocabulary') schedule(item, recalled);
    });
  },
  setGoal(userId, goal) {
    return studentState(userId, state => { state.goal = goal; });
  },
  saveSpeechEvidence(userId, id, index, text) {
    return studentState(userId, state => {
      const result = state.attempts[id].result;
      result.transcripts ??= {};
      result.transcripts[index] = text;
    });
  },
  beginFeedback(userId, id) {
    return studentState(userId, state => {
      const result = state.attempts[id]?.result;
      const feedback = result?.feedback;
      if (!result || feedback?.status === 'graded' || (feedback?.status === 'grading' && feedback.until > Date.now())) {
        return null;
      }
      const token = crypto.randomUUID();
      result.feedback = { status: 'grading', token, until: Date.now() + 180_000 };
      return token;
    });
  },
  feedback(userId, id, token, feedback) {
    return studentState(userId, state => {
      const result = state.attempts[id].result;
      if (result?.feedback?.token === token) {
        result.feedback = feedback;
        result.band = feedback.band ?? null;
      }
      return result;
    });
  }
};
