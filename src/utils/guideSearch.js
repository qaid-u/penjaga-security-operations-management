const textOf = content => [content.penerangan, content.tujuan, content.lokasi, content.prasyarat, ...(content.langkah || []), content.hasil, ...(content.tip || []), ...(content.amaran || []), ...(content.imej || []).flatMap(image => [image.kapsyen, ...(image.petunjuk || [])])].filter(Boolean);

// Every word must appear somewhere; title matches come first.
export function searchGuides(guides, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return guides.map(guide => {
    const lines = textOf(guide.kandungan);
    const title = guide.tajuk.toLowerCase();
    const all = [title, guide.kategori, ...lines].join(' ').toLowerCase();
    if (!words.every(word => all.includes(word))) return null;
    const hit = lines.find(line => words.some(word => line.toLowerCase().includes(word))) || guide.kandungan.penerangan || '';
    return { guide, snippet: hit.replaceAll(' :: ', ': '), score: words.filter(word => title.includes(word)).length };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
}
