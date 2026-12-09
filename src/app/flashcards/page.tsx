import FlashcardsTool from "@/components/FlashcardsTool";

export default function FlashcardsPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-blue-900 md:text-3xl">
        Flashcards
      </h1>
      <p className="mt-2 text-slate-600">
        Create flashcards for important clinical concepts and review them with
        spaced repetition.
      </p>

      <div className="mt-6">
        <FlashcardsTool />
      </div>
    </div>
  );
}