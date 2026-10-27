// Gemini REST client over an injected httpFn. The key travels only in the x-goog-api-key header.
// Falls through to the next model on any failure except a rejected key, and when acceptFn rejects the text.

function geminiGenerate_(request, httpFn, apiKey, models, acceptFn) {
  const errors = [];
  const trail = [];
  const note = (model, result, t0) => { trail.push({ model, result, ms: Date.now() - t0 }); };
  for (const model of models) {
    const t0 = Date.now();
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
    if (res.code !== 200) { note(model, String(res.code), t0); errors.push(model + ': ' + res.code); continue; }
    let text = '';
    try { text = JSON.parse(res.body).candidates[0].content.parts.map(p => p.text || '').join(''); } catch (e) { text = ''; }
    if (!text) { note(model, 'empty', t0); errors.push(model + ': empty'); continue; }
    // acceptFn returns true to accept, or false / a short reason string that lands in the trail.
    const verdict = acceptFn ? acceptFn(text) : true;
    if (verdict !== true) { const why = verdict || 'unusable'; note(model, why, t0); errors.push(model + ': ' + why + ' output'); continue; }
    note(model, 'ok', t0);
    return { text, model, trail };
  }
  const err = new Error('Gemini models exhausted (' + errors.join(', ') + ')');
  err.trail = trail;
  throw err;
}
