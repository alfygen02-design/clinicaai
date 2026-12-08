import Link from "next/link";

const quickActions = [
  {
    href: "/upload",
    title: "Upload Questionnaire",
    text: "Upload a PDF or photo, check the questions and get answers.",
  },
  {
    href: "/ask",
    title: "Ask a Clinical Question",
    text: "Get a clear, structured answer to any nursing question.",
  },
  {
    href: "/topics",
    title: "Topic Explorer",
    text: "Search a condition, procedure or concept.",
  },
  {
    href: "/practice",
    title: "Practice Questions",
    text: "Test yourself with exam-style questions.",
  },
  {
    href: "/revision",
    title: "Revision Notes",
    text: "Short notes for quick revision.",
  },
  {
    href: "/flashcards",
    title: "Flashcards",
    text: "Review key concepts one card at a time.",
  },
];

const steps = [
  { n: "1", title: "Upload or ask", text: "Add a questionnaire or type a question." },
  { n: "2", title: "Review", text: "Check and correct the questions found." },
  { n: "3", title: "Learn", text: "Read the answers and ask follow-up questions." },
  { n: "4", title: "Practise", text: "Revise with notes, flashcards and quizzes." },
];

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <section className="rounded-xl bg-blue-900 p-6 text-white md:p-8">
        <p className="text-sm uppercase tracking-widest text-teal-200">
          Your clinical learning companion
        </p>
        <h1 className="mt-2 text-2xl font-bold md:text-4xl">
          Welcome to ClinicaAI
        </h1>
        <p className="mt-3 max-w-2xl text-blue-100">
          Learn. Understand. Practise. Excel. Choose an action below to begin.
        </p>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-blue-900">Quick actions</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickActions.map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-400 hover:shadow"
            >
              <p className="font-semibold text-blue-900">{a.title}</p>
              <p className="mt-1 text-sm text-slate-600">{a.text}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-blue-900">How it works</h2>
        <ol className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s) => (
            <li
              key={s.n}
              className="rounded-lg border border-slate-200 bg-white p-4"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-500 text-sm font-bold text-white">
                {s.n}
              </span>
              <p className="mt-2 font-semibold text-blue-900">{s.title}</p>
              <p className="mt-1 text-sm text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}