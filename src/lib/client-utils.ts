export async function imageToDataUrl(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Choose a PNG, JPEG or WebP image.");
  if (file.size > 6_000_000) throw new Error("Image must be smaller than 6 MB.");
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 600 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) { URL.revokeObjectURL(url); reject(new Error("Unable to process image.")); return; }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let output = canvas.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", 0.78);
      if (output.length > 1_400_000) output = canvas.toDataURL("image/jpeg", 0.65);
      URL.revokeObjectURL(url);
      if (output.length > 1_500_000) reject(new Error("Image is too large after compression.")); else resolve(output);
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Unable to read image.")); };
    image.src = url;
  });
}

export function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const escape = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  return `\uFEFF${headers.map(escape).join(",")}\r\n${rows.map((row) => headers.map((key) => escape(row[key])).join(",")).join("\r\n")}`;
}
export function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);
}
