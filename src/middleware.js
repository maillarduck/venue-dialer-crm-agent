import crypto from 'crypto';
import twilio from 'twilio';
import { config } from './config.js';

// Twilio signs every webhook request with X-Twilio-Signature, computed from
// the exact URL it called plus the POST body. Verifying it stops anyone who
// isn't Twilio from forging /webhook/voice or /webhook/recording requests.
export function validateTwilioSignature(req, res, next) {
  const signature = req.headers['x-twilio-signature'];
  const url = `${config.baseUrl}${req.originalUrl}`;
  const isValid = signature && twilio.validateRequest(config.twilio.authToken, signature, url, req.body);

  if (!isValid) {
    console.error(`Rejected unsigned/invalid Twilio request to ${url}`);
    return res.status(403).send('Invalid Twilio signature');
  }
  next();
}

function timingSafeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) {
    // still run a comparison of equal length to avoid leaking length via timing
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

// Everything except the Twilio webhooks and /health is a single-user tool -
// gate it behind HTTP Basic Auth so a leaked/guessed URL alone isn't enough.
export function requireDashboardAuth(req, res, next) {
  const { username, password } = config.dashboard;
  if (!username || !password) {
    console.error('DASHBOARD_USERNAME/DASHBOARD_PASSWORD not set - refusing to serve unauthenticated');
    return res.status(500).send('Server misconfigured: dashboard credentials not set');
  }

  const header = req.headers.authorization || '';
  const [scheme, encoded] = header.split(' ');
  const decoded = scheme === 'Basic' && encoded ? Buffer.from(encoded, 'base64').toString() : '';
  const sepIdx = decoded.indexOf(':');
  const user = sepIdx === -1 ? decoded : decoded.slice(0, sepIdx);
  const pass = sepIdx === -1 ? '' : decoded.slice(sepIdx + 1);

  if (timingSafeEqual(user, username) && timingSafeEqual(pass, password)) {
    return next();
  }

  res.set('WWW-Authenticate', 'Basic realm="Venue Dialer"');
  return res.status(401).send('Authentication required');
}
