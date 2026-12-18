export const prompts = {
  tasks: [
    "Tasks",
    "Which steps turn the input into an output? Give a recent example.",
    "Welche Schritte führen vom Eingang zum Ergebnis? Nenne ein Beispiel.",
  ],
  responsibilities: [
    "Responsibilities",
    "Who owns the decision and who approves exceptions?",
    "Wer entscheidet und wer gibt Ausnahmen frei?",
  ],
  bottlenecks: [
    "Bottlenecks",
    "Where do cases wait or need rework, and why?",
    "Wo entstehen Wartezeiten oder Nacharbeit und warum?",
  ],
  skills: [
    "Future skills",
    "Which skill will the team need next and what will it enable?",
    "Welche Fähigkeit braucht das Team künftig und wofür?",
  ],
  automation: [
    "Automation potential",
    "Which step could be automated and what must a person check?",
    "Welchen Schritt könnte man automatisieren und was muss ein Mensch prüfen?",
  ],
};
export type Topic = keyof typeof prompts;
export const topics = Object.keys(prompts) as Topic[];
export type Finding = {
  topic: Topic;
  quote: string;
  proposal: string;
  source: string;
};
export function discoveryMarkdown(items: Finding[], task: string) {
  if (!items.length) return [];
  const literal = (s: string) => s.split(/\r\n?|\n/).map((x) => "    " + x);
  return [
    "## Workforce discovery",
    "",
    "Activity under review",
    "",
    ...literal(task),
    "",
    "Reviewed excerpts describe the interviewee’s account. Scenario experiments are AI suggestions for discussion. They do not change simulation parameters.",
    "",
    ...topics.flatMap((k) => {
      const matches = items.filter((x) => x.topic === k);
      return [
        "### " + prompts[k][0],
        "",
        ...(!matches.length
          ? ["Open question — " + prompts[k][1], ""]
          : matches.flatMap((f) => [
              "Reviewed evidence · " + f.source,
              "",
              ...literal(f.quote),
              "",
              ...(f.proposal
                ? ["AI scenario experiment", "", ...literal(f.proposal), ""]
                : []),
            ])),
      ];
    }),
  ];
}
export function DiscoveryReview({
  items,
  remove,
}: {
  items: Finding[];
  remove?: (i: number) => void;
}) {
  return (
    <section className="discovery-summary">
      <h3>Discovery · {new Set(items.map((x) => x.topic)).size}/5 topics</h3>
      {topics.map((k) => (
        <div key={k}>
          <strong>{prompts[k][0]}</strong>
          {!items.some((x) => x.topic === k) && (
            <small>Open · {prompts[k][1]}</small>
          )}
          {items.map(
            (f, i) =>
              f.topic === k && (
                <div key={i}>
                  <p>
                    “{f.quote}” · {f.source}
                  </p>
                  {f.proposal && (
                    <small>AI scenario experiment · {f.proposal}</small>
                  )}
                  {remove && (
                    <button className="text-button" onClick={() => remove(i)}>
                      Remove finding
                    </button>
                  )}
                </div>
              ),
          )}
        </div>
      ))}
    </section>
  );
}
