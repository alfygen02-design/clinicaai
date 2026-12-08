export default function DisclaimerFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white px-4 py-4 text-xs leading-relaxed text-slate-600 md:px-8">
      <p>
        <strong className="text-blue-900">Educational use only.</strong>{" "}
        ClinicaAI is a learning tool. It does not replace clinical supervision,
        professional judgement or your institution&apos;s approved protocols.
        AI-generated answers can contain errors, so always verify important
        clinical information against authoritative references. Please do not
        upload anything that identifies a real patient, such as names, hospital
        numbers or photographs.
      </p>
    </footer>
  );
}