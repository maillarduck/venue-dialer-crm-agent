import 'dotenv/config';

export const config = {
  port: process.env.PORT || 3000,
  baseUrl: process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`,
  myCellNumber: process.env.MY_CELL_NUMBER || '+1xxxxxxxxxx',

  dashboard: {
    username: process.env.DASHBOARD_USERNAME,
    password: process.env.DASHBOARD_PASSWORD
  },

  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID,
    authToken: process.env.TWILIO_AUTH_TOKEN,
    phoneNumber: process.env.TWILIO_PHONE_NUMBER
  },

  transcription: {
    apiKey: process.env.TRANSCRIPTION_API_KEY
  },

  llm: {
    apiKey: process.env.LLM_API_KEY
  },

  google: {
    credentialsPath: process.env.GOOGLE_CREDENTIALS_PATH || './credentials.json',
    spreadsheetId: process.env.GOOGLE_SPREADSHEET_ID,
    sheetName: process.env.GOOGLE_SHEET_NAME || 'Tracker'
  }
};

export const twilioConfig = config.twilio;
export const transcriptionConfig = config.transcription;
export const llmConfig = config.llm;
export const googleConfig = config.google;
export const myCellNumber = config.myCellNumber;