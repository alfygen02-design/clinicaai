import PracticeTool from "@/components/PracticeTool";

export default function PracticePage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-blue-900 md:text-3xl">
        Practice Questions
      </h1>
      <p className="mt-2 text-slate-600">
        Choose a topic and test yourself. You will see the answers and
        explanations after you attempt each question.
      </p>

      <div className="mt-4 rounded-md border border-teal-300 bg-teal-50 p-3 text-sm text-teal-900">
        <strong>Reminder:</strong> questions are written by AI and can contain
        mistakes. Case studies are made-up educational scenarios, not real
        patients. Never type real patient details.
      </div>

      <div className="mt-6">
        <PracticeTool />
      </div>
    </div>
  );
}