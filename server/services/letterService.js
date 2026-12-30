'use strict';

const letterRepo = require('../repo/letterRepo');
const workflowRepo = require('../repo/workflowRepo');
const numberRepo = require('../repo/numberRepo');
const auditRepo = require('../repo/auditRepo');
const notificationRepo = require('../repo/inboxRepo');

const STATUS_TRANSITIONS = {
  draft:    ['submitted'],
  submitted:['approved', 'draft'],   // approved, rejected/returned → draft
  approved: ['registered'],
  registered:['dispatched'],
  dispatched:['responded'],
  responded:['archived'],
  archived: [],
  cancelled: [],
};

const REJECTION_PATH = 'draft';   // rejected/returned letters go back to draft
const VALID_CANCEL_STATUSES = ['draft', 'submitted', 'approved', 'registered', 'dispatched', 'responded'];

/**
 * Create a new letter.
 */
function createLetter(data, userId, ipAddress, userAgent) {
  const letter = letterRepo.create(data, userId);

  auditRepo.record({
    entityType: 'letter',
    entityId: letter.id,
    action: 'LETTER_CREATED',
    actorId: userId,
    actorRole: data.roleId,
    payload: {
      type: letter.type,
      subject: letter.subject_fa,
      status: letter.status,
    },
    ipAddress,
    userAgent,
  });

  return letter;
}

/**
 * Update a letter (only allowed in draft or submitted status for content changes).
 */
function updateLetter(id, data, userId, ipAddress, userAgent) {
  const letter = letterRepo.findById(id);
  if (!letter) throw new Error('Letter not found');
  if (!['draft', 'submitted'].includes(letter.status)) {
    throw new Error(`Letter in status "${letter.status}" cannot be edited`);
  }

  const updated = letterRepo.update(id, data, userId);

  auditRepo.record({
    entityType: 'letter',
    entityId: id,
    action: 'LETTER_UPDATED',
    actorId: userId,
    actorRole: data.roleId,
    payload: {
      changes: Object.keys(data),
      version: updated ? updated.version : letter.version + 1,
      status: updated ? updated.status : letter.status,
    },
    ipAddress,
    userAgent,
  });

  return updated;
}

/**
 * Submit a letter for workflow processing.
 * - Freezes content
 * - Creates or attaches a workflow instance
 * - Moves to 'submitted' status
 */
function submitLetter(id, userId, ipAddress, userAgent, roleId) {
  const letter = letterRepo.findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'draft') {
    throw new Error(`Cannot submit letter in status: ${letter.status}`);
  }

  // Submit the letter
  const submitted = letterRepo.submit(id, userId);

  // Determine workflow
  let workflowDef = null;
  if (letter.type === 'outgoing') {
    workflowDef = workflowRepo.findDefinitionByCode('wd-outgoing');
  } else if (letter.type === 'incoming') {
    workflowDef = workflowRepo.findDefinitionByCode('wd-incoming');
  }

  // Create workflow instance if a workflow is bound
  let workflowInstance = null;
  if (workflowDef) {
    workflowInstance = workflowRepo.createInstance(id, workflowDef.id);
    // Initialize step instances
    workflowRepo.createStepInstances(workflowInstance.id, workflowDef.steps_json);
    // Activate first step
    if (workflowDef.steps_json.length > 0) {
      workflowRepo.activateStep(workflowInstance.id, 0, userId);
    }
    // Update instance to point to first step
    workflowRepo.advanceStepInstance(workflowInstance.id, 0, 0);
  }

  // Create a task for the first workflow step if assigned
  if (workflowInstance && workflowDef.steps_json.length > 0) {
    const firstStep = workflowDef.steps_json[0];
    if (firstStep.assignedTo) {
      require('../repo/taskRepo').create({
        letterId: id,
        assignedTo: firstStep.assignedTo,
        assignedBy: userId,
        type: firstStep.type === 'approval' ? 'approval' : firstStep.type === 'signature' ? 'signature' : 'action',
        title: `پردازش مرحله ${firstStep.type}: ${letter.subject_fa}`,
        description: firstStep.name,
        deadlineAt: firstStep.deadlineHours ? new Date(Date.now() + firstStep.deadlineHours * 3600000).toISOString() : null,
      });
    }
  }

  // Audit
  auditRepo.record({
    entityType: 'letter',
    entityId: id,
    action: 'LETTER_SUBMITTED',
    actorId: userId,
    actorRole: roleId,
    payload: {
      status: 'submitted',
      workflowInstanceId: workflowInstance ? workflowInstance.id : null,
      workflowDefCode: workflowDef ? workflowDef.code : null,
    },
    ipAddress,
    userAgent,
  });

  // Notification to first approver if assigned
  if (workflowInstance && workflowDef.steps_json.length > 0) {
    const firstStep = workflowDef.steps_json[0];
    if (firstStep.assignedTo) {
      notificationRepo.createNotification({
        userId: firstStep.assignedTo,
        type: 'workflow_step',
        title: 'دریافت درخواست تایید',
        message: `درخواست تایید پرونده "${letter.subject_fa}" برای شما ارسال شد.`,
        entityType: 'letter',
        entityId: id,
      });
    }
  }

  return { letter: submitted, workflowInstance };
}

