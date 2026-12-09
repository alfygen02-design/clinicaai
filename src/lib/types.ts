export type QuestionOption = {
  label: string;
  text: string;
};

export type ExtractedQuestion = {
  id: string;
  number: string;
  heading: string;
  text: string;
  options: QuestionOption[];
  isCase: boolean;
};

export type ExtractionResult = {
  fileName: string;
  fileType: "pdf" | "docx" | "image";
  pageCount: number | null;
  rawText: string;
  questions: ExtractedQuestion[];
  documentWarnings: string[];
};