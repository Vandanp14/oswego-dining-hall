// Gemini REST client over an injected httpFn. The key travels only in the x-goog-api-key header.

function geminiGenerate_(request, httpFn, apiKey, models) {
  const errors = [];
  for (const model of models) {
    const res = httpFn({
      method: 'post',
      url: 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      headers: { 'x-goog-api-key': apiKey },
      json: {
        contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: request.schema, temperature: 0.4 },
      },
    });
    if (res.code === 200) {
      try {
        const body = JSON.parse(res.body);
        const text = body.candidates[0].content.parts.map(p => p.text || '').join('');
        if (text) return { text, model };
        errors.push(model + ': empty');
      } catch (e) { errors.push(model + ': bad body'); }
      continue;
    }
    errors.push(model + ': ' + res.code);
    if (res.code !== 429 && res.code !== 503 && res.code !== 500) break;
  }
  throw new Error('Gemini models exhausted (' + errors.join(', ') + ')');
}