/**
 * Approve a letter at a workflow step.
 */
function approveLetter(id, userId, comment, ipAddress, userAgent, roleId) {
  const letter = letterRepo.findById(id);
  if (!letter) throw new Error('Letter not found');
  if (!['submitted', 'approved'].includes(letter.status)) {
    throw new Error(`Cannot approve letter in status: ${letter.status}`);
  }

  // Find and complete the active workflow step
  const wi = workflowRepo.findInstanceByLetterId(id);
  if (wi && wi.current_step_index < wi.steps.length) {
    const step = wi.steps[wi.current_step_index];
    if (step && (step.assigned_to === userId || step.assigned_role === roleId)) {
      workflowRepo.completeStep(step.id, userId, 'approved', comment || null);
    }
  }

  // Advance workflow if applicable
  if (wi) {
    const nextIndex = wi.current_step_index + 1;
    if (nextIndex < wi.steps.length) {
      workflowRepo.advanceStepInstance(wi.id, nextIndex, nextIndex);
      workflowRepo.activateStep(wi.id, nextIndex, userId);
      // Create task for next step
      const nextStep = wi.steps[nextIndex];
      if (nextStep && nextStep.assigned_to) {
        require('../repo/taskRepo').create({
          letterId: id,
          assignedTo: nextStep.assigned_to,
          assignedBy: userId,
          type: nextStep.type === 'approval' ? 'approval' : nextStep.type === 'signature' ? 'signature' : 'action',
          title: `تایید: ${letter.subject_fa}`,
          description: nextStep.name,
          deadlineAt: nextStep.deadlineHours ? new Date(Date.now() + nextStep.deadlineHours * 3600000).toISOString() : null,
        });
      }
    } else {
      // Workflow complete
      workflowRepo.updateInstanceStatus(wi.id, 'completed');
    }
  }

  const updated = letterRepo.approve(id, userId);

  auditRepo.record({
    entityType: 'letter',
    entityId: id,
    action: 'LETTER_APPROVED',
    actorId: userId,
    actorRole: roleId,
    payload: {
      status: 'approved',
      comment,
      workflowInstanceId: wi ? wi.id : null,
    },
    ipAddress,
    userAgent,
  });

  // Notify accountable user
  if (letter.accountable_user_id && letter.accountable_user_id !== userId) {
    notificationRepo.createNotification({
      userId: letter.accountable_user_id,
      type: 'letter_approved',
      title: 'تایید پرونده',
      message: `پرونده "${letter.subject_fa}" تایید شد.`,
      entityType: 'letter',
      entityId: id,
    });
  }

  return updated;
}

/**
 * Reject a letter.
 */
