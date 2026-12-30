/** Client helpers shared by the rich text and Markdown editors. */

export type UploadedImage = { url: string; alt: string };

export function imageFiles(list: FileList | null | undefined): File[] {
  return Array.from(list ?? []).filter((file) => file.type.startsWith("image/"));
}

export function imageAlt(file: File): string {
  const base = file.name
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return base || "image";
}

/** Upload each image and return its URL and a readable alt text. */
export async function uploadImages(files: File[]): Promise<UploadedImage[]> {
  const uploaded: UploadedImage[] = [];
  for (const file of files) {
    const form = new FormData();
    form.append("file", file);
    form.append("kind", "page");
    try {
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        window.alert(data.error || "Upload failed");
        continue;
      }
      uploaded.push({ url: data.url, alt: imageAlt(file) });
    } catch {
      window.alert("Upload failed");
    }
  }
  return uploaded;
}
