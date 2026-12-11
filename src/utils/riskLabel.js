// Stored values stay English; only the screen is Malay.
export const riskNames = { Low: 'Rendah', Medium: 'Sederhana', High: 'Tinggi', Critical: 'Kritikal', Unknown: 'Belum pasti' };
export const riskLabel = value => riskNames[value] || value;
