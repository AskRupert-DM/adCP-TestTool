const crypto = require('crypto');

const argon2 = require('argon2');
const { OAuth2Client } = require('google-auth-library');
const { findUserByEmail, updateUser, knex } = require('../config/db');

const TENANT_ID = process.env.UI_TENANT_ID || 'ozone';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

async function verifyGoogleToken(token) {
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: token,
      audience: GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    return { ok: true, payload };
  } catch (error) {
    return { ok: false, reason: error.message };
  }
}

/**
 * Find or create a google user, during the google sign-in response
 * @param payload
 * @return {Promise<{id: UUID, email, name, tenant_id: (*|string), ui_status: string, secret: UUID}|*>}
 */
async function findOrCreateGoogleUser(payload) {
  const { email, name, sub } = payload;
  let user = await findUserByEmail(email, TENANT_ID);

  if (user) {
    // If user exists but is not active, we might want to activate them if they sign in via Google
    if (user.ui_status !== 'active') {
      await enableUserForUI(user.id);
      user.ui_status = 'active';
    }
    user.wasCreated = false;
    return user;
  }

  // Create new user
  const id = crypto.randomUUID();
  const newUser = {
    id,
    email,
    name,
    tenant_id: TENANT_ID,
    ui_status: 'active',
    secret: crypto.randomUUID(),
    last_login: new Date(),
    google_id: sub
    // we don't set ui_password for Google users
  };

  await knex('users').insert(newUser);
  newUser.wasCreated = true;
  return newUser;
}

async function verifyLogin(email, password) {
  const user = await findUserByEmail(email, TENANT_ID);
  if (!user) return { ok: false, reason: 'Invalid credentials' };
  // Enforce UI status
  if (!user.ui_status || String(user.ui_status).trim() === '') {
    return { ok: false, reason: 'Account not enabled for UI' };
  }
  if (user.ui_status === 'pending') {
    return { ok: false, reason: 'Email not verified' };
  }
  const hashed = user.ui_password || user.password_hash || user.password; // try alternatives
  if (!hashed) return { ok: false, reason: 'No password set' };
  try {
    const valid = await argon2.verify(hashed, password);
    if (!valid) return { ok: false, reason: 'Invalid credentials' };
  } catch (e) {
    return { ok: false, reason: 'Invalid credentials' };
  }
  return { ok: true, user };
}
async function hashPassword(plain) {
  return argon2.hash(plain, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
}

function newVerificationToken() {
  return crypto.randomBytes(24).toString('hex');
}

async function enableUserForUI(userId) {
  await updateUser(userId, { ui_status: 'active' });
}


module.exports = { verifyLogin, verifyGoogleToken, findOrCreateGoogleUser, hashPassword, newVerificationToken, enableUserForUI  };
