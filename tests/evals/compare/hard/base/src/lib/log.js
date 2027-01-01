export function memoryLog() {
  const lines = [];
  const write = (level) => (message, fields = {}) => lines.push({ level, message, ...fields });
  return { lines, info: write('info'), warn: write('warn'), error: write('error') };
}
