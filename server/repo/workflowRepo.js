'use strict';

const { getDb } = require('../db');

const db = () => getDb();

// ─── Workflow Definitions ───────────────────────────────────────────────

function findDefinitionById(id) {
  const row = db().prepare('SELECT * FROM workflow_definitions WHERE id = ?').get(id);
  if (!row) return null;
  return {
    ...row,
    steps_json: JSON.parse(row.steps_json || '[]'),
    conditions_json: JSON.parse(row.conditions_json || '[]'),
  };
}

function findDefinitionByCode(code) {
  const row = db().prepare('SELECT * FROM workflow_definitions WHERE code = ? AND is_active = 1').get(code);
  if (!row) return null;
  return {
    ...row,
    steps_json: JSON.parse(row.steps_json || '[]'),
    conditions_json: JSON.parse(row.conditions_json || '[]'),
  };
}

function listDefinitions({ active, type } = {}) {
  let sql = 'SELECT * FROM workflow_definitions WHERE 1=1';
  const p = [];
  if (active !== undefined) { sql += ' AND is_active = ?'; p.push(active ? 1 : 0); }
  if (type) { sql += ' AND type = ?'; p.push(type); }
  sql += ' ORDER BY name';
  const rows = db().prepare(sql).all(...p);
  return rows.map(r => ({
    ...r,
    steps_json: JSON.parse(r.steps_json || '[]'),
    conditions_json: JSON.parse(r.conditions_json || '[]'),
  }));
}

