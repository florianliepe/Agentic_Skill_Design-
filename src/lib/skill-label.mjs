// Public labels only. Persisted relations and agent requests keep their original IDs.
export function skillLabel(id, category = '') {
  const match = /^(?:DEKRA-SK|EX)-(\d+)$/i.exec(id);
  if (!match) return id;
  const prefix = /^(functional|behaviou?ral|technical)\b/i.exec(category.trim())?.[1][0].toUpperCase();
  return (prefix ? prefix + '-' : '') + 'SK-' + match[1].padStart(4,'0');
}

export function publicText(text, skills) {
  return text?.replace(/\bDEKRA-SK-\d+\b/gi, id =>
    skillLabel(id, skills.find(s => s.id.toLowerCase() === id.toLowerCase())?.category));
}

export function publicSnapshot(value, skills) {
  const labels = new Map(skills.map(s => [s.id.toUpperCase(), skillLabel(s.id,s.category)]));
  return JSON.parse(JSON.stringify(value).replace(/\b(?:DEKRA-SK|EX)-\d+\b/gi,
    id => labels.get(id.toUpperCase()) ?? skillLabel(id)));
}
