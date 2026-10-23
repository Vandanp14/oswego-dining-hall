// Gemini REST client over an injected httpFn. The key travels only in the x-goog-api-key header.
// Falls through to the next model on any failure except a rejected key, and when acceptFn rejects the text.

function geminiGenerate_(request, httpFn, apiKey, models, acceptFn) {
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
    if (res.code === 401 || res.code === 403) throw new Error('Gemini key rejected (' + res.code + ')');
    if (res.code !== 200) { errors.push(model + ': ' + res.code); continue; }
    let text = '';
    try { text = JSON.parse(res.body).candidates[0].content.parts.map(p => p.text || '').join(''); } catch (e) { text = ''; }
    if (!text) { errors.push(model + ': empty'); continue; }
    if (acceptFn && !acceptFn(text)) { errors.push(model + ': unusable output'); continue; }
    return { text, model };
  }
  throw new Error('Gemini models exhausted (' + errors.join(', ') + ')');
}
