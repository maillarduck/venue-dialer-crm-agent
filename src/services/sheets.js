import { google } from 'googleapis';
import { googleConfig } from '../config.js';

let sheetsClient = null;

async function getSheetsClient() {
  if (sheetsClient) return sheetsClient;

  const auth = new google.auth.GoogleAuth({
    keyFile: googleConfig.credentialsPath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets']
  });

  const authClient = await auth.getClient();
  sheetsClient = google.sheets({ version: 'v4', auth: authClient });
  return sheetsClient;
}

const TRACKER_HEADERS = [
  'created_at',
  'call_sid',
  'call_duration_seconds',
  'call_recording_url',
  'client_name',
  'venue_name',
  'venue_phone',
  'event_date',
  'event_time',
  'venue_city',
  'venue_state',
  'venue_country',
  'quoted_price',
  'max_attendees',
  'deposit_required',
  'special_requirements',
  'follow_up_date',
  'blockers',
  'notes'
];

const FOLLOWUP_HEADERS = [
  'venue_name',
  'venue_city',
  'venue_state',
  'venue_phone',
  'client_name',
  'notes'
];

// Lookup venue details from Follow-ups by phone number
export async function lookupVenueByPhone(venuePhone) {
  const sheets = await getSheetsClient();
  const spreadsheetId = googleConfig.spreadsheetId;

  const response = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `Follow-ups!A:F`
  });

  const rows = response.data.values || [];
  if (rows.length < 2) {
    console.log('lookupVenueByPhone: No data in Follow-ups');
    return null;
  }

  const headers = rows[0];
  console.log('lookupVenueByPhone: Headers:', headers);
  
  const headerMap = {};
  headers.forEach((h, i) => {
    const key = h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    headerMap[key] = i;
  });
  console.log('lookupVenueByPhone: Header map:', headerMap);

  const phoneIdx = headerMap.phone_number || headerMap.venue_phone || headerMap.phone || 3;
  const nameIdx = headerMap.venue || headerMap.venue_name || 0;
  const cityIdx = headerMap.city || headerMap.venue_city || 1;
  const stateIdx = headerMap.state || headerMap.venue_state || 2;
  const clientIdx = headerMap.client || headerMap.client_name || 4;

  console.log('lookupVenueByPhone: Indices:', { phoneIdx, nameIdx, cityIdx, stateIdx, clientIdx });

  // Clean the input phone for comparison
  const cleanInputPhone = venuePhone.replace(/[^\d]/g, '');
  console.log('lookupVenueByPhone: Looking for phone:', cleanInputPhone);

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const rowPhone = (row[phoneIdx] || '').replace(/[^\d]/g, '');
    console.log(`lookupVenueByPhone: Row ${i}: phone="${rowPhone}", name="${row[nameIdx]}", city="${row[cityIdx]}", state="${row[stateIdx]}"`);
    if (rowPhone && rowPhone === cleanInputPhone) {
      console.log('lookupVenueByPhone: MATCH FOUND!');
      return {
        venue_name: row[nameIdx] || '',
        venue_city: row[cityIdx] || '',
        venue_state: row[stateIdx] || '',
        client_name: row[clientIdx] || ''
      };
    }
  }
  console.log('lookupVenueByPhone: No match found');
  return null;
}

export async function appendToTracker(data) {
  const sheets = await getSheetsClient();
  const spreadsheetId = googleConfig.spreadsheetId;
  const sheetName = googleConfig.sheetName;

  // If we have a venue_phone, ALWAYS enrich from Follow-ups (overrides transcript)
  if (data.venue_phone) {
    const venueDetails = await lookupVenueByPhone(data.venue_phone);
    if (venueDetails) {
      // Always use Follow-ups data as source of truth
      data.venue_name = venueDetails.venue_name;
      data.venue_city = venueDetails.venue_city;
      data.venue_state = venueDetails.venue_state;
      data.client_name = venueDetails.client_name;
      console.log('Enriched from Follow-ups (source of truth):', venueDetails);
    }
  }

  const getResponse = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${sheetName}!A1:Z1`
  });

  const existingHeaders = getResponse.data.values?.[0] || [];
  const headersMatch = existingHeaders.length === TRACKER_HEADERS.length &&
    existingHeaders.every((h, i) => h === TRACKER_HEADERS[i]);

  if (!headersMatch) {
    console.log('Headers mismatch, rewriting...');
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetName}!A1`,
      valueInputOption: 'RAW',
      requestBody: { values: [TRACKER_HEADERS] }
    });
  }

  const row = TRACKER_HEADERS.map(h => data[h] ?? '');
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${sheetName}!A:Z`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [row] }
  });
}

export async function getFollowUps() {
  const sheets = await getSheetsClient();
  const spreadsheetId = googleConfig.spreadsheetId;

  const response = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `Follow-ups!A:F`
  });

  const rows = response.data.values || [];
  if (rows.length < 2) return [];

  const headers = rows[0];
  return rows.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => {
      // More robust normalization: lowercase, replace non-alphanum with single underscore
      const key = h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      obj[key] = row[i] || '';
    });
    
    // Normalize to expected field names - handle various header formats
    const cityState = obj.city_state || obj.city___state || obj.city__state || obj.city_state || '';
    const [city = '', state = ''] = cityState.split(',').map(s => s.trim());
    
    const normalized = {
      venue_name: obj.venue || obj.venue_name || '',
      venue_city: city,
      venue_state: state,
      venue_phone: obj.phone_number || obj.venue_phone || obj.phone || '',
      client_name: obj.client || obj.client_name || '',
      notes: obj.notes || ''
    };
    return normalized;
  });
}

export async function appendToFollowUps(data) {
  const sheets = await getSheetsClient();
  const spreadsheetId = googleConfig.spreadsheetId;

  const getResponse = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `Follow-ups!A1:F1`
  });

  if (!getResponse.data.values?.length) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `Follow-ups!A1`,
      valueInputOption: 'RAW',
      requestBody: { values: [FOLLOWUP_HEADERS] }
    });
  }

  const row = FOLLOWUP_HEADERS.map(h => data[h] ?? '');
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `Follow-ups!A:F`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [row] }
  });
}