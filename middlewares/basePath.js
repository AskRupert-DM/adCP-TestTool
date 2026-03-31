function basePathMiddleware(req, res, next) {
  const basePath = (process.env.BASE_PATH || '/').replace(/\/$/, '/');
  req.basePath = basePath;
  res.locals.basePath = basePath; // so views can use it
  next();
}

function localsMiddleware(req, res, next) {
  res.locals.appName = process.env.APP_NAME || 'ADCP Test Tools';
  res.locals.basePath = req.basePath || process.env.BASE_PATH || '/';
  res.locals.currentUser = req.session ? req.session.user : null;
  res.locals.googleLoginRedirectUrl = process.env.GOOGLE_LOGIN_REDIRECT_URL;
  res.locals.googleClientId = process.env.GOOGLE_CLIENT_ID;
  res.locals.flash = {
    success: req.flash ? req.flash('success') : [],
    error: req.flash ? req.flash('error') : [],
    info: req.flash ? req.flash('info') : []
  };
  next();
}

module.exports = { basePathMiddleware, localsMiddleware };
