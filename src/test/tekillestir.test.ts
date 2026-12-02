import { describe, expect, it } from 'vitest';
import { tekillestir } from '@/lib/tekillestir';

describe('"Neden riskli?" tekilleştirme', () => {
  it('drops a second USOM line worded differently and keeps order', () => {
    expect(tekillestir([
      'USOM resmî zararlı listesinde.',
      'Alan adı 3 gün önce alınmış',
      'Adres USOM tarafından zararlı olarak listelenmiş',
    ])).toEqual(['USOM resmî zararlı listesinde.', 'Alan adı 3 gün önce alınmış']);
  });
  it('drops lines whose first 40 normalised characters match an earlier line', () => {
    expect(tekillestir([
      'Sayfada kart bilgisi isteyen form var; ödeme adımı taklit',
      'sayfada kart bilgisi isteyen form var — ödeme adımı taklit ediliyor!',
      'Marka logosu kullanılıyor',
    ])).toEqual(['Sayfada kart bilgisi isteyen form var; ödeme adımı taklit', 'Marka logosu kullanılıyor']);
  });
  it('keeps distinct lines and skips empty ones', () => {
    expect(tekillestir(['', 'A bulgusu', 'B bulgusu', '  ...  '])).toEqual(['A bulgusu', 'B bulgusu']);
  });
});
