const apiKey = process.env.OPENAI_API_KEY;
const base = (process.env.MODEL_API_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
export const modelAvailable = Boolean(apiKey);

async function call(path, body, signal) {
  const response = await fetch(base + path, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + apiKey,
      ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' })
    },
    body: body instanceof FormData ? body : JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(45000)]) : AbortSignal.timeout(45000)
  });
  if (!response.ok) throw new Error('Модель временно недоступна.');
  return response.json();
}

const textField = { type: 'string' };
const sceneProperties = { title: textField, subject: textField, action: textField, angle: textField, line: textField, subtitle: textField };
const sceneSchema = {
  type: 'object', additionalProperties: false, properties: sceneProperties, required: Object.keys(sceneProperties)
};
const schemas = {
  ideas: { ideas: { type: 'array', items: textField, minItems: 3, maxItems: 3 } },
  script: { scenes: { type: 'array', items: sceneSchema, minItems: 5, maxItems: 5 } },
  chat: { answer: textField }
};

export async function modelText(type, instructions, context, validate) {
  if (!modelAvailable) return null;
  const properties = schemas[type];
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await call('/responses', {
        model: process.env.TEXT_MODEL || 'gpt-4.1-mini',
        store: false,
        instructions: 'Пиши по-русски. Не выдумывай цены, адреса, скидки или отзывы. ' + instructions,
        input: JSON.stringify(context),
        text: { format: { type: 'json_schema', name: type, strict: true, schema: {
          type: 'object', additionalProperties: false, properties, required: Object.keys(properties)
        } } }
      });
      const output = result.output?.flatMap((item) => item.content ?? []).find((item) => item.type === 'output_text');
      const value = JSON.parse(output?.text ?? '');
      if (validate(value)) return value;
    } catch {
      continue;
    }
  }
  return null;
}

export async function speechText(blob, name, signal) {
  if (!modelAvailable) return null;
  const form = new FormData();
  const model = process.env.SPEECH_MODEL || 'gpt-transcribe';
  form.set('model', model);
  form.set('file', blob, name);
  if (model === 'whisper-1') {
    form.set('response_format', 'verbose_json');
    form.set('timestamp_granularities[]', 'word');
    form.set('language', 'ru');
  }
  const result = await call('/audio/transcriptions', form, signal);
  if (typeof result.text !== 'string') throw new Error('Расшифровка недоступна.');
  return {
    text: result.text.trim(),
    words: (result.words ?? []).filter((word) => typeof word.word === 'string' &&
      Number.isFinite(word.start) && Number.isFinite(word.end) && word.end >= word.start)
  };
}

export function productionContext(profile) {
  return {
    niche: profile.niche, services: profile.services, audience: profile.audience,
    advantage: profile.advantage, tone: profile.tone, noFace: profile.noFace,
    frequency: profile.frequency, minutes: profile.minutes
  };
}
