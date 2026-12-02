// Marka bağlamı — seçili markayı ve o markanın CANLI verisini (backend'den) tüm panele sağlar.
// Statik customer-data yerine bunu kullanırız: customer/observations/official artık gerçek.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchBrands, fetchAdaylar, toObservation, computeReference, grupla, type Brand, type Aday, type Observation, type Reference, type Site } from "./api";

type Customer = { name: string; anahtar: string; updated: string; reference: Reference };
type Official = { domain: string; label: string };
type BrandCtx = {
  brands: Brand[];
  brand: Brand | null;
  setBrand: (anahtar: string) => void;
  customer: Customer;
  observations: Observation[]; // Elendi HARİÇ — müşterinin gördüğü adresler
  elenenler: Observation[];    // inceleme "ilgisiz" denenler — ayrı sekmede, gürültü yapmaz
  siteler: Site[];             // observations SİTE bazlı gruplanmış + sıralı — TEK SAYI KAYNAĞI
  elenenSiteler: Site[];
  adaylar: Aday[];
  official: Official[];
  loading: boolean;
  error: unknown;
};
const Ctx = createContext<BrandCtx | null>(null);
const STORAGE = "mirleon-brand";
const BOS_REF: Reference = { total: 0, adres: 0, active: 0, watch: 0, review: 0, reported: 0, closed: 0, new: 0, yayinda: 0, elenen: 0 };

export function BrandProvider({ children }: { children: ReactNode }) {
  const brandsQ = useQuery({ queryKey: ["brands"], queryFn: () => fetchBrands(), staleTime: 300_000 });
  const brands = useMemo(() => brandsQ.data ?? [], [brandsQ.data]);

  const [sel, setSel] = useState<string>(() => {
    try { return localStorage.getItem(STORAGE) || ""; } catch { return ""; }
  });
  const anahtar = sel && brands.some((b) => b.anahtar === sel)
    ? sel
    : brands.find((b) => b.yaygin)?.anahtar ?? brands[0]?.anahtar ?? "";
  const brand = brands.find((b) => b.anahtar === anahtar) ?? null;
  const setBrand = (a: string) => { setSel(a); try { localStorage.setItem(STORAGE, a); } catch { /* yoksay */ } };

  const adaylarQ = useQuery({ queryKey: ["adaylar", anahtar], queryFn: () => fetchAdaylar(anahtar), enabled: !!anahtar, staleTime: 60_000, refetchInterval: 60_000 });
  const adaylar = useMemo(() => adaylarQ.data ?? [], [adaylarQ.data]);

  const tumu = useMemo(() => {
    const u = [...new Map(adaylar.map((a) => [a.domain, a])).values()];
    return u.map(toObservation).sort((x, y) => y.risk - x.risk);
  }, [adaylar]);
  const observations = useMemo(() => tumu.filter((o) => o.status !== "Elendi"), [tumu]);
  const elenenler = useMemo(() => tumu.filter((o) => o.status === "Elendi"), [tumu]);
  const siteler = useMemo(() => grupla(observations), [observations]);
  const elenenSiteler = useMemo(() => grupla(elenenler), [elenenler]);
  const reference = useMemo(() => (adaylar.length ? computeReference(siteler, elenenSiteler.length, observations.length) : BOS_REF), [adaylar.length, siteler, elenenSiteler.length, observations.length]);
  const official = useMemo<Official[]>(
    () => (brand?.resmi ?? []).map((d, i) => ({ domain: d, label: i === 0 ? "Ana site" : "Resmi" })),
    [brand],
  );
  // Veri zamanı yalnız istemcide yazılır: render sırasında new Date() sunucu ile istemcide farklı
  // dakika üretip hidrasyon hatasına (#418) yol açıyordu. Sunucu boş değer basar, istemci doldurur;
  // adaylar her yenilendiğinde zaman güncellenir.
  const [updated, setUpdated] = useState<string>("");
  useEffect(() => {
    setUpdated(new Date().toLocaleString("tr-TR", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }));
  }, [adaylarQ.dataUpdatedAt]);
  const customer = useMemo<Customer>(
    () => ({
      name: brand?.ad ?? "—",
      anahtar,
      updated,
      reference,
    }),
    [brand, anahtar, updated, reference],
  );

  const value: BrandCtx = {
    brands, brand, setBrand, customer, observations, elenenler, siteler, elenenSiteler, adaylar, official,
    loading: brandsQ.isLoading || adaylarQ.isLoading,
    error: brandsQ.error ?? adaylarQ.error,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBrand(): BrandCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useBrand must be used within BrandProvider");
  return c;
}
