export function isRajafoliesExcelFile(file: File) {
  return /\.(xlsx|xls)$/i.test(file.name);
}

export function downloadRajafoliesExcel(file: File) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}