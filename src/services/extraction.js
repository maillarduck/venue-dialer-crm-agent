import OpenAI from 'openai';
import { llmConfig } from '../config.js';

const openai = new OpenAI({ apiKey: llmConfig.apiKey });

const EXTRACTION_PROMPT = `You are an AI assistant that extracts structured event booking data from phone call transcripts.
The user runs an events business booking venues on behalf of clients.

Extract the following fields from the transcript. Return ONLY valid JSON.
If a field is not mentioned, use null.

Fields:
- client_name: Name of the client/organization hosting the event
- venue_name: Name of the venue being discussed
- venue_phone: Phone number of the venue mentioned in the call
- event_date: Date of the event (ISO format YYYY-MM-DD if possible)
- event_time: Time of the event (e.g., "6:00 PM", "18:00", "afternoon")
- venue_city: City where the venue is located
- venue_state: State where the venue is located
- venue_country: Country where the venue is located
- quoted_price: Quoted price for the venue (number, USD)
- max_attendees: Maximum number of attendees/capacity discussed
- deposit_required: Deposit amount or percentage mentioned
- special_requirements: Any special requirements, A/V needs, catering, etc.
- follow_up_date: Any follow-up date mentioned (ISO format YYYY-MM-DD)
- blockers: Any action items or blockers mentioned that need to be resolved before the venue can provide a quote or reserve a slot (e.g., "need to send insurance cert", "waiting on client approval", "need to check availability with manager")
- notes: Any other relevant details

Transcript:
{{TRANSCRIPT}}

Return JSON only:`;

export async function extractEventData(transcript) {
  const prompt = EXTRACTION_PROMPT.replace('{{TRANSCRIPT}}', transcript);

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0,
    response_format: { type: 'json_object' }
  });

  const content = completion.choices[0].message.content;
  const parsed = JSON.parse(content);

  return {
    client_name: parsed.client_name ?? null,
    venue_name: parsed.venue_name ?? null,
    venue_phone: parsed.venue_phone ?? null,
    event_date: parsed.event_date ?? null,
    event_time: parsed.event_time ?? null,
    venue_city: parsed.venue_city ?? null,
    venue_state: parsed.venue_state ?? null,
    venue_country: parsed.venue_country ?? null,
    quoted_price: parsed.quoted_price ?? null,
    max_attendees: parsed.max_attendees ?? null,
    deposit_required: parsed.deposit_required ?? null,
    special_requirements: parsed.special_requirements ?? null,
    follow_up_date: parsed.follow_up_date ?? null,
    blockers: parsed.blockers ?? null,
    notes: parsed.notes ?? null
  };
}