function rejectLetter(id, userId, reason, ipAddress, userAgent, roleId) {
  const letter = letterRepo.findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'submitted') {
    throw new Error(`Cannot reject letter in status: ${letter.status}`);
  }

  // Complete current workflow step as rejected
  const wi = workflowRepo.findInstanceByLetterId(id);
  if (wi && wi.current_step_index < wi.steps.length) {
    const step = wi.steps[wi.current_step_index];
    if (step && (step.assigned_to === userId || step.assigned_role === roleId)) {
      workflowRepo.completeStep(step.id, userId, 'rejected', reason || null);
    }
  }

  // Handle rejection path: return to draft or cancel
  const updated = letterRepo.reject(id, userId);

  auditRepo.record({
    entityType: 'letter',
    entityId: id,
    action: 'LETTER_REJECTED',
    actorId: userId,
    actorRole: roleId,
    payload: {
      status: 'draft',
      reason,
      workflowInstanceId: wi ? wi.id : null,
    },
    ipAddress,
    userAgent,
  });

  // Notify creator
  if (letter.created_by && letter.created_by !== userId) {
    notificationRepo.createNotification({
      userId: letter.created_by,
      type: 'letter_rejected',
      title: 'رد پرونده',
      message: `پرونده "${letter.subject_fa}" رد شد. دلیل: ${reason || 'بدون توضیح'}`,
      entityType: 'letter',
      entityId: id,
    });
  }

  return updated;
}

/**
 * Return for revision (similar to reject but with a different audit action).
 */
function returnForRevision(id, userId, reason, ipAddress, userAgent, roleId) {
  const letter = letterRepo.findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'submitted') {
    throw new Error(`Cannot return letter in status: ${letter.status}`);
  }

  const updated = letterRepo.returnForRevision(id, userId);

  auditRepo.record({
    entityType: 'letter',
    entityId: id,
    action: 'LETTER_RETURNED_FOR_REVISION',
    actorId: userId,
    actorRole: roleId,
    payload: { reason, status: 'draft' },
    ipAddress,
    userAgent,
  });

  return updated;
}

/**
 * Register a letter with an official number.
 * Atomically allocates a number from the appropriate sequence.
 */
function registerLetter(id, userId, registerType, ipAddress, userAgent, roleId, sequenceId) {
  const letter = letterRepo.findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'approved') {
    throw new Error(`Cannot register letter in status: ${letter.status}`);
  }

  // Allocate official number
  let numberResult;
  try {
    numberResult = numberRepo.allocateNumber(sequenceId || defaultSequenceId(letter.type));
  } catch (err) {
    throw new Error(`Number allocation failed: ${err.message}`);
  }

  // Persist the official number first, then transition to registered
  require('../db').getDb().prepare(
    'UPDATE letters SET letter_number = ? WHERE id = ?'
  ).run(numberResult.number, id);
  const updated = letterRepo.registerLetter(id, userId, registerType || letter.type);

  auditRepo.record({
    entityType: 'letter',
    entityId: id,
    action: 'LETTER_REGISTERED',
    actorId: userId,
    actorRole: roleId,
    payload: {
      status: 'registered',
      letter_number: numberResult.number,
      sequence_id: numberResult.sequenceId,
      register_type: registerType || letter.type,
    },
    ipAddress,
    userAgent,
  });

  return { letter: require('../repo/letterRepo').findById(id), number: numberResult.number };
}

function defaultSequenceId(type) {
  if (type === 'incoming') return 'seq-incoming';
  if (type === 'outgoing') return 'seq-outgoing';
  if (type === 'internal' || type === 'memo' || type === 'circular' || type === 'announcement') return 'seq-internal';
  return 'seq-internal';
}

/**
 * Dispatch a registered letter.
 */
function dispatchLetter(id, userId, method, evidence, ipAddress, userAgent, roleId) {
  const letter = letterRepo.findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'registered') {
    throw new Error(`Cannot dispatch letter in status: ${letter.status}`);
  }

  const updated = letterRepo.dispatch(id, userId, method, evidence);

  auditRepo.record({
    entityType: 'letter',
    entityId: id,
    action: 'LETTER_DISPATCHED',
    actorId: userId,
    actorRole: roleId,
    payload: {
      status: 'dispatched',
      dispatch_method: method,
      dispatch_evidence: evidence,
    },
    ipAddress,
    userAgent,
  });

  return updated;
}

/**
 * Mark a letter as responded (response letter linked).
 */
function respondLetter(id, userId, responseLetterId, ipAddress, userAgent, roleId) {
  const letter = letterRepo.findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status !== 'dispatched') {
    throw new Error(`Cannot mark as responded: status is ${letter.status}`);
  }

  const updated = letterRepo.respond(id, userId, responseLetterId);

  auditRepo.record({
    entityType: 'letter',
    entityId: id,
    action: 'LETTER_RESPONSE_LINKED',
    actorId: userId,
    actorRole: roleId,
    payload: {
      status: 'responded',
      response_letter_id: responseLetterId,
    },
    ipAddress,
    userAgent,
  });

  return updated;
}

