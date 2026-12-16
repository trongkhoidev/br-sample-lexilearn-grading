/* ============================================
   LexiLearn — Classroom Service
   ============================================
   Handles classrooms, assignments, and students.
*/

import { supabaseFetch, supabaseSave, supabaseDelete, supabaseDeleteWhere } from '../core/db.js';
import { getCurrentUser } from '../core/auth.js';

export const classroomService = {
  classrooms: {
    listByTeacher: (teacherId) => supabaseFetch('classrooms', { filters: { teacher_id: teacherId }, order: 'created_at.desc' }),
    listForStudent: (studentId) => supabaseFetch('classroom_members', {
      select: 'classrooms:classroom_id(*)',
      filters: { student_id: studentId, status: 'eq.active' }
    }),
    get: (id) => supabaseFetch('classrooms', { filters: { id } }).then(res => res[0]),
    create: (data) => supabaseSave('classrooms', { created_at: new Date().toISOString(), ...data }),
    update: (id, data) => supabaseSave('classrooms', { updated_at: new Date().toISOString(), ...data, id }, true),
  },

  members: {
    listByClassroom: (classroomId) => supabaseFetch('classroom_members', {
      select: '*, profile:student_id(full_name,email,role,phone)',
      filters: { classroom_id: classroomId }
    }),
    addStudent: (data) => supabaseSave('classroom_members', {
      ...data,
      status: data.status || 'active',
      joined_at: new Date().toISOString()
    }),
    updateStatus: (id, status) => supabaseSave('classroom_members', { id, status }, true),
    removeStudent: (id) => supabaseDelete('classroom_members', id),
  },

  materials: {
    folders: {
      listRootForTeacher: (teacherId, classroomId = null) =>
        supabaseFetch('material_folders', {
          filters: {
            teacher_id: teacherId,
            classroom_id: classroomId || 'is.null',
            parent_id: 'is.null'
          },
          order: 'created_at.asc'
        }),
      listChildren: (parentId) =>
        supabaseFetch('material_folders', {
          filters: { parent_id: parentId },
          order: 'created_at.asc'
        }),
      create: (data) => supabaseSave('material_folders', {
        ...data,
        created_at: new Date().toISOString()
      }),
    },
    getStudentAllowedMaterials: async (studentId) => {
      const memberships = await supabaseFetch('classroom_members', {
        select: 'classroom_id',
        filters: { student_id: studentId, status: 'eq.active' }
      }).catch(() => []);
      
      const classroomIds = memberships.map(m => m.classroom_id).filter(Boolean);
      if (classroomIds.length === 0) return [];

      const rows = await Promise.all(classroomIds.map(cId => 
        supabaseFetch('material_classrooms', { filters: { classroom_id: cId } }).catch(() => [])
      ));
      
      return [...new Set(rows.flat().map(r => r.material_id))];
    },
    items: {
      listByFolder: (folderId) =>
        supabaseFetch('materials', {
          filters: { folder_id: folderId === null ? 'is.null' : folderId },
          order: 'created_at.desc'
        }),
      listRootForTeacher: (teacherId) =>
        supabaseFetch('materials', {
          filters: { teacher_id: teacherId, folder_id: 'is.null' },
          order: 'created_at.desc'
        }),
      create: (data) => supabaseSave('materials', {
        ...data,
        created_at: new Date().toISOString()
      }),
      update: (id, data) => supabaseSave('materials', { ...data, id, updated_at: new Date().toISOString() }, true),
    },
    progress: {
      get: (studentId, materialId) => 
        supabaseFetch('student_material_progress', { filters: { student_id: studentId, material_id: materialId } }).then(res => res[0]),
      update: (data) => 
        supabaseSave('student_material_progress', { ...data, updated_at: new Date().toISOString() }, !!data.id),
      listByStudent: (studentId) =>
        supabaseFetch('student_material_progress', { filters: { student_id: studentId } })
    },
    notes: {
      listByMaterial: (materialId, studentId) => 
        supabaseFetch('material_notes', { filters: { material_id: materialId, student_id: studentId }, order: 'updated_at.desc' }),
      create: (data) => 
        supabaseSave('material_notes', { ...data, updated_at: new Date().toISOString() })
    }
  },

  materialClassrooms: {
    listByMaterial: (materialId) =>
      supabaseFetch('material_classrooms', { filters: { material_id: materialId }, order: 'created_at.asc' }),
    createMany: (rows) => Promise.all((rows || []).map(r => supabaseSave('material_classrooms', r))),
    setForMaterial: async (materialId, classroomIds) => {
      const desired = new Set((classroomIds || []).map(String));
      const existing = await supabaseFetch('material_classrooms', { filters: { material_id: materialId } }).catch(() => []);

      const toDelete = (existing || []).filter(r => !desired.has(String(r.classroom_id)));
      await Promise.all(toDelete.map(r => supabaseDeleteWhere('material_classrooms', { material_id: `eq.${materialId}`, classroom_id: `eq.${r.classroom_id}` })));

      const toUpsert = [...desired].map(classroom_id => ({ material_id: materialId, classroom_id }));
      await Promise.all(toUpsert.map(r => supabaseSave('material_classrooms', r)));
      return toUpsert;
    }
  },

  assignments: {
    listByClassroom: (classroomId) =>
      supabaseFetch('assignments', {
        filters: { classroom_id: classroomId },
        order: 'created_at.desc'
      }),
    get: (id) => supabaseFetch('assignments', { filters: { id } }).then(res => res[0]),
    create: (data) => supabaseSave('assignments', {
      ...data,
      created_at: new Date().toISOString()
    }),
    update: (id, data) => supabaseSave('assignments', { ...data, id, updated_at: new Date().toISOString() }, true),
  },

  submissions: {
    listByAssignment: (assignmentId) =>
      supabaseFetch('submissions', {
        filters: { assignment_id: assignmentId },
        order: 'created_at.desc'
      }),
    listByStudent: (studentId) =>
      supabaseFetch('submissions', {
        filters: { student_id: studentId },
        order: 'created_at.desc'
      }),
    get: (id) => supabaseFetch('submissions', { filters: { id } }).then(res => res[0]),
    createOrUpdate: (data) => supabaseSave('submissions', data, !!data.id),
    answers: {
      listBySubmission: (submissionId) =>
        supabaseFetch('submission_answers', {
          filters: { submission_id: submissionId },
          order: 'question_index.asc'
        }),
      upsertMany: (rows) => Promise.all(rows.map((row) => supabaseSave('submission_answers', row))),
    },
    writing: {
      listByTeacher: (teacherId) => supabaseFetch('writing_submissions', {
        select: '*, submissions!inner(student_id, assignment_id, profiles(full_name))',
        filters: { 'submissions.assignments.teacher_id': teacherId }
      }),
      get: (id) => supabaseFetch('writing_submissions', { filters: { id } }).then(res => res[0]),
      update: (id, data) => supabaseSave('writing_submissions', { ...data, id, updated_at: new Date().toISOString() }, true),
    },
    speaking: {
      listByTeacher: (teacherId) => supabaseFetch('speaking_submissions', {
        select: '*, submissions!inner(student_id, assignment_id, profiles(full_name))',
        filters: { 'submissions.assignments.teacher_id': teacherId }
      }),
      get: (id) => supabaseFetch('speaking_submissions', { filters: { id } }).then(res => res[0]),
      update: (id, data) => supabaseSave('speaking_submissions', { ...data, id, updated_at: new Date().toISOString() }, true),
    }
  },

  announcements: {
    listByClassroom: (classroomId) =>
      supabaseFetch('announcements', {
        filters: { classroom_id: classroomId },
        order: 'created_at.desc'
      }),
    create: (data) => supabaseSave('announcements', {
      ...data,
      created_at: new Date().toISOString()
    }),
  },

  feedback: {
    comments: {
      listBySubmission: (submissionId) =>
        supabaseFetch('comments', {
          select: '*, profile:user_id(full_name,role)',
          filters: { submission_id: submissionId },
          order: 'created_at.asc'
        }),
      create: (data) => supabaseSave('comments', {
        ...data,
        created_at: new Date().toISOString()
      }),
    }
  }
};