function createDefinition(data, userId) {
  const id = data.id || require('uuid').v4();
  const now = new Date().toISOString();
  db().prepare(`
    INSERT INTO workflow_definitions (id, name, code, description, type, version, steps_json, conditions_json, created_by, updated_by, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, data.name, data.code, data.description || null, data.type || 'outgoing',
    data.version || 1,
    JSON.stringify(data.steps || []),
    JSON.stringify(data.conditions || []),
    userId, userId, data.isActive !== false ? 1 : 0,
    now, now,
  );
  return findDefinitionById(id);
}

function updateDefinition(id, data, userId) {
  const sets = [];
  const params = [];
  const fields = [
    'name', 'code', 'description', 'type',
    'steps_json', 'conditions_json',
  ];
  for (const f of fields) {
    const key = f === 'steps_json' ? 'steps' : f === 'conditions_json' ? 'conditions' : f;
    if (data[key] !== undefined) {
      sets.push(`${f} = ?`);
      params.push(f === 'steps_json' || f === 'conditions_json'
        ? JSON.stringify(data[key])
        : data[key]);
    }
  }
  if (sets.length === 0) return findDefinitionById(id);
  sets.push('updated_by = ?');
  sets.push('updated_at = ?');
  params.push(userId, new Date().toISOString());
  params.push(id);
  db().prepare(`UPDATE workflow_definitions SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return findDefinitionById(id);
}

function publishDefinition(id, userId) {
  db().prepare(
    'UPDATE workflow_definitions SET is_active = 1, updated_by = ?, updated_at = ? WHERE id = ?'
  ).run(userId, new Date().toISOString(), id);
  return findDefinitionById(id);
}

function deactivateDefinition(id, userId) {
  // Prevent deactivating if active instances exist
  const activeInstances = db().prepare(
    'SELECT COUNT(*) AS cnt FROM workflow_instances WHERE workflow_def_id = ? AND status = "active"'
  ).get(id);
  if (activeInstances && activeInstances.cnt > 0) {
    throw new Error('Cannot deactivate workflow with active instances');
  }
  db().prepare(
    'UPDATE workflow_definitions SET is_active = 0, updated_by = ?, updated_at = ? WHERE id = ?'
  ).run(userId, new Date().toISOString(), id);
  return findDefinitionById(id);
}

// ─── Workflow Instances ─────────────────────────────────────────────────

function findInstanceById(id) {
  const row = db().prepare(`
    SELECT wi.*, wd.name AS workflow_name, wd.code AS workflow_code, wd.version AS workflow_version,
           u1.first_name || ' ' || u1.last_name AS delegator_name
    FROM workflow_instances wi
    JOIN workflow_definitions wd ON wi.workflow_def_id = wd.id
    LEFT JOIN users u1 ON wi.delegated_from = u1.id
    WHERE wi.id = ?
  `).get(id);
  if (!row) return null;

  const steps = listStepInstances(row.id);
  return {
    ...row,
    finished_step_names: JSON.parse(row.finished_step_names || '[]'),
    steps,
  };
}

function findInstanceByLetterId(letterId) {
  const row = db().prepare(`
    SELECT wi.*, wd.name AS workflow_name, wd.code AS workflow_code, wd.version AS workflow_version
    FROM workflow_instances wi
    JOIN workflow_definitions wd ON wi.workflow_def_id = wd.id
    WHERE wi.letter_id = ?
  `).get(letterId);
  if (!row) return null;
  const steps = listStepInstances(row.id);
  return {
    ...row,
    finished_step_names: JSON.parse(row.finished_step_names || '[]'),
    steps,
  };
}

function createInstance(letterId, workflowDefId, delegatedFrom) {
  const id = require('uuid').v4();
  const now = new Date().toISOString();
  db().prepare(`
    INSERT INTO workflow_instances (id, letter_id, workflow_def_id, status, current_step_index, started_at, delegated_from, finished_step_names, created_at)
    VALUES (?, ?, ?, 'active', 0, ?, ?, '[]', ?)
  `).run(id, letterId, workflowDefId, now, delegatedFrom || null, now);
  return findInstanceById(id);
}

function updateInstanceStatus(id, status, extra) {
  const sets = [`status = ?`];
  const params = [status];
  if (status === 'completed') { sets.push('completed_at = ?'); params.push(new Date().toISOString()); }
  if (status === 'cancelled') {
    sets.push('cancelled_at = ?');
    params.push(new Date().toISOString());
    if (extra && extra.reason) { sets.push('cancellation_reason = ?'); params.push(extra.reason); }
  }
  params.push(id);
  db().prepare(`UPDATE workflow_instances SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  return findInstanceById(id);
}

function advanceStepInstance(wiId, stepIndex, newIndex) {
  db().prepare(
    'UPDATE workflow_instances SET current_step_index = ? WHERE id = ?'
  ).run(newIndex, wiId);
}

// ─── Step Instances ─────────────────────────────────────────────────────

function listStepInstances(workflowInstanceId) {
  const rows = db().prepare(
    `SELECT wsi.*, u1.first_name || ' ' || u1.last_name AS actor_name
     FROM workflow_step_instances wsi
     LEFT JOIN users u1 ON wsi.actor_id = u1.id
     WHERE wsi.workflow_instance_id = ?
     ORDER BY wsi.step_index`
  ).all(workflowInstanceId);
  return rows.map(r => ({ ...r, actor_name: r.actor_name || null }));
}

function findStepInstanceById(id) {
  return db().prepare(`
    SELECT wsi.*, u1.first_name || ' ' || u1.last_name AS actor_name
    FROM workflow_step_instances wsi
    LEFT JOIN users u1 ON wsi.actor_id = u1.id
    WHERE wsi.id = ?
  `).get(id);
}

function createStepInstances(wiId, steps) {
  const now = new Date().toISOString();
  const insert = db().prepare(`
    INSERT INTO workflow_step_instances (id, workflow_instance_id, step_index, step_type, step_name, assigned_to, assigned_role, assigned_department, status, deadline_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
  `);
  for (const step of steps) {
    const hasDeadline = step.deadlineHours && step.deadlineHours > 0;
    const deadlineAt = hasDeadline
      ? new Date(Date.now() + step.deadlineHours * 3600000).toISOString()
      : null;
    insert.run(
      require('uuid').v4(),
      wiId,
      step.index,
      step.type,
      step.name,
      step.assignedTo || null,
      step.assignedRole || null,
      step.assignedDepartment || null,
      deadlineAt,
      now,
    );
  }
}

function activateStep(wiId, stepIndex, userId) {
  db().prepare(`
    UPDATE workflow_step_instances
    SET status = 'active'
    WHERE workflow_instance_id = ? AND step_index = ? AND status = 'pending'
  `).run(wiId, stepIndex);
}

function completeStep(stepInstanceId, userId, decision, comment) {
  const now = new Date().toISOString();
  db().prepare(`
    UPDATE workflow_step_instances
    SET status = ?,
        decision = ?,
        comment = ?,
        completed_at = ?,
        actor_id = ?
    WHERE id = ?
  `).run(
    decision === 'approved' || decision === 'completed' ? 'completed' : 'rejected',
    decision,
    comment || null,
    now,
    userId,
    stepInstanceId,
  );
}

function skipStep(stepInstanceId, userId, reason) {
  const now = new Date().toISOString();
  db().prepare(`
    UPDATE workflow_step_instances
    SET status = 'skipped',
        comment = ?,
        completed_at = ?,
        actor_id = ?
    WHERE id = ?
  `).run(reason || 'Skipped', now, userId, stepInstanceId);
}

// ─── Workflow validation ────────────────────────────────────────────────

function validateWorkflowSteps(steps) {
  const errors = [];
  if (!Array.isArray(steps) || steps.length === 0) {
    errors.push('Workflow must have at least one step');
    return errors;
  }
  const seen = new Set();
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (!s.name || !s.type) {
      errors.push(`Step ${i + 1}: name and type are required`);
    }
    if (!['review', 'approval', 'signature', 'task', 'dispatch'].includes(s.type)) {
      errors.push(`Step ${i + 1}: invalid type "${s.type}"`);
    }
    if (!['any_approver', 'all_approvers', 'minimum_approvers', 'single'].includes(s.policy || 'single')) {
      errors.push(`Step ${i + 1}: invalid policy "${s.policy}"`);
    }
    if (s.assignedRole && s.assignedTo) {
      errors.push(`Step ${i + 1}: specify either assignedRole or assignedTo, not both`);
    }
    if (seen.has(s.name)) {
      errors.push(`Step ${i + 1}: duplicate step name "${s.name}"`);
    }
    seen.add(s.name);
  }
  return errors;
}

module.exports = {
  findDefinitionById,
  findDefinitionByCode,
  listDefinitions,
  createDefinition,
  updateDefinition,
  publishDefinition,
  deactivateDefinition,
  findInstanceById,
  findInstanceByLetterId,
  createInstance,
  updateInstanceStatus,
  advanceStepInstance,
  listStepInstances,
  findStepInstanceById,
  createStepInstances,
  activateStep,
  completeStep,
  skipStep,
  validateWorkflowSteps,
};
