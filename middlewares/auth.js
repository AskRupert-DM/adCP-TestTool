function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  if (req.flash) req.flash('error', 'Please log in');
  const base = (process.env.BASE_PATH || '/');
  return res.redirect(base + 'login');
}

function requireAuthUnlessPublic(req, res, next) {
  const url = req.path || '';
  // Allow auth routes and static
  if (url.startsWith('/login') || url.startsWith('/logout') || url.startsWith('/stylesheets') || url.startsWith('/javascripts')) {
    return next();
  }
  return requireAuth(req, res, next);
}

module.exports = { requireAuth, requireAuthUnlessPublic };
