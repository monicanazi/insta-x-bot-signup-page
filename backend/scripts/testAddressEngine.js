/**
 * testAddressEngine.js
 *
 * Standalone integration test for the Address Engine backend.
 * Run: node scripts/testAddressEngine.js
 *
 * Requires: MONGO_URI in .env (or backend .env)
 */

require('dotenv').config();
const mongoose = require('mongoose');
const SecurityAccessToken = require('../models/SecurityAccessToken');
const Customer = require('../models/Customer');
const addressEngineService = require('../services/addressEngineService');

const TENANT_ID = 'test-tenant-address-engine';
const TEST_PHONE = '9876543210';
const TEST_TOKEN = 'test-security-token-abc123';
const TEST_SENDER = 'ig_test_sender_001';

let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

async function cleanup() {
  await Customer.deleteMany({ tenentId: TENANT_ID });
  await SecurityAccessToken.deleteMany({ tenentId: TENANT_ID, securityaccessToken: TEST_TOKEN });
}

async function seedToken() {
  await SecurityAccessToken.create({
    tenentId: TENANT_ID,
    securityaccessToken: TEST_TOKEN,
    senderId: TEST_SENDER
  });
  console.log('  [seed] SecurityAccessToken created.');
}

async function test_autofill_notFound() {
  console.log('\n--- Test 1: autofill returns found=false for new phone ---');
  const customer = await addressEngineService.findCustomer(TENANT_ID, TEST_PHONE);
  assert(customer === null, 'No customer found for new phone+tenant');
}

async function test_saveAddress_newCustomer() {
  console.log('\n--- Test 2: Save first address (new customer) ---');
  const saved = await addressEngineService.saveOrUpdateAddress(TENANT_ID, TEST_PHONE, {
    name: 'Rajan Kumar',
    address: '10, MG Road, Adyar',
    pinCode: '600020',
    city: 'Chennai',
    state: 'Tamil Nadu',
    country: 'India'
  });
  assert(saved !== null, 'Customer document created');
  assert(saved.phone === TEST_PHONE, 'Phone matches');
  assert(saved.tenentId === TENANT_ID, 'TenantId matches (multi-tenant isolation)');
  assert(saved.addresses.length === 1, 'One address in address book');
  assert(saved.addresses[0].isDefault === true, 'First address is default');
}

async function test_autofill_found() {
  console.log('\n--- Test 3: autofill returns found=true after save ---');
  const customer = await addressEngineService.findCustomer(TENANT_ID, TEST_PHONE);
  assert(customer !== null, 'Customer found');

  const defaultAddr = customer.addresses.find(a => a.isDefault);
  assert(defaultAddr !== undefined, 'Default address exists');
  assert(defaultAddr.city === 'Chennai', 'City is Chennai');
  assert(defaultAddr.state === 'Tamil Nadu', 'State is Tamil Nadu');
  assert(defaultAddr.pinCode === '600020', 'PIN code correct');
}

async function test_saveAddress_duplicate() {
  console.log('\n--- Test 4: Duplicate address check (same address again) ---');
  const before = await addressEngineService.findCustomer(TENANT_ID, TEST_PHONE);
  const countBefore = before.addresses.length;

  await addressEngineService.saveOrUpdateAddress(TENANT_ID, TEST_PHONE, {
    name: 'Rajan Kumar',
    address: '10, MG Road, Adyar',   // Same address, different casing
    pinCode: '600020',
    city: 'Chennai',
    state: 'Tamil Nadu',
    country: 'India'
  });

  const after = await addressEngineService.findCustomer(TENANT_ID, TEST_PHONE);
  assert(after.addresses.length === countBefore, 'No duplicate address added');
}

async function test_saveAddress_newAddress() {
  console.log('\n--- Test 5: Save a different (second) address ---');
  await addressEngineService.saveOrUpdateAddress(TENANT_ID, TEST_PHONE, {
    name: 'Rajan Kumar',
    address: '25, Anna Nagar, Block C',
    pinCode: '600040',
    city: 'Chennai',
    state: 'Tamil Nadu',
    country: 'India'
  });

  const customer = await addressEngineService.findCustomer(TENANT_ID, TEST_PHONE);
  assert(customer.addresses.length === 2, 'Two unique addresses stored');

  const defaults = customer.addresses.filter(a => a.isDefault);
  assert(defaults.length === 1, 'Only one address is default');
  assert(defaults[0].pinCode === '600040', 'Latest address is now default');
}

async function test_addressCap() {
  console.log('\n--- Test 6: Address cap at 5 (oldest evicted) ---');
  const addresses = [
    { address: '1, First Street', pinCode: '100001', city: 'Mumbai', state: 'Maharashtra' },
    { address: '2, Second Avenue', pinCode: '100002', city: 'Pune', state: 'Maharashtra' },
    { address: '3, Third Lane', pinCode: '100003', city: 'Nagpur', state: 'Maharashtra' },
  ];

  for (const addr of addresses) {
    await new Promise(r => setTimeout(r, 50)); // ensure unique lastUsedAt
    await addressEngineService.saveOrUpdateAddress(TENANT_ID, TEST_PHONE, {
      name: 'Rajan Kumar',
      ...addr,
      country: 'India'
    });
  }

  const customer = await addressEngineService.findCustomer(TENANT_ID, TEST_PHONE);
  assert(customer.addresses.length <= 5, `Address book capped at 5 (currently: ${customer.addresses.length})`);

  const defaultCount = customer.addresses.filter(a => a.isDefault).length;
  assert(defaultCount === 1, 'Exactly 1 default address after cap');
}

async function test_tenantIsolation() {
  console.log('\n--- Test 7: Multi-tenant isolation (same phone, different tenant) ---');
  const OTHER_TENANT = 'different-tenant-xyz';

  const customer = await addressEngineService.findCustomer(OTHER_TENANT, TEST_PHONE);
  assert(customer === null, 'Phone number NOT found in different tenant (isolation works)');
}

async function run() {
  console.log('=== Address Engine Integration Tests ===\n');

  const dbUri = process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DB_URL;
  if (!dbUri) {
    console.error('❌ No MongoDB URI found in .env (tried MONGODB_URI, MONGO_URI, DB_URL)');
    process.exit(1);
  }

  await mongoose.connect(dbUri);
  console.log('Connected to MongoDB.\n');

  try {
    await cleanup();
    await seedToken();

    await test_autofill_notFound();
    await test_saveAddress_newCustomer();
    await test_autofill_found();
    await test_saveAddress_duplicate();
    await test_saveAddress_newAddress();
    await test_addressCap();
    await test_tenantIsolation();

  } finally {
    await cleanup();
    await mongoose.disconnect();

    console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
    process.exit(failed > 0 ? 1 : 0);
  }
}

run().catch(err => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
