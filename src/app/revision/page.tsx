import LearnTool from "@/components/LearnTool";

const variants = [
  { label: "Shorter", template: "Create very short revision notes, a one-page summary, on {topic} for a nursing student." },
  { label: "Add a table", template: "Create revision notes on {topic} for a nursing student, using a comparison table wherever it helps." },
  { label: "Exam points", template: "List the most likely examination points on {topic}, with a one-line explanation for each." },
  { label: "Key terms", template: "List the key terms for {topic} with a one-line definition for each." },
];

export default function RevisionPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-blue-900 md:text-3xl">Revision Notes</h1>
      <p className="mt-2 text-slate-600">
        Type a topic and get concise notes you can revise from quickly.
      </p>

      <div className="mt-6">
        <LearnTool
          inputLabel="Topic to revise"
          placeholder="Example: Diabetes mellitus, Infection prevention and control"
          primary={{
            label: "Create revision notes",
            template:
              "Create concise revision notes on {topic} for a nursing student. Use short bullet points under only the headings that fit. Include key facts, red flags to watch for, and three to five likely examination points. Use a mnemonic only if it is a well-established standard one. Make it easy to revise from.",
          }}
          followUpsTitle="Change the notes"
          followUps={variants}
        />
      </div>
    </div>
  );
}