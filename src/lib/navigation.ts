export type NavItem = {
  href: string;
  label: string;
  description: string;
  phase: number;
};

export const navItems: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    description: "Your starting point for everything in ClinicaAI.",
    phase: 3,
  },
  {
    href: "/upload",
    label: "Upload Questionnaire",
    description:
      "Upload a PDF or image of a clinical questionnaire, review the extracted questions and get answers.",
    phase: 4,
  },
  {
    href: "/ask",
    label: "Ask a Clinical Question",
    description:
      "Type any nursing or clinical question and get a clear, structured answer.",
    phase: 5,
  },
  {
    href: "/topics",
    label: "Topic Explorer",
    description:
      "Search any condition, procedure or clinical concept and explore it.",
    phase: 7,
  },
  {
    href: "/revision",
    label: "Revision Notes",
    description: "Turn any topic into short, clear revision notes.",
    phase: 7,
  },
  {
    href: "/practice",
    label: "Practice Questions",
    description:
      "Practise multiple-choice, short-answer, structured and case-study questions.",
    phase: 7,
  },
  {
    href: "/flashcards",
    label: "Flashcards",
    description: "Create and review flashcards for important clinical concepts.",
    phase: 7,
  },
  {
    href: "/saved",
    label: "Saved Resources",
    description: "Find the answers and topics you bookmarked.",
    phase: 7,
  },
  {
    href: "/history",
    label: "Learning History",
    description: "Revisit your earlier questions and uploaded questionnaires.",
    phase: 9,
  },
  {
    href: "/settings",
    label: "Personalization Settings",
    description:
      "Choose your explanation level, answer length, language and more.",
    phase: 8,
  },
  {
    href: "/account",
    label: "Account Settings",
    description: "Manage your account and delete your data.",
    phase: 9,
  },
];