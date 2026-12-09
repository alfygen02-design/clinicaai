import AskForm from "@/components/AskForm";

export default function AskPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-blue-900 md:text-3xl">
        Ask a Clinical Question
      </h1>
      <p className="mt-2 text-slate-600">
        Type any nursing or clinical question and get a clear, structured answer
        for your level.
      </p>

      <div className="mt-4 rounded-md border border-teal-300 bg-teal-50 p-3 text-sm text-teal-900">
        <strong>Privacy reminder:</strong> never type or paste real patient names,
        hospital numbers or records. This uses a free AI service, so it may
        sometimes be busy or unavailable.
      </div>

      <div className="mt-6">
        <AskForm />
      </div>
    </div>
  );
}