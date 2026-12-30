'use strict';

const templateRepo = require('../repo/templateRepo');
const auditRepo = require('../repo/auditRepo');
const { render, renderLetterTemplate, formatJalaliDate } = templateRepo;

/**
 * Create a template.
 */
function createTemplate(data, userId, ipAddress, userAgent) {
  const tpl = templateRepo.create(data, userId);

  auditRepo.record({
    entityType: 'template',
    entityId: tpl.id,
    action: 'TEMPLATE_CREATED',
    actorId: userId,
    payload: { name: tpl.name, code: tpl.code, type: tpl.type },
    ipAddress,
    userAgent,
  });

  return tpl;
}

/**
 * Update a template.
 */
function updateTemplate(id, data, userId, ipAddress, userAgent) {
  const tpl = templateRepo.update(id, data, userId);

  auditRepo.record({
    entityType: 'template',
    entityId: id,
    action: 'TEMPLATE_UPDATED',
    actorId: userId,
    payload: { name: tpl.name, version: tpl.version },
    ipAddress,
    userAgent,
  });

  return tpl;
}

/**
 * Duplicate a template.
 */
function duplicateTemplate(id, userId, newCodeSuffix, ipAddress, userAgent) {
  const tpl = templateRepo.duplicate(id, userId, newCodeSuffix);

  auditRepo.record({
    entityType: 'template',
    entityId: tpl.id,
    action: 'TEMPLATE_DUPLICATED',
    actorId: userId,
    payload: { original_id: id, name: tpl.name },
    ipAddress,
    userAgent,
  });

  return tpl;
}

/**
 * Publish a template.
 */
function publishTemplate(id, userId, ipAddress, userAgent) {
  const tpl = templateRepo.publish(id, userId);

  auditRepo.record({
    entityType: 'template',
    entityId: id,
    action: 'TEMPLATE_PUBLISHED',
    actorId: userId,
    payload: { name: tpl.name },
    ipAddress,
    userAgent,
  });

  return tpl;
}

/**
 * Deactivate a template.
 */
function deactivateTemplate(id, userId, ipAddress, userAgent) {
  const tpl = templateRepo.deactivate(id, userId);

  auditRepo.record({
    entityType: 'template',
    entityId: id,
    action: 'TEMPLATE_DEACTIVATED',
    actorId: userId,
    payload: { name: tpl.name },
    ipAddress,
    userAgent,
  });

  return tpl;
}

/**
 * Render a template with variables.
 */
function renderTemplate(id, variables) {
  const tpl = templateRepo.findById(id);
  if (!tpl) throw new Error('Template not found');
  return {
    id: tpl.id,
    name: tpl.name,
    subject: render(tpl.subject || '', variables),
    content: render(tpl.content || '', variables),
  };
}

/**
 * Render a letter from a template.
 */
function renderLetterFromTemplate(templateId, letter, context) {
  const tpl = templateRepo.findById(templateId);
  if (!tpl) throw new Error('Template not found');
  return templateRepo.renderLetterTemplate(tpl, letter, context);
}

module.exports = {
  createTemplate,
  updateTemplate,
  duplicateTemplate,
  publishTemplate,
  deactivateTemplate,
  renderTemplate,
  renderLetterFromTemplate,
  findById: templateRepo.findById,
  findByCode: templateRepo.findByCode,
  list: templateRepo.list,
};
