const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
require('dotenv').config();
const app = require('../src/app');
const prisma = require('../src/config/prisma');

let server;
let baseUrl;
let studentToken;
let landlordToken;
let adminToken;
let createdPgId;
let createdDocId;
let createdDepositId;

async function req(path, { method = 'GET', token, body, isForm = false } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!isForm && body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test.before(async () => {
  await prisma.$connect();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  await prisma.$disconnect();
  if (server) await new Promise((resolve) => server.close(resolve));
});

test('1. Health check and seeded logins (Student, Landlord, Admin)', async () => {
  const health = await req('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.service, 'PROTÉGÉ API');

  const sLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'student@du.ac.in', password: 'Protege@2026' },
  });
  assert.equal(sLogin.status, 200);
  studentToken = sLogin.data.token;

  const lLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'landlord@protege.in', password: 'Protege@2026' },
  });
  assert.equal(lLogin.status, 200);
  landlordToken = lLogin.data.token;

  const aLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'verifier@protege.in', password: 'Protege@2026' },
  });
  assert.equal(aLogin.status, 200);
  adminToken = aLogin.data.token;
});

test('2. Role-based access control enforced on backend', async () => {
  // Student cannot access admin dashboard
  const adminAttempt = await req('/api/admin/dashboard', { token: studentToken });
  assert.equal(adminAttempt.status, 403);

  // Student cannot create PG listing
  const createPgAttempt = await req('/api/pgs', {
    method: 'POST',
    token: studentToken,
    body: {
      name: 'Unauthorized PG',
      area: 'Satya Niketan',
      address: '123 Lane',
      description: 'Attempt by student role',
      monthlyRentMin: 10000,
      monthlyRentMax: 12000,
      securityDeposit: 20000,
    },
  });
  assert.equal(createPgAttempt.status, 403);
});

