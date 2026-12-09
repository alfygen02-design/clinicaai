import LearnTool from "@/components/LearnTool";

const facets = [
  { label: "Causes and risk factors", template: "Explain the causes and risk factors of {topic}." },
  { label: "Pathophysiology", template: "Explain the pathophysiology of {topic}." },
  { label: "Clinical manifestations", template: "Explain the signs, symptoms and clinical manifestations of {topic}." },
  { label: "Investigations", template: "Explain the investigations and diagnosis of {topic}." },
  { label: "Medical management", template: "Explain the medical management of {topic}." },
  { label: "Nursing management", template: "Explain the nursing management of {topic}, with the rationale for each intervention." },
  { label: "Complications", template: "Explain the complications of {topic} and how nurses detect them early." },
  { label: "Patient education", template: "Explain the patient education points for {topic}." },
  { label: "Prevention", template: "Explain the prevention of {topic}." },
];

export default function TopicsPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-blue-900 md:text-3xl">Topic Explorer</h1>
      <p className="mt-2 text-slate-600">
        Search any condition, procedure or clinical concept. Start with an overview, then go deeper one part at a
        time.
      </p>

      <div className="mt-6">
        <LearnTool
          inputLabel="Condition, procedure or concept"
          placeholder="Example: Pneumonia, Wound dressing, Pre-eclampsia"
          primary={{
            label: "Explore topic",
            template:
              "Give a clear overview of {topic} for a nursing student: what it is, why it matters in nursing, the key ideas to understand, and which related topics to explore next.",
          }}
          followUpsTitle="Go deeper"
          followUps={facets}
        />
      </div>
    </div>
  );
}