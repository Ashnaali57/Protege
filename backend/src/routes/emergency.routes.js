const express = require('express');
const { z } = require('zod');
const prisma = require('../config/prisma');
const { requireAuth, requireRole } = require('../middleware/auth');
const { logAudit, notifyAdmins, createNotification } = require('../services/auditService');

const router = express.Router();

const DELHI_EMERGENCY_LINES = [
  { id: 'del-police', label: 'Delhi Police', number: '112', category: 'POLICE' },
  { id: 'del-ambulance', label: 'Ambulance / CATS', number: '102', category: 'MEDICAL' },
  { id: 'del-fire', label: 'Delhi Fire Services', number: '101', category: 'FIRE' },
  { id: 'del-women', label: "Women's Helpline, Delhi Police", number: '1091', category: 'WOMEN_SAFETY' },
];

const contactSchema = z.object({
  name: z.string().min(2).max(100),
  relation: z.string().min(2).max(60),
  phone: z.string().min(8).max(20),
  isTrustedPeer: z.boolean().default(false),
});

const sosSchema = z.object({
  pgId: z.string().optional().nullable(),
  alertType: z
    .enum(['SOS_TRAPPED', 'FIRE_SMOKE', 'STRUCTURAL_DANGER', 'MEDICAL', 'HARASSMENT', 'OTHER'])
    .default('SOS_TRAPPED'),
  message: z.string().min(3).max(500),
  latitude: z.number().optional().nullable(),
  longitude: z.number().optional().nullable(),
  addressSnapshot: z.string().optional().nullable(),
  connectivityMode: z
    .enum(['ONLINE_SERVER', 'OFFLINE_QUEUED', 'BLE_MESH_PROTOTYPE'])
    .default('ONLINE_SERVER'),
});

// Get Delhi emergency numbers + user's saved contacts + recent alerts
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const [contacts, alerts] = await Promise.all([
      prisma.emergencyContact.findMany({
        where: { userId: req.user.id },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.emergencyAlert.findMany({
        where: req.user.role === 'ADMIN' ? {} : { userId: req.user.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          user: { select: { id: true, name: true, phone: true } },
          pg: { select: { id: true, name: true, area: true, address: true } },
        },
      }),
    ]);

    res.json({
      delhiEmergencyLines: DELHI_EMERGENCY_LINES,
      contacts,
      alerts,
      bleMeshCapabilityNote:
        'BLE multi-hop mesh relay requires native iOS/Android Bluetooth Low Energy peripheral/central permissions on physical devices. Web/Expo Go provides an offline-queued SOS prototype and local device contact caching.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/contacts', requireAuth, async (req, res, next) => {
  try {
    const data = contactSchema.parse(req.body);
    const contact = await prisma.emergencyContact.create({
      data: {
        userId: req.user.id,
        name: data.name,
        relation: data.relation,
        phone: data.phone,
        isTrustedPeer: data.isTrustedPeer,
      },
    });
    res.status(201).json({ contact });
  } catch (err) {
    next(err);
  }
});

router.delete('/contacts/:id', requireAuth, async (req, res, next) => {
  try {
    const existing = await prisma.emergencyContact.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Contact not found.' });
    if (existing.userId !== req.user.id) {
      return res.status(403).json({ error: 'Cannot delete another user’s emergency contact.' });
    }
    await prisma.emergencyContact.delete({ where: { id: existing.id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// Trigger SOS Emergency Alert — only marks DELIVERED_TO_SERVER once persisted on backend
router.post('/sos', requireAuth, async (req, res, next) => {
  try {
    const data = sosSchema.parse(req.body);
    const contacts = await prisma.emergencyContact.findMany({
      where: { userId: req.user.id },
    });

    let pg = null;
    if (data.pgId) {
      pg = await prisma.pgListing.findUnique({ where: { id: data.pgId } });
    }

    const alert = await prisma.emergencyAlert.create({
      data: {
        userId: req.user.id,
        pgId: pg ? pg.id : null,
        alertType: data.alertType,
        message: data.message,
        latitude: data.latitude ?? pg?.latitude ?? null,
        longitude: data.longitude ?? pg?.longitude ?? null,
        addressSnapshot: data.addressSnapshot || (pg ? `${pg.name}, ${pg.address}` : 'Delhi'),
        connectivityMode: data.connectivityMode,
        deliveryStatus: 'DELIVERED_TO_SERVER',
        notifiedContactsCount: contacts.length,
      },
      include: {
        pg: { select: { id: true, name: true, area: true } },
      },
    });

    await notifyAdmins({
      title: `URGENT SOS: ${data.alertType}`,
      message: `${req.user.name} (${req.user.phone || 'no phone'}) triggered SOS: ${data.message}`,
      type: 'EMERGENCY',
      relatedEntityType: 'EmergencyAlert',
      relatedEntityId: alert.id,
    });

    if (pg) {
      await createNotification({
        userId: pg.landlordId,
        title: `SOS Alert at ${pg.name}`,
        message: `${req.user.name} triggered ${data.alertType}: ${data.message}`,
        type: 'EMERGENCY',
        relatedEntityType: 'EmergencyAlert',
        relatedEntityId: alert.id,
      });
    }

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'EMERGENCY_SOS_TRIGGERED',
      entityType: 'EmergencyAlert',
      entityId: alert.id,
      summary: `SOS alert (${data.alertType}) received by server from ${req.user.name}. Saved contacts snapshot: ${contacts.length}.`,
    });

    res.status(201).json({
      alert,
      confirmed: true,
      serverReceivedAt: alert.createdAt,
      smsPushNote:
        contacts.length > 0
          ? `Server persisted alert and recorded ${contacts.length} emergency contact(s). External SMS gateway requires Twilio/MSG91 API credentials; use direct device call/SMS buttons for immediate carrier dispatch.`
          : 'Alert persisted on server. Add trusted contacts for quick-dial and carrier SMS.',
    });
  } catch (err) {
    next(err);
  }
});

// Admin acknowledges or resolves SOS alert
router.post('/sos/:id/acknowledge', requireAuth, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { status } = z.object({ status: z.enum(['ACKNOWLEDGED', 'RESOLVED']) }).parse(req.body);
    const alert = await prisma.emergencyAlert.update({
      where: { id: req.params.id },
      data: {
        deliveryStatus: status,
        acknowledgedById: req.user.id,
        acknowledgedAt: new Date(),
        ...(status === 'RESOLVED' ? { resolvedAt: new Date() } : {}),
      },
    });

    await createNotification({
      userId: alert.userId,
      title: `SOS Alert ${status}`,
      message: `Verifier/Coordinator ${req.user.name} marked your emergency alert as ${status}.`,
      type: 'EMERGENCY',
      relatedEntityType: 'EmergencyAlert',
      relatedEntityId: alert.id,
    });

    res.json({ alert });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
