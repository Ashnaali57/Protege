const prisma = require('../config/prisma');

async function logAudit({ actorId, actorRole, action, entityType, entityId, summary, metadata = {} }) {
  try {
    return await prisma.auditLog.create({
      data: {
        actorId: actorId || null,
        actorRole: actorRole || 'SYSTEM',
        action,
        entityType,
        entityId: String(entityId),
        summary,
        metadataJson: JSON.stringify(metadata),
      },
    });
  } catch (err) {
    console.error('Audit log error:', err.message);
    return null;
  }
}

async function createNotification({ userId, title, message, type, relatedEntityType, relatedEntityId }) {
  try {
    if (!userId) return null;
    return await prisma.notification.create({
      data: {
        userId,
        title,
        message,
        type,
        relatedEntityType: relatedEntityType || null,
        relatedEntityId: relatedEntityId ? String(relatedEntityId) : null,
      },
    });
  } catch (err) {
    console.error('Notification error:', err.message);
    return null;
  }
}

async function notifyAdmins({ title, message, type, relatedEntityType, relatedEntityId }) {
  const admins = await prisma.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: { id: true },
  });
  await Promise.all(
    admins.map((admin) =>
      createNotification({
        userId: admin.id,
        title,
        message,
        type,
        relatedEntityType,
        relatedEntityId,
      })
    )
  );
}

module.exports = {
  logAudit,
  createNotification,
  notifyAdmins,
};
