const express = require('express');
const router = express.Router();
const { verifyLogin, verifyGoogleToken, findOrCreateGoogleUser } = require('../services/auth');

router.get('/login', (req, res) => {
  res.render('auth/login', { title: 'Login' });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  const result = await verifyLogin(email, password);
  if (!result.ok) {
    if (req.flash) req.flash('error', result.reason || 'Login failed');
    return res.redirect((process.env.BASE_PATH || '/') + 'login');
  }
  req.session.user = {
    id: result.user.id,
    tenant_id: result.user.tenant_id,
    email: result.user.email,
    name: result.user.name || result.user.full_name || result.user.email,
    role: result.user.role
  };
  if (req.flash) req.flash('success', 'Welcome');
  res.redirect((process.env.BASE_PATH || '/') + '');
});

/**
 * Google OAuth2 callback. Allow *@ozoneproject.com, or me or rupesh
 */
router.post('/auth/google/callback', async (req, res) => {
  const { credential } = req.body;
  console.log('Google login callback: credential=', credential);
  if (!credential) {
    req.flash('error', 'Google login failed: missing credential');
    return res.redirect((process.env.BASE_PATH || '/') + 'login');
  }

  const verification = await verifyGoogleToken(credential);
  console.log('Google login callback: verification=', verification);

  /*
  verification is like:

   {
    ok: true,
    payload: {
      iss: 'https://accounts.google.com',
      azp: '805844818494-7uueopp413eb1qadr8o2qtvkg390usnn.apps.googleusercontent.com', <-- our client ID
      aud: '805844818494-7uueopp413eb1qadr8o2qtvkg390usnn.apps.googleusercontent.com', <-- our client ID
      sub: '102975615219560277039', <-- this is the user's ID'
      email: 'me@gmail.com',
      email_verified: true,
      nbf: 1767892456,
      name: 'dave rabbits',
      picture: 'https://lh3.googleusercontent.com/a/ACg8ocLutX_xxxyyy',
      given_name: 'dave',
      family_name: 'rabbits',
      iat: 1767892756,
      exp: 1767896356,
      jti: '4dc7d010ab7ad2f5de98bef9f12339fc94aede31'
    }
  }
  */


  if (!verification.ok) {
    req.flash('error', 'Google login failed: ' + verification.reason);
    return res.redirect((process.env.BASE_PATH || '/') + 'login');
  }

  const fullName = `${verification.payload.given_name} ${verification.payload.family_name}`.toLowerCase();
  if(['mark birch', 'rupesh lakhani'].includes(fullName)) {
    console.log('Google login callback: allow mark or rupesh');
  } else if(verification.payload.email.indexOf('@ozoneproject.com') < 0) {
    console.error('Google login callback: reject non-ozone email', verification.payload.email);
    req.flash('error', 'Google login failed: email must be @ozoneproject.com');
    return res.redirect((process.env.BASE_PATH || '/') + 'login');
  }

  console.log('Google login callback: allow email OK', verification.payload.email);

  const user = await findOrCreateGoogleUser(verification.payload);

  req.session.user = {
    id: user.id,
    tenant_id: user.tenant_id,
    email: user.email,
    name: user.name || user.full_name || user.email,
    role: user.role
  };

  req.flash('success', user.wasCreated ? `Welcome ${verification.payload.given_name}!` : `Welcome back ${verification.payload.given_name}`);
  res.redirect((process.env.BASE_PATH || '/') + '');
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect((process.env.BASE_PATH || '/') + 'login');
  });
});

module.exports = router;
