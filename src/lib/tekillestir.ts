// "Neden riskli?" tekilleştirme — aynı bulgu farklı kaynaklardan (tespit sinyali + derin analiz) az farklı
// cümleyle iki kez gelebiliyor. Satır normalize edilir (küçük harf, noktalama yok, tek boşluk); ilk 40
// karakteri önceki bir satırla aynı olan ya da önceki bir satır zaten USOM'dan söz ederken yine USOM içeren
// satır atılır. Sıra korunur, ilk gelen kalır.
export function tekillestir(satirlar: readonly string[]): string[] {
  const out: string[] = [];
  const gorulen = new Set<string>();
  let usomVar = false;
  for (const s of satirlar) {
    const n = s.toLocaleLowerCase("tr-TR").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
    if (!n) continue;
    const anahtar = n.slice(0, 40);
    const usom = n.includes("usom");
    if (gorulen.has(anahtar) || (usom && usomVar)) continue;
    out.push(s);
    gorulen.add(anahtar);
    if (usom) usomVar = true;
  }
  return out;
}
