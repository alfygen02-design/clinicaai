import UploadWorkbench from "@/components/UploadWorkbench";

export default function UploadPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold text-blue-900 md:text-3xl">
        Upload Questionnaire
      </h1>
      <p className="mt-2 text-slate-600">
        Upload a PDF or Word document, or take photos of a paper questionnaire.
        You will review and correct the questions before any answers are
        generated.
      </p>

      <div className="mt-4 rounded-md border border-teal-300 bg-teal-50 p-3 text-sm text-teal-900">
        <strong>Privacy reminder:</strong> do not upload anything that identifies a
        real patient, such as names, hospital numbers or photographs. Documents
        are read in memory and are not stored in this version.
      </div>

      <div className="mt-6">
        <UploadWorkbench />
      </div>
    </div>
  );
}