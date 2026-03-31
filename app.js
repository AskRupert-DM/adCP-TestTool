require('dotenv').config();
const createError = require('http-errors');
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const session = require('express-session');
const KnexSessionStore = require('connect-session-knex')(session);
const helmet = require('helmet');
const flash = require('connect-flash');
const { knex, scheduleExpiredSessionCleanup } = require('./config/db');
const { basePathMiddleware, localsMiddleware } = require('./middlewares/basePath');
const { requireAuthUnlessPublic } = require('./middlewares/auth');

const authRoutes = require('./routes/auth');
const toolsRoutes = require('./routes/tools');

const app = express();

// Config
const BASE_PATH = process.env.BASE_PATH || '/';

// view engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'pug');

// security headers
app.use(
    helmet({
      crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
      // referrerPolicy: { policy: "no-referrer-when-downgrade" }, // good for localhost + Google
      referrerPolicy: { policy: "origin-when-cross-origin" },
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: [
            "'self'",
            "https://cdn.jsdelivr.net",
            "https://accounts.google.com",
            "https://apis.google.com",
            (req, res) => `'nonce-${res.locals.cspNonce}'`,
          ],
          styleSrc: ["'self'", "https://cdn.jsdelivr.net", "'unsafe-inline'", "https://accounts.google.com"],
          imgSrc: ["'self'", "data:", "https:"],
          connectSrc: ["'self'", "https://accounts.google.com", "https://cdn.jsdelivr.net"],
          frameSrc: ["'self'", "https://accounts.google.com"],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: null,
        },
      },
      crossOriginEmbedderPolicy: false,
    })
);

app.use(morgan('dev'));
app.use(express.json());

// JSON parsing error handler - must be immediately after express.json()
app.use(function(err, req, res, next) {
  console.log('JSON parse error', err);
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    console.error('[JSON Parse Error]', err.message);
    return res.status(400).json({
      error: 'Invalid JSON',
      message: 'The request body contains invalid or malformed JSON. Please check your JSON syntax and try again.',
      details: err.message
    });
  }
  next(err);
});

app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

// static under base path
// do not insert BASE_PATH here - nginx forwards with trailing / which removes the directory portion so it should be served from root
app.use(express.static(path.join(__dirname, 'public')));

// sessions - match adcp-sales-ui so sessions are shared
const SessionStore = KnexSessionStore;
const sessionConfig = {
  name: process.env.SESSION_COOKIE_NAME || 'adcp.sid',
  secret: process.env.SESSION_SECRET || 'change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: (parseInt(process.env.SESSION_TTL_MINUTES || '60', 10)) * 60 * 1000,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
  }
};
if ((process.env.SESSION_STORE || 'knex') === 'knex') {
  sessionConfig.store = new SessionStore({
    knex,
    tablename: 'ui_sessions',
    createtable: true
  });
}
app.use(session(sessionConfig));

// Schedule periodic cleanup of expired sessions (ui_sessions.expires_at in the past)
try {
  if ((process.env.SESSION_STORE || 'knex') === 'knex') {
    const { every } = scheduleExpiredSessionCleanup();
    console.log(`[sessions] scheduled expired-session cleanup every ${every}ms`);
  }
} catch (e) {
  console.warn('[sessions] failed to schedule cleanup', e);
}
app.use(flash());

// base path and locals
app.use(basePathMiddleware);
app.use(localsMiddleware);

// public routes
app.use('/', authRoutes);

// auth guard for the rest
app.use(requireAuthUnlessPublic);

// app routes
app.use('/', toolsRoutes);

// catch 404 and forward to error handler
app.use(function(req, res, next) {
  next(createError(404));
});

// error handler
app.use(function(err, req, res, next) {
  const status = err && err.status ? err.status : 500;
  const isNotFound = status === 404;

  // Never expose stack traces for 404s; for other errors show stack only in development
  res.locals.message = isNotFound ? 'Not Found' : (err && err.message) || 'Error';
  res.locals.error = (!isNotFound && req.app.get('env') === 'development') ? err : {};

  res.status(status);
  res.render('error');
});

module.exports = app;
