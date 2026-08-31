import OpenAI from 'openai';
import { transcriptionConfig } from '../config.js';
import { twilioConfig } from '../config.js';

const openai = new OpenAI({ apiKey: transcriptionConfig.apiKey });

export async function transcribeRecording(recordingUrl) {
  const auth = Buffer.from(`${twilioConfig.accountSid}:${twilioConfig.authToken}`).toString('base64');
  
  const response = await fetch(recordingUrl, {
    headers: {
      'Authorization': `Basic ${auth}`
    }
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch recording: ${response.status} ${response.statusText}`);
  }
  const audioBuffer = await response.arrayBuffer();
  const audioFile = new File([Buffer.from(audioBuffer)], 'recording.wav', { type: 'audio/wav' });

  const transcription = await openai.audio.transcriptions.create({
    file: audioFile,
    model: 'gpt-4o-mini-transcribe',
    language: 'en',
    response_format: 'text'
  });

  return transcription;
}