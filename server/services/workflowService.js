'use strict';

const workflowRepo = require('../repo/workflowRepo');
const taskRepo = require('../repo/taskRepo');
const notificationRepo = require('../repo/inboxRepo');
const auditRepo = require('../repo/auditRepo');

/**
 * Create a workflow definition.
 */
function createDefinition(data, userId, ipAddress, userAgent) {
  // Validate steps
  const errors = workflowRepo.validateWorkflowSteps(data.steps);
  if (errors.length > 0) {
    throw new Error('Workflow validation failed: ' + errors.join('; '));
  }

  const def = workflowRepo.createDefinition(data, userId);

  auditRepo.record({
    entityType: 'workflow_definition',
    entityId: def.id,
    action: 'WORKFLOW_CREATED',
    actorId: userId,
    payload: { name: def.name, code: def.code, stepCount: def.steps_json.length },
    ipAddress,
    userAgent,
  });

  return def;
}

/**
 * Update a workflow definition.
 */
function updateDefinition(id, data, userId, ipAddress, userAgent) {
  const def = workflowRepo.findDefinitionById(id);
  if (!def) throw new Error('Workflow definition not found');

  // Validate if steps are being updated
  if (data.steps) {
    const errors = workflowRepo.validateWorkflowSteps(data.steps);
    if (errors.length > 0) {
      throw new Error('Workflow validation failed: ' + errors.join('; '));
    }
  }

  const updated = workflowRepo.updateDefinition(id, data, userId);

  auditRepo.record({
    entityType: 'workflow_definition',
    entityId: id,
    action: 'WORKFLOW_UPDATED',
    actorId: userId,
    payload: { name: updated.name, version: updated.version },
    ipAddress,
    userAgent,
  });

  return updated;
}

/**
 * Publish a workflow definition.
 */
function publishDefinition(id, userId, ipAddress, userAgent) {
  const def = workflowRepo.publishDefinition(id, userId);

  auditRepo.record({
    entityType: 'workflow_definition',
    entityId: id,
    action: 'WORKFLOW_PUBLISHED',
    actorId: userId,
    payload: { name: def.name, code: def.code, version: def.version },
    ipAddress,
    userAgent,
  });

  return def;
}

/**
 * Deactivate a workflow definition.
 */
function deactivateDefinition(id, userId, ipAddress, userAgent) {
  const def = workflowRepo.deactivateDefinition(id, userId);

  auditRepo.record({
    entityType: 'workflow_definition',
    entityId: id,
    action: 'WORKFLOW_DEACTIVATED',
    actorId: userId,
    payload: { name: def.name, code: def.code },
    ipAddress,
    userAgent,
  });

  return def;
}

/**
 * Get a workflow instance with its steps.
 */
function getInstance(id) {
  return workflowRepo.findInstanceById(id);
}

/**
 * Get or create a workflow instance for a letter.
 */
function getOrCreateInstance(letterId, workflowDefId) {
  let wi = workflowRepo.findInstanceByLetterId(letterId);
  if (!wi) {
    wi = workflowRepo.createInstance(letterId, workflowDefId);
    const def = workflowRepo.findDefinitionById(workflowDefId);
    if (def) {
      workflowRepo.createStepInstances(wi.id, def.steps_json);
    }
  }
  return wi;
}

/**
 * Approve a workflow step.
 */
function approveStep(stepInstanceId, userId, comment, ipAddress, userAgent, roleId) {
  const step = workflowRepo.findStepInstanceById(stepInstanceId);
  if (!step) throw new Error('Step not found');
  if (!['pending', 'active'].includes(step.status)) {
    throw new Error(`Step is in status: ${step.status}`);
  }

  workflowRepo.completeStep(stepInstanceId, userId, 'approved', comment);

  // Find the workflow instance and advance
  const wi = workflowRepo.findInstanceById(step.workflow_instance_id);
  if (wi) {
    const nextIndex = step.step_index + 1;
    if (nextIndex < wi.steps.length) {
      workflowRepo.advanceStepInstance(wi.id, nextIndex, nextIndex);
      workflowRepo.activateStep(wi.id, nextIndex, userId);
      // Create task for next step
      const nextStep = wi.steps[nextIndex];
      if (nextStep && nextStep.assigned_to) {
        taskRepo.create({
          letterId: wi.letter_id,
          assignedTo: nextStep.assigned_to,
          assignedBy: userId,
          type: nextStep.type === 'approval' ? 'approval' : nextStep.type === 'signature' ? 'signature' : 'action',
          title: `تایید: ${nextStep.name}`,
          description: nextStep.name,
          deadlineAt: nextStep.deadline_at,
        });
      }
    } else {
      // Workflow complete
      workflowRepo.updateInstanceStatus(wi.id, 'completed');
      auditRepo.record({
        entityType: 'workflow_instance',
        entityId: wi.id,
        action: 'WORKFLOW_COMPLETED',
        actorId: userId,
        payload: { letter_id: wi.letter_id },
        ipAddress,
        userAgent,
      });
    }
  }

  // Notify next assignee
  if (wi && nextIndex < wi.steps.length) {
    const nextStep = wi.steps[nextIndex];
    if (nextStep && nextStep.assigned_to) {
      notificationRepo.createNotification({
        userId: nextStep.assigned_to,
        type: 'workflow_step',
        title: 'مرحله بعدی تایید',
        message: 'مرحله بعدی از فرآیند تایید پرونده به شما تخصیص یافت.',
        entityType: 'workflow_step',
        entityId: stepInstanceId,
      });
    }
  }

  auditRepo.record({
    entityType: 'workflow_step',
    entityId: stepInstanceId,
    action: 'STEP_APPROVED',
    actorId: userId,
    actorRole: roleId,
    payload: { step_name: step.step_name, step_index: step.step_index },
    ipAddress,
    userAgent,
  });

  return { step: workflowRepo.findStepInstanceById(stepInstanceId), workflowInstance: wi };
}

/**
 * Reject a workflow step.
 */
function rejectStep(stepInstanceId, userId, reason, ipAddress, userAgent, roleId) {
  const step = workflowRepo.findStepInstanceById(stepInstanceId);
  if (!step) throw new Error('Step not found');

  workflowRepo.completeStep(stepInstanceId, userId, 'rejected', reason);

  auditRepo.record({
    entityType: 'workflow_step',
    entityId: stepInstanceId,
    action: 'STEP_REJECTED',
    actorId: userId,
    actorRole: roleId,
    payload: { step_name: step.step_name, reason },
    ipAddress,
    userAgent,
  });

  return { step: workflowRepo.findStepInstanceById(stepInstanceId) };
}

module.exports = {
  createDefinition,
  updateDefinition,
  publishDefinition,
  deactivateDefinition,
  getInstance,
  getOrCreateInstance,
  approveStep,
  rejectStep,
  findDefinitionById: workflowRepo.findDefinitionById,
  findDefinitionByCode: workflowRepo.findDefinitionByCode,
  listDefinitions: workflowRepo.listDefinitions,
  findInstanceById: workflowRepo.findInstanceById,
  findInstanceByLetterId: workflowRepo.findInstanceByLetterId,
  validateWorkflowSteps: workflowRepo.validateWorkflowSteps,
};