/**
 * Archive a letter.
 */
function archiveLetter(id, userId, archiveRef, ipAddress, userAgent, roleId) {
  const letter = letterRepo.findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status === 'archived') return letter;
  if (letter.status !== 'responded') {
    throw new Error(`Cannot archive letter in status: ${letter.status}`);
  }

  const updated = letterRepo.archive(id, userId, archiveRef);

  auditRepo.record({
    entityType: 'letter',
    entityId: id,
    action: 'LETTER_ARCHIVED',
    actorId: userId,
    actorRole: roleId,
    payload: {
      status: 'archived',
      archive_reference: archiveRef,
    },
    ipAddress,
    userAgent,
  });

  return updated;
}

/**
 * Cancel a letter.
 */
function cancelLetter(id, userId, reason, authority, ipAddress, userAgent, roleId) {
  const letter = letterRepo.findById(id);
  if (!letter) throw new Error('Letter not found');
  if (letter.status === 'cancelled') return letter;
  if (!VALID_CANCEL_STATUSES.includes(letter.status)) {
    throw new Error(`Cannot cancel letter in status: ${letter.status}`);
  }

  const updated = letterRepo.cancel(id, userId, reason, authority);

  auditRepo.record({
    entityType: 'letter',
    entityId: id,
    action: 'LETTER_CANCELLED',
    actorId: userId,
    actorRole: roleId,
    payload: {
      status: 'cancelled',
      reason,
      authority,
      letter_number: letter.letter_number, // preserved
    },
    ipAddress,
    userAgent,
  });

  return updated;
}

/**
 * Refer a letter to another user.
 */
function referLetter(id, toUserId, type, note, deadlineAt, userId, ipAddress, userAgent, roleId) {
  const letter = letterRepo.findById(id);
  if (!letter) throw new Error('Letter not found');

  const referralId = require('uuid').v4();
  const now = new Date().toISOString();

  // Create referral
  const database = require('../db').getDb();
  database.prepare(`
    INSERT INTO referrals (id, letter_id, from_user_id, to_user_id, type, status, note, deadline_at, created_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)
  `).run(referralId, id, userId, toUserId, type || 'refer', note || null, deadlineAt || null, now);

  // Create task for the assignee (task types use a different vocabulary than referrals)
  const REFERRAL_TO_TASK = { refer: 'action', approve: 'approval', sign: 'signature', review: 'review', dispatch: 'dispatch', archive: 'archive' };
  require('../repo/taskRepo').create({
    letterId: id,
    assignedTo: toUserId,
    assignedBy: userId,
    type: REFERRAL_TO_TASK[type || 'refer'] || 'action',
    title: `ارجاع پرونده: ${letter.subject_fa}`,
    description: note || '',
    deadlineAt,
  });

  // Notify assignee
  require('../repo/inboxRepo').createNotification({
    userId: toUserId,
    type: 'referral',
    title: 'دریافت ارجاعیه',
    message: `پرونده "${letter.subject_fa}" به شما ارجاع داده شد.`,
    entityType: 'letter',
    entityId: id,
  });

  auditRepo.record({
    entityType: 'letter',
    entityId: id,
    action: 'LETTER_REFERRED',
    actorId: userId,
    actorRole: roleId,
    payload: {
      to_user_id: toUserId,
      type,
      note,
      deadline_at: deadlineAt,
    },
    ipAddress,
    userAgent,
  });

  return { referralId, letter };
}

// Helper to access db directly
const db = () => require('../db').getDb();

function listByRegisterType(registerType, opts) {
  return letterRepo.listByRegisterType(registerType, opts);
}

function listUnregistered(opts) {
  return letterRepo.listUnregistered(opts);
}

module.exports = {
  listByRegisterType,
  listUnregistered,
  createLetter,
  updateLetter,
  submitLetter,
  approveLetter,
  rejectLetter,
  returnForRevision,
  registerLetter,
  dispatchLetter,
  respondLetter,
  archiveLetter,
  cancelLetter,
  referLetter,
  findById: letterRepo.findById,
  list: letterRepo.list,
  create: letterRepo.create,
  update: letterRepo.update,
  defaultSequenceId,
};
