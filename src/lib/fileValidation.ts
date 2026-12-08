export const MAX_FILE_BYTES = 4 * 1024 * 1024; // 4 MB

export type FileCheck =
  | { ok: true; kind: "pdf" | "docx" | "image" }
  | { ok: false; error: string };

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((value, i) => bytes[i] === value);
}

export function identifyFile(fileName: string, bytes: Uint8Array): FileCheck {
  const dot = fileName.lastIndexOf(".");
  const ext = dot >= 0 ? fileName.slice(dot + 1).toLowerCase() : "";

  if (ext === "pdf") {
    return startsWith(bytes, [0x25, 0x50, 0x44, 0x46])
      ? { ok: true, kind: "pdf" }
      : { ok: false, error: "This file is named .pdf but is not a real PDF document." };
  }

  if (ext === "docx") {
    return startsWith(bytes, [0x50, 0x4b])
      ? { ok: true, kind: "docx" }
      : { ok: false, error: "This file is named .docx but is not a real Word document." };
  }

  if (ext === "doc") {
    return {
      ok: false,
      error: "Old .doc files are not supported. Open it in Word and use Save As to save it as .docx.",
    };
  }

  if (ext === "jpg" || ext === "jpeg") {
    return startsWith(bytes, [0xff, 0xd8, 0xff])
      ? { ok: true, kind: "image" }
      : { ok: false, error: "This file is named .jpg but is not a real JPEG image." };
  }

  if (ext === "png") {
    return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])
      ? { ok: true, kind: "image" }
      : { ok: false, error: "This file is named .png but is not a real PNG image." };
  }

  return {
    ok: false,
    error: "Unsupported file type. Please upload a PDF, DOCX, JPG, JPEG or PNG file.",
  };
}