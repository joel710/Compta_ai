"use strict";

const path = require("path");

/**
 * Parse an uploaded document buffer into structured data.
 * Optional npm packages (xlsx, mammoth, pdf-parse) degrade gracefully if absent.
 *
 * @param {string} filename
 * @param {string} mimeType
 * @param {Buffer} buffer
 * @returns {Promise<object>}
 */
async function parseDocument(filename, mimeType, buffer) {
  const ext = path.extname(filename).toLowerCase();

  // CSV — native, no dependencies
  if (ext === ".csv" || (mimeType || "").includes("csv")) {
    const text  = buffer.toString("utf8").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const lines = text.split("\n").filter((l) => l.trim());
    if (!lines.length) return { type: "csv", filename, headers: [], rows: [], row_count: 0 };

    const sep     = lines[0].includes(";") ? ";" : ",";
    const headers = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, ""));
    const rows    = lines.slice(1, 201).map((l) => {
      const vals = l.split(sep).map((v) => v.trim().replace(/^"|"$/g, ""));
      return Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? ""]));
    });
    return { type: "csv", filename, headers, rows, row_count: lines.length - 1 };
  }

  // Excel
  if ([".xlsx", ".xls"].includes(ext)) {
    try {
      const XLSX = require("xlsx");
      const wb   = XLSX.read(buffer, { type: "buffer" });
      const out  = {};
      for (const name of wb.SheetNames)
        out[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: "" });
      return { type: "xlsx", filename, sheets: out, sheet_names: wb.SheetNames };
    } catch (e) {
      if (e.code === "MODULE_NOT_FOUND")
        return { type: "xlsx", filename, error: "Run `npm install xlsx` to enable Excel parsing." };
      throw e;
    }
  }

  // Word DOCX
  if (ext === ".docx") {
    try {
      const mammoth = require("mammoth");
      const result  = await mammoth.extractRawText({ buffer });
      return { type: "docx", filename, text: result.value };
    } catch (e) {
      if (e.code === "MODULE_NOT_FOUND")
        return { type: "docx", filename, error: "Run `npm install mammoth` to enable Word parsing." };
      throw e;
    }
  }

  // PDF
  if (ext === ".pdf") {
    try {
      const pdfParse = require("pdf-parse");
      const data     = await pdfParse(buffer);
      return { type: "pdf", filename, text: data.text, pages: data.numpages };
    } catch (e) {
      if (e.code === "MODULE_NOT_FOUND")
        return { type: "pdf", filename, error: "Run `npm install pdf-parse` to enable PDF parsing." };
      throw e;
    }
  }

  // Plain text
  if ([".txt", ".md", ".log", ".rst"].includes(ext) || (mimeType || "").startsWith("text/")) {
    return { type: "text", filename, text: buffer.toString("utf8").slice(0, 50_000) };
  }

  // Image — return base64 for vision-capable models
  const imgExts = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".tiff"];
  if (imgExts.includes(ext) || (mimeType || "").startsWith("image/")) {
    const mt = mimeType || (ext === ".png" ? "image/png" : "image/jpeg");
    return {
      type    : "image",
      filename,
      base64  : buffer.toString("base64"),
      mimeType: mt,
      size_kb : Math.round(buffer.length / 1024),
    };
  }

  return { type: "unknown", filename, error: `Unsupported format: ${ext}` };
}

module.exports = { parseDocument };
