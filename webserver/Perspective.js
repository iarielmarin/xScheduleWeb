// npm i node-fetch (si tu Node no trae fetch nativo)
async function moderarConPerspective(texto, apiKey) {
  const url = `https://commentanalyzer.googleapis.com/v1alpha1/comments:analyze?key=${apiKey}`;

  const body = {
    comment: { text: texto },
    languages: ["es"],               // o ["en"] si moderas inglés
    requestedAttributes: {
      TOXICITY: {},
      INSULT: {},
      THREAT: {}
    }
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  const data = await res.json();

  // Score 0..1 (más alto = más probable)
  const scores = Object.fromEntries(
    Object.entries(data.attributeScores).map(([k, v]) => [k, v.summaryScore.value])
  );

  // Umbral típico (ajústalo con datos reales)
  const ofensivo = (scores.TOXICITY ?? 0) >= 0.75;

  return { ofensivo, scores };
}
