import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import twilio from 'twilio';
import { transcribeRecording } from './services/transcription.js';
import { extractEventData } from './services/extraction.js';
import { appendToTracker, getFollowUps, appendToFollowUps } from './services/sheets.js';
import { config, myCellNumber } from './config.js';

const { twiml } = twilio;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, '..', 'public');

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(publicDir));

app.get('/config', (req, res) => {
  res.json({ myCellNumber });
});

app.get('/api/followups', async (req, res) => {
  try {
    const followUps = await getFollowUps();
    res.json(followUps);
  } catch (err) {
    console.error('Error fetching follow-ups:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/followups', async (req, res) => {
  try {
    const { venue_name, venue_city, venue_state, venue_phone, client_name, notes } = req.body;
    if (!venue_name || !venue_phone) {
      return res.status(400).json({ error: 'Missing venue_name or venue_phone' });
    }
    await appendToFollowUps({ venue_name, venue_city, venue_state, venue_phone, client_name, notes });
    res.json({ success: true });
  } catch (err) {
    console.error('Error adding follow-up:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/webhook/voice', async (req, res) => {
  console.log('Webhook /voice body:', req.body);
  console.log('Webhook /voice query:', req.query);
  const response = new twiml.VoiceResponse();
  const dial = response.dial({
    record: 'record-from-answer',
    recordingStatusCallback: `${config.baseUrl}/webhook/recording`,
    recordingStatusCallbackEvent: ['completed'],
    callerId: config.twilioPhoneNumber
  });
  const venueNumber = req.query.venueNumber;
  console.log('Raw venueNumber:', venueNumber);
  
  // Clean phone number: remove non-digits, ensure +1 prefix
  const cleanNumber = venueNumber.replace(/[^\d]/g, '');
  const formattedNumber = cleanNumber.startsWith('1') ? `+${cleanNumber}` : `+1${cleanNumber}`;
  console.log('Dialing venue:', formattedNumber);
  
  if (!formattedNumber) {
    console.error('ERROR: No venueNumber in query params');
    res.status(500).send('No venue number provided');
    return;
  }
  dial.number(formattedNumber);
  res.type('text/xml').send(response.toString());
});

app.post('/webhook/recording', async (req, res) => {
  try {
    const recordingUrl = req.body.RecordingUrl.startsWith('http') 
      ? req.body.RecordingUrl 
      : `https://api.twilio.com${req.body.RecordingUrl}`;
    const callSid = req.body.CallSid;
    const duration = parseInt(req.body.RecordingDuration || '0');

    console.log(`Recording ready: ${recordingUrl} (${duration}s)`);

    const transcript = await transcribeRecording(recordingUrl);
    console.log('Transcript:', transcript);

    const eventData = await extractEventData(transcript);
    eventData.call_sid = callSid;
    eventData.call_duration_seconds = duration;
    eventData.call_recording_url = recordingUrl;
    eventData.created_at = new Date().toISOString();

    await appendToTracker(eventData);
    console.log('Data written to Google Sheets');

    res.sendStatus(200);
  } catch (err) {
    console.error('Recording webhook error:', err);
    res.sendStatus(500);
  }
});

app.post('/dial', async (req, res) => {
  try {
    const { venueNumber, venueName } = req.body;
    if (!venueNumber) return res.status(400).json({ error: 'Missing "venueNumber" parameter' });

    // Use myCellNumber from config, not from request
    const to = myCellNumber;
    const cleanVenue = venueNumber.replace(/[^\d]/g, '');
    const formattedVenue = cleanVenue.startsWith('1') ? `+${cleanVenue}` : `+1${cleanVenue}`;

    const twilioClient = (await import('twilio')).default(config.twilio.accountSid, config.twilio.authToken);
    const webhookUrl = `${config.baseUrl}/webhook/voice?venueNumber=${encodeURIComponent(formattedVenue)}`;
    const call = await twilioClient.calls.create({
      to,
      from: config.twilio.phoneNumber,
      url: webhookUrl,
      statusCallback: `${config.baseUrl}/webhook/status`,
      statusCallbackEvent: ['completed'],
      statusCallbackMethod: 'POST'
    });

    res.json({ callSid: call.sid, status: call.status, venueName });
  } catch (err) {
    console.error('Dial error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => res.json({ ok: true }));

app.listen(config.port, () => {
  console.log(`Server running on port ${config.port}`);
  console.log(`Webhook base URL: ${config.baseUrl}`);
});