test('3. Landlord creates PG (starts UNVERIFIED, score=0) & uploads Fire NOC with AI precheck', async () => {
  const created = await req('/api/pgs', {
    method: 'POST',
    token: landlordToken,
    body: {
      name: 'Test Pilot Residency',
      area: 'Satya Niketan',
      address: 'Plot 99, Satya Niketan, New Delhi',
      genderPolicy: 'CO_ED',
      description: 'End-to-end test PG listing with transparent lease and safety checks.',
      monthlyRentMin: 11500,
      monthlyRentMax: 13500,
      securityDeposit: 23000,
      noticePeriodDays: 30,
      leaseTermMonths: 6,
      emergencyExitCount: 2,
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.listing.verificationStatus, 'UNVERIFIED');
  assert.equal(created.data.listing.safetyScore, 0);
  createdPgId = created.data.listing.id;

  // Upload suspicious PDF (small size + invalid reference format -> AI flags it)
  const form = new FormData();
  form.append('pgId', createdPgId);
  form.append('docType', 'FIRE_NOC');
  form.append('title', 'Test Fire NOC');
  form.append('issuerName', 'Unknown Issuer');
  form.append('referenceNumber', 'BAD1');
  form.append('file', new Blob(['not-a-real-pdf'], { type: 'application/pdf' }), 'fire_noc.pdf');

  const uploadRes = await req('/api/documents/upload', {
    method: 'POST',
    token: landlordToken,
    body: form,
    isForm: true,
  });
  assert.equal(uploadRes.status, 201);
  assert.equal(uploadRes.data.document.aiFlagged, true);
  assert.equal(uploadRes.data.document.status, 'PENDING');
  createdDocId = uploadRes.data.document.id;

  // Landlord cannot verify their own document
  const selfVerify = await req(`/api/documents/${createdDocId}/verify`, {
    method: 'POST',
    token: landlordToken,
    body: { decision: 'VERIFIED', notes: 'Trying self verify' },
  });
  assert.equal(selfVerify.status, 403);

  // Admin verifier rejects suspicious document -> score stays 0
  const rejectRes = await req(`/api/documents/${createdDocId}/verify`, {
    method: 'POST',
    token: adminToken,
    body: { decision: 'REJECTED', notes: 'AI flagged invalid PDF header and unknown issuer.' },
  });
  assert.equal(rejectRes.status, 200);
  assert.equal(rejectRes.data.document.status, 'REJECTED');
  assert.equal(rejectRes.data.safetyScore.totalScore, 0);
  assert.equal(rejectRes.data.safetyScore.isOfficiallySafe, false);
});

test('4. 3-Party Deposit Release Approval Workflow (Student + Landlord + Union Rep)', async () => {
  const agrRes = await req('/api/deposits/agreements', {
    method: 'POST',
    token: studentToken,
    body: { pgId: createdPgId, securityDeposit: 23000, monthlyRent: 11500 },
  });
  assert.equal(agrRes.status, 201);
  createdDepositId = agrRes.data.deposit.id;

  const reqRel = await req(`/api/deposits/${createdDepositId}/request-release`, {
    method: 'POST',
    token: studentToken,
    body: { requestedDeductionAmount: 0, notes: 'Moving out cleanly' },
  });
  assert.equal(reqRel.status, 200);

  const sApp = await req(`/api/deposits/${createdDepositId}/approve`, {
    method: 'POST',
    token: studentToken,
    body: { decision: 'APPROVED', comment: 'Keys returned' },
  });
  assert.equal(sApp.status, 200);
  assert.equal(sApp.data.allThreeApproved, false);

  const lApp = await req(`/api/deposits/${createdDepositId}/approve`, {
    method: 'POST',
    token: landlordToken,
    body: { decision: 'APPROVED', comment: 'No damages' },
  });
  assert.equal(lApp.status, 200);
  assert.equal(lApp.data.allThreeApproved, false);

  const uApp = await req(`/api/deposits/${createdDepositId}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { decision: 'APPROVED', comment: 'DUSU Legal Cell verified full refund.' },
  });
  assert.equal(uApp.status, 200);
  assert.equal(uApp.data.allThreeApproved, true);
  assert.equal(uApp.data.deposit.status, 'RELEASED');
});

test('5. Verified Review submission, duplicate prevention, hygiene poll, SOS & cleanup', async () => {
  const revForm = new FormData();
  revForm.append('pgId', createdPgId);
  revForm.append('verificationMethod', 'INSTITUTIONAL_EMAIL');
  revForm.append('collegeEmailUsed', 'student@du.ac.in');
  revForm.append('stayDurationText', 'Stayed 6 months');
  revForm.append('overallRating', '4');
  revForm.append('cleanlinessRating', '4');
  revForm.append('safetyRating', '3');
  revForm.append('landlordResponsivenessRating', '5');
  revForm.append('comment', 'Transparent terms and responsive owner during pilot testing.');

  const revRes = await req('/api/reviews', {
    method: 'POST',
    token: studentToken,
    body: revForm,
    isForm: true,
  });
  assert.equal(revRes.status, 201);

  // Duplicate review must be blocked with 409
  const dupRes = await req('/api/reviews', {
    method: 'POST',
    token: studentToken,
    body: revForm,
    isForm: true,
  });
  assert.equal(dupRes.status, 409);

  // Weekly Hygiene Poll
  const pollRes = await req('/api/eco/polls', {
    method: 'POST',
    token: studentToken,
    body: {
      pgId: createdPgId,
      cleanlinessScore: 5,
      waterQualityScore: 4,
      kitchenHygieneScore: 4,
      wasteDisposalScore: 5,
      overallClean: true,
      comment: 'Clean corridors this week',
    },
  });
  assert.equal(pollRes.status, 201);

  // SOS Alert delivery confirmation
  const sosRes = await req('/api/emergency/sos', {
    method: 'POST',
    token: studentToken,
    body: {
      pgId: createdPgId,
      alertType: 'FIRE_SMOKE',
      message: 'Test SOS alert from basement staircase',
      latitude: 28.5881,
      longitude: 77.1684,
    },
  });
  assert.equal(sosRes.status, 201);
  assert.equal(sosRes.data.confirmed, true);
  assert.equal(sosRes.data.alert.deliveryStatus, 'DELIVERED_TO_SERVER');

  // Admin dashboard stats
  const adminDash = await req('/api/admin/dashboard', { token: adminToken });
  assert.equal(adminDash.status, 200);
  assert.ok(adminDash.data.stats.totalPGs >= 5);

  // Clean up test records so seeded DB stays tidy
  await prisma.emergencyAlert.deleteMany({ where: { pgId: createdPgId } });
  await prisma.hygienePoll.deleteMany({ where: { pgId: createdPgId } });
  await prisma.review.deleteMany({ where: { pgId: createdPgId } });
  await prisma.deposit.deleteMany({ where: { pgId: createdPgId } });
  await prisma.rentalAgreement.deleteMany({ where: { pgId: createdPgId } });
  await prisma.pgListing.delete({ where: { id: createdPgId } });
});
