"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DOMYSLNA_KONFIGURACJA_REGUL,
  type KonfiguracjaRegul,
} from "@/domain/wspolne/konfiguracja";
import { ETYKIETY_ROL, type RolaUzytkownika } from "@/domain/wspolne/rbac";
import {
  Save,
  ShieldCheck,
  Database,
  Pencil,
  Trash2,
  X,
  RotateCcw,
  KeyRound,
  Power,
} from "lucide-react";

interface CennikItem {
  id_cennika: number;
  okres_obowiazywania: string;
  od: string;
  do: string;
  stawka_doby: number;
  kaucja_podstawowa: number;
  oplata_administracyjna: number;
  liczba_umow: number;
}

interface PracownikItem {
  id_pracownika: number;
  imie: string;
  nazwisko: string;
  rola: string;
  login: string;
  aktywne: boolean;
}

interface PunktItem {
  id_punktu: number;
  kod: string;
  nazwa: string;
  adres: string;
}

interface LeasingItem {
  id_leasingodawcy: number;
  nazwa: string;
  nip: string;
  adres_korespondencyjny: string;
}

interface OrganItem {
  id_organu: number;
  nazwa: string;
  typ: string;
  adres_korespondencyjny: string;
  adres_e_doreczen: string | null;
}

interface AudytItem {
  id_zdarzenia: number;
  czas: string;
  aktor: string;
  akcja: string;
  tabela: string;
}

const TYPY_ORGANOW: Array<{ value: string; label: string }> = [
  { value: "GITD", label: "GITD / CANARD" },
  { value: "STRAZ_MIEJSKA", label: "Straż Miejska" },
  { value: "POLICJA", label: "Policja" },
  { value: "ZSPP", label: "Zarząd Strefy Płatnego Parkowania" },
  { value: "INNY", label: "Inny organ" },
];

function parsujDateRangeClient(range: string): { od: string; doDaty: string } {
  const m = /^([\[(])(\d{4}-\d{2}-\d{2}),(\d{4}-\d{2}-\d{2})([\])])$/.exec(range.trim());
  if (!m) return { od: "", doDaty: "" };
  const od = m[2];
  let doDaty = m[3];
  if (m[4] === ")") {
    const dt = new Date(`${doDaty}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() - 1);
    doDaty = dt.toISOString().slice(0, 10);
  }
  return { od, doDaty };
}

export function UstawieniaPanelClient({
  aktualnyPracownikId,
  konfiguracja,
  cenniki,
  pracownicy,
  punkty,
  leasingodawcy,
  organy,
  audyt,
}: {
  aktualnyPracownikId: number;
  konfiguracja: KonfiguracjaRegul;
  cenniki: CennikItem[];
  pracownicy: PracownikItem[];
  punkty: PunktItem[];
  leasingodawcy: LeasingItem[];
  organy: OrganItem[];
  audyt: AudytItem[];
}) {
  const router = useRouter();
  const [zakladka, setZakladka] = useState<
    "REGULY" | "CENNIKI" | "PRACOWNICY" | "SLOWNIKI" | "AUDYT"
  >("REGULY");
  const [slownikTab, setSlownikTab] = useState<"PUNKTY" | "LEASING" | "ORGANY">("PUNKTY");

  // Stan lokalny synchronizowany z serwerem (natychmiastowe odświeżanie CRUD)
  const [konfig, setKonfig] = useState(konfiguracja);
  const [listaCennikow, setListaCennikow] = useState<CennikItem[]>(cenniki);
  const [listaPracownikow, setListaPracownikow] = useState<PracownikItem[]>(pracownicy);
  const [listaPunktow, setListaPunktow] = useState<PunktItem[]>(punkty);
  const [listaLeasingow, setListaLeasingow] = useState<LeasingItem[]>(leasingodawcy);
  const [listaOrganow, setListaOrganow] = useState<OrganItem[]>(organy);

  useEffect(() => setKonfig(konfiguracja), [konfiguracja]);
  useEffect(() => setListaCennikow(cenniki), [cenniki]);
  useEffect(() => setListaPracownikow(pracownicy), [pracownicy]);
  useEffect(() => setListaPunktow(punkty), [punkty]);
  useEffect(() => setListaLeasingow(leasingodawcy), [leasingodawcy]);
  useEffect(() => setListaOrganow(organy), [organy]);

  // Formularz dodawania / edycji cennika
  const [cennikForm, setCennikForm] = useState({
    od: "2027-01-01",
    do: "2027-12-31",
    stawka_doby: "199",
    kaucja_podstawowa: "1300",
    oplata_administracyjna: "160",
  });
  const [edycjaCennikaId, setEdycjaCennikaId] = useState<number | null>(null);
  const [editCennikForm, setEditCennikForm] = useState({
    od: "",
    do: "",
    stawka_doby: "",
    kaucja_podstawowa: "",
    oplata_administracyjna: "",
  });

  // Formularz dodawania / edycji pracownika
  const [pracForm, setPracForm] = useState({
    imie: "",
    nazwisko: "",
    login: "",
    rola: "PRACOWNIK_PUNKTU",
    haslo: "Haslo123!",
  });
  const [edytowanyPracownik, setEdytowanyPracownik] = useState<PracownikItem | null>(null);
  const [editPracForm, setEditPracForm] = useState({
    imie: "",
    nazwisko: "",
    login: "",
    rola: "PRACOWNIK_PUNKTU",
    nowe_haslo: "",
    resetuj_2fa: false,
  });

  // Słowniki — formularze dodawania i edycji
  const [punktForm, setPunktForm] = useState({ kod: "", nazwa: "", adres: "" });
  const [edycjaPunktuId, setEdycjaPunktuId] = useState<number | null>(null);
  const [editPunktForm, setEditPunktForm] = useState({ kod: "", nazwa: "", adres: "" });

  const [leasingForm, setLeasingForm] = useState({
    nazwa: "",
    nip: "",
    adres_korespondencyjny: "",
  });
  const [edycjaLeasingId, setEdycjaLeasingId] = useState<number | null>(null);
  const [editLeasingForm, setEditLeasingForm] = useState({
    nazwa: "",
    nip: "",
    adres_korespondencyjny: "",
  });

  const [organForm, setOrganForm] = useState({
    nazwa: "",
    typ: "STRAZ_MIEJSKA",
    adres_korespondencyjny: "",
    adres_e_doreczen: "",
  });
  const [edycjaOrganuId, setEdycjaOrganuId] = useState<number | null>(null);
  const [editOrganForm, setEditOrganForm] = useState({
    nazwa: "",
    typ: "STRAZ_MIEJSKA",
    adres_korespondencyjny: "",
    adres_e_doreczen: "",
  });

  const [zapisywanie, setZapisywanie] = useState(false);
  const [komunikat, setKomunikat] = useState<string | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const [modalBlad, setModalBlad] = useState<string | null>(null);

  useEffect(() => {
    if (!edytowanyPracownik) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setEdytowanyPracownik(null);
        setModalBlad(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [edytowanyPracownik]);

  function wyczyscKomunikaty() {
    setBlad(null);
    setKomunikat(null);
    setModalBlad(null);
  }

  // --- PROGI REGUŁ ---
  async function zapiszKonfig(e: React.FormEvent) {
    e.preventDefault();
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch("/api/settings/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(konfig),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd zapisu.");
        return;
      }
      setKonfig(d.konfiguracja);
      setKomunikat("Zapisano progi reguł biznesowych.");
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  // --- CENNIKI CRUD ---
  async function dodajCennik(e: React.FormEvent) {
    e.preventDefault();
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch("/api/settings/cennik", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cennikForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd dodawania cennika.");
        return;
      }
      const { od, doDaty } = parsujDateRangeClient(d.cennik.okres_obowiazywania);
      setListaCennikow((prev) => [
        {
          id_cennika: d.cennik.id_cennika,
          okres_obowiazywania: d.cennik.okres_obowiazywania,
          od: od || cennikForm.od,
          do: doDaty || cennikForm.do,
          stawka_doby: Number(d.cennik.stawka_doby),
          kaucja_podstawowa: Number(d.cennik.kaucja_podstawowa),
          oplata_administracyjna: Number(d.cennik.oplata_administracyjna),
          liczba_umow: 0,
        },
        ...prev,
      ]);
      setKomunikat("Dodano nowy cennik.");
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  function rozpocznijEdycjeCennika(c: CennikItem) {
    wyczyscKomunikaty();
    setEdycjaCennikaId(c.id_cennika);
    setEditCennikForm({
      od: c.od,
      do: c.do,
      stawka_doby: String(c.stawka_doby),
      kaucja_podstawowa: String(c.kaucja_podstawowa),
      oplata_administracyjna: String(c.oplata_administracyjna),
    });
  }

  async function zapiszEdycjeCennika(e: React.FormEvent, idCennika: number) {
    e.preventDefault();
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch(`/api/settings/cennik/${idCennika}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editCennikForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd aktualizacji cennika.");
        return;
      }
      const { od, doDaty } = parsujDateRangeClient(d.cennik.okres_obowiazywania);
      setListaCennikow((prev) =>
        prev.map((c) =>
          c.id_cennika === idCennika
            ? {
                ...c,
                okres_obowiazywania: d.cennik.okres_obowiazywania,
                od: od || editCennikForm.od,
                do: doDaty || editCennikForm.do,
                stawka_doby: Number(d.cennik.stawka_doby),
                kaucja_podstawowa: Number(d.cennik.kaucja_podstawowa),
                oplata_administracyjna: Number(d.cennik.oplata_administracyjna),
              }
            : c,
        ),
      );
      setEdycjaCennikaId(null);
      setKomunikat("Zaktualizowano cennik.");
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function usunCennik(c: CennikItem) {
    if (!window.confirm(`Usunąć cennik za okres ${c.od} — ${c.do}?`)) return;
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch(`/api/settings/cennik/${c.id_cennika}`, { method: "DELETE" });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Nie udało się usunąć cennika.");
        return;
      }
      setListaCennikow((prev) => prev.filter((item) => item.id_cennika !== c.id_cennika));
      setKomunikat("Usunięto cennik.");
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  // --- PRACOWNICY / KONTA 2FA CRUD ---
  async function dodajPracownika(e: React.FormEvent) {
    e.preventDefault();
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch("/api/settings/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pracForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd tworzenia konta.");
        return;
      }
      setListaPracownikow((prev) => [
        ...prev,
        {
          id_pracownika: d.pracownik.id_pracownika,
          imie: d.pracownik.imie,
          nazwisko: d.pracownik.nazwisko,
          rola: d.pracownik.rola,
          login: d.pracownik.login,
          aktywne: true,
        },
      ]);
      setKomunikat(`Utworzono konto „${d.pracownik.login}” (sekret 2FA: ${d.totp_sekret}).`);
      setPracForm({
        imie: "",
        nazwisko: "",
        login: "",
        rola: "PRACOWNIK_PUNKTU",
        haslo: "Haslo123!",
      });
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  function otworzEdycjePracownika(p: PracownikItem) {
    wyczyscKomunikaty();
    setEdytowanyPracownik(p);
    setEditPracForm({
      imie: p.imie,
      nazwisko: p.nazwisko,
      login: p.login,
      rola: p.rola,
      nowe_haslo: "",
      resetuj_2fa: false,
    });
  }

  async function zapiszEdycjePracownika(e: React.FormEvent) {
    e.preventDefault();
    if (!edytowanyPracownik) return;
    setModalBlad(null);
    setKomunikat(null);
    setZapisywanie(true);
    try {
      const res = await fetch(`/api/settings/employees/${edytowanyPracownik.id_pracownika}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imie: editPracForm.imie,
          nazwisko: editPracForm.nazwisko,
          login: editPracForm.login,
          rola: editPracForm.rola,
          ...(editPracForm.nowe_haslo ? { nowe_haslo: editPracForm.nowe_haslo } : {}),
          resetuj_2fa: editPracForm.resetuj_2fa,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setModalBlad(d.error || "Błąd aktualizacji konta.");
        return;
      }
      setListaPracownikow((prev) =>
        prev.map((item) =>
          item.id_pracownika === edytowanyPracownik.id_pracownika
            ? {
                ...item,
                imie: d.pracownik.imie,
                nazwisko: d.pracownik.nazwisko,
                login: d.pracownik.login,
                rola: d.pracownik.rola,
                aktywne: d.pracownik.aktywne,
              }
            : item,
        ),
      );
      setKomunikat(
        d.nowy_totp_sekret
          ? `Zaktualizowano konto „${d.pracownik.login}” (nowy sekret 2FA: ${d.nowy_totp_sekret}).`
          : `Zaktualizowano konto „${d.pracownik.login}”.`,
      );
      setEdytowanyPracownik(null);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function przelaczAktywnoscPracownika(p: PracownikItem) {
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const nowyStan = !p.aktywne;
      const res = await fetch(`/api/settings/employees/${p.id_pracownika}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aktywne: nowyStan }),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd zmiany statusu konta.");
        return;
      }
      setListaPracownikow((prev) =>
        prev.map((item) =>
          item.id_pracownika === p.id_pracownika ? { ...item, aktywne: nowyStan } : item,
        ),
      );
      setKomunikat(
        nowyStan
          ? `Aktywowano konto „${p.login}”.`
          : `Dezaktywowano konto „${p.login}” i wylogowano aktywne sesje.`,
      );
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function usunPracownika(p: PracownikItem) {
    if (!window.confirm(`Trwale usunąć konto pracownika ${p.imie} ${p.nazwisko} (${p.login})?`)) {
      return;
    }
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch(`/api/settings/employees/${p.id_pracownika}`, { method: "DELETE" });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Nie udało się usunąć konta.");
        return;
      }
      setListaPracownikow((prev) => prev.filter((item) => item.id_pracownika !== p.id_pracownika));
      setKomunikat(`Usunięto konto „${p.login}”.`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  // --- SŁOWNIKI: PUNKTY OBSŁUGI CRUD ---
  async function dodajPunkt(e: React.FormEvent) {
    e.preventDefault();
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch("/api/settings/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(punktForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd dodawania punktu.");
        return;
      }
      setListaPunktow((prev) => [...prev, d.punkt]);
      setPunktForm({ kod: "", nazwa: "", adres: "" });
      setKomunikat(`Dodano punkt obsługi „${d.punkt.nazwa}”.`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function zapiszEdycjePunktu(e: React.FormEvent, idPunktu: number) {
    e.preventDefault();
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch(`/api/settings/locations/${idPunktu}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editPunktForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd edycji punktu.");
        return;
      }
      setListaPunktow((prev) => prev.map((p) => (p.id_punktu === idPunktu ? d.punkt : p)));
      setEdycjaPunktuId(null);
      setKomunikat(`Zaktualizowano punkt „${d.punkt.nazwa}”.`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function usunPunkt(p: PunktItem) {
    if (!window.confirm(`Usunąć punkt obsługi „${p.nazwa}”?`)) return;
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch(`/api/settings/locations/${p.id_punktu}`, { method: "DELETE" });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Nie udało się usunąć punktu.");
        return;
      }
      setListaPunktow((prev) => prev.filter((item) => item.id_punktu !== p.id_punktu));
      setKomunikat(`Usunięto punkt „${p.nazwa}”.`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  // --- SŁOWNIKI: LEASINGODAWCY CRUD ---
  async function dodajLeasing(e: React.FormEvent) {
    e.preventDefault();
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch("/api/settings/lessors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(leasingForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd dodawania leasingodawcy.");
        return;
      }
      setListaLeasingow((prev) => [...prev, d.leasingodawca]);
      setLeasingForm({ nazwa: "", nip: "", adres_korespondencyjny: "" });
      setKomunikat(`Dodano leasingodawcę „${d.leasingodawca.nazwa}”.`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function zapiszEdycjeLeasingu(e: React.FormEvent, idLeas: number) {
    e.preventDefault();
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch(`/api/settings/lessors/${idLeas}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editLeasingForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd edycji leasingodawcy.");
        return;
      }
      setListaLeasingow((prev) =>
        prev.map((l) => (l.id_leasingodawcy === idLeas ? d.leasingodawca : l)),
      );
      setEdycjaLeasingId(null);
      setKomunikat(`Zaktualizowano „${d.leasingodawca.nazwa}”.`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function usunLeasing(l: LeasingItem) {
    if (!window.confirm(`Usunąć leasingodawcę „${l.nazwa}”?`)) return;
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch(`/api/settings/lessors/${l.id_leasingodawcy}`, { method: "DELETE" });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Nie udało się usunąć leasingodawcy.");
        return;
      }
      setListaLeasingow((prev) =>
        prev.filter((item) => item.id_leasingodawcy !== l.id_leasingodawcy),
      );
      setKomunikat(`Usunięto leasingodawcę „${l.nazwa}”.`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  // --- SŁOWNIKI: ORGANY CRUD ---
  async function dodajOrgan(e: React.FormEvent) {
    e.preventDefault();
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch("/api/settings/authorities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(organForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd dodawania organu.");
        return;
      }
      setListaOrganow((prev) => [...prev, d.organ]);
      setOrganForm({
        nazwa: "",
        typ: "STRAZ_MIEJSKA",
        adres_korespondencyjny: "",
        adres_e_doreczen: "",
      });
      setKomunikat(`Dodano organ „${d.organ.nazwa}”.`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function zapiszEdycjeOrganu(e: React.FormEvent, idOrganu: number) {
    e.preventDefault();
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch(`/api/settings/authorities/${idOrganu}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editOrganForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd edycji organu.");
        return;
      }
      setListaOrganow((prev) => prev.map((o) => (o.id_organu === idOrganu ? d.organ : o)));
      setEdycjaOrganuId(null);
      setKomunikat(`Zaktualizowano organ „${d.organ.nazwa}”.`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  async function usunOrgan(o: OrganItem) {
    if (!window.confirm(`Usunąć organ „${o.nazwa}”?`)) return;
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch(`/api/settings/authorities/${o.id_organu}`, { method: "DELETE" });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Nie udało się usunąć organu.");
        return;
      }
      setListaOrganow((prev) => prev.filter((item) => item.id_organu !== o.id_organu));
      setKomunikat(`Usunięto organ „${o.nazwa}”.`);
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  // --- RODO ---
  async function uruchomRODO() {
    wyczyscKomunikaty();
    setZapisywanie(true);
    try {
      const res = await fetch("/api/settings/rodo-anonymize", { method: "POST" });
      const d = await res.json();
      if (!res.ok) {
        setBlad(d.error || "Błąd anonimizacji.");
        return;
      }
      setKomunikat(
        `Anonimizacja RODO zakończona (retencja ${d.okres_retencji_lat} lat, zanonimizowano: ${d.liczba_zanonimizowanych}).`,
      );
      router.refresh();
    } finally {
      setZapisywanie(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">Ustawienia</h1>
        <p className="mt-0.5 text-sm text-neutral-500">
          Konfiguracja progów reguł, cenników, kont pracowników, słowników oraz RODO i audytu.
        </p>
      </div>

      {/* Zakładki ustawień */}
      <div className="inline-flex flex-wrap rounded-xl bg-neutral-100 p-1 text-xs font-medium">
        {[
          { id: "REGULY" as const, label: "Progi reguł" },
          { id: "CENNIKI" as const, label: `Cenniki (${listaCennikow.length})` },
          { id: "PRACOWNICY" as const, label: `Konta 2FA (${listaPracownikow.length})` },
          { id: "SLOWNIKI" as const, label: "Słowniki" },
          { id: "AUDYT" as const, label: "RODO i Audyt" },
        ].map((z) => (
          <button
            key={z.id}
            type="button"
            onClick={() => {
              wyczyscKomunikaty();
              setZakladka(z.id);
            }}
            className={`rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
              zakladka === z.id
                ? "bg-white text-neutral-900 shadow-xs"
                : "text-neutral-500 hover:text-neutral-900"
            }`}
          >
            {z.label}
          </button>
        ))}
      </div>

      {blad && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{blad}</div>}
      {komunikat && (
        <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {komunikat}
        </div>
      )}

      {/* 1. PROGI REGUŁ */}
      {zakladka === "REGULY" && (
        <form
          onSubmit={zapiszKonfig}
          className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-5"
        >
          <div className="grid gap-4 sm:grid-cols-3 text-xs">
            {[
              { key: "domyslne_dni_odpowiedzi", label: "Domyślny termin odpowiedzi (dni)" },
              { key: "bufor_dopasowania_minuty", label: "Bufor dopasowania (minuty)" },
              { key: "okno_ryzyka_miesiace", label: "Okno historii ryzyka (mies.)" },
              { key: "prog_kategorii_b", label: "Próg spraw dla kat. B" },
              { key: "prog_kategorii_c", label: "Próg spraw dla kat. C" },
              { key: "mnoznik_kaucji_b", label: "Mnożnik kaucji kat. B", step: "0.05" },
              { key: "prog_powaznego_przekroczenia_kmh", label: "Poważne przekroczenie (km/h)" },
              { key: "alert_terminu_dni_robocze", label: "Alert terminu (dni rob.)" },
              { key: "okres_retencji_lat", label: "Retencja RODO (lata)" },
            ].map((f) => (
              <div key={f.key}>
                <label className="block font-medium text-neutral-700 mb-1.5">{f.label}</label>
                <input
                  type="number"
                  step={f.step || "1"}
                  value={(konfig as unknown as Record<string, number>)[f.key]}
                  onChange={(e) => setKonfig({ ...konfig, [f.key]: Number(e.target.value) })}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={zapisywanie}
              className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" /> Zapisz ustawienia
            </button>
            <button
              type="button"
              onClick={() => setKonfig(DOMYSLNA_KONFIGURACJA_REGUL)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-xs font-medium text-neutral-600 hover:bg-neutral-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Przywróć domyślne
            </button>
          </div>
        </form>
      )}

      {/* 2. CENNIKI (PEŁNY CRUD) */}
      {zakladka === "CENNIKI" && (
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-5">
          <div className="space-y-2.5 text-xs">
            {listaCennikow.map((c) =>
              edycjaCennikaId === c.id_cennika ? (
                <form
                  key={c.id_cennika}
                  onSubmit={(e) => void zapiszEdycjeCennika(e, c.id_cennika)}
                  className="grid sm:grid-cols-6 gap-2 rounded-xl border border-neutral-300 bg-neutral-50 p-3"
                >
                  <input
                    type="date"
                    required
                    value={editCennikForm.od}
                    onChange={(e) => setEditCennikForm({ ...editCennikForm, od: e.target.value })}
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="date"
                    required
                    value={editCennikForm.do}
                    onChange={(e) => setEditCennikForm({ ...editCennikForm, do: e.target.value })}
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="Doba (zł)"
                    value={editCennikForm.stawka_doby}
                    onChange={(e) =>
                      setEditCennikForm({ ...editCennikForm, stawka_doby: e.target.value })
                    }
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="Kaucja (zł)"
                    value={editCennikForm.kaucja_podstawowa}
                    onChange={(e) =>
                      setEditCennikForm({ ...editCennikForm, kaucja_podstawowa: e.target.value })
                    }
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="Opł. adm. (zł)"
                    value={editCennikForm.oplata_administracyjna}
                    onChange={(e) =>
                      setEditCennikForm({
                        ...editCennikForm,
                        oplata_administracyjna: e.target.value,
                      })
                    }
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="submit"
                      disabled={zapisywanie}
                      className="flex-1 rounded-lg bg-neutral-900 px-2.5 py-1.5 font-medium text-white hover:bg-neutral-800 cursor-pointer"
                    >
                      Zapisz
                    </button>
                    <button
                      type="button"
                      onClick={() => setEdycjaCennikaId(null)}
                      className="rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-500 hover:text-neutral-900 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </form>
              ) : (
                <div
                  key={c.id_cennika}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-neutral-50 px-4 py-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-medium text-neutral-900">
                        {c.od && c.do ? `${c.od} — ${c.do}` : c.okres_obowiazywania}
                      </span>
                      {c.liczba_umow > 0 && (
                        <span className="rounded-full bg-neutral-200/70 px-2 py-0.5 text-[10px] font-medium text-neutral-600">
                          {c.liczba_umow} umów
                        </span>
                      )}
                    </div>
                    <div className="text-neutral-600 tabular-nums">
                      Doba: <strong className="text-neutral-900">{c.stawka_doby} zł</strong> ·
                      Kaucja: {c.kaucja_podstawowa} zł · Opłata adm.:{" "}
                      <strong className="text-neutral-900">{c.oplata_administracyjna} zł</strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => rozpocznijEdycjeCennika(c)}
                      title="Edytuj cennik"
                      className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" /> Edytuj
                    </button>
                    <button
                      type="button"
                      disabled={zapisywanie || c.liczba_umow > 0}
                      onClick={() => void usunCennik(c)}
                      title={
                        c.liczba_umow > 0
                          ? "Cennik używany przez istniejące umowy"
                          : "Usuń cennik"
                      }
                      className="inline-flex items-center justify-center rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ),
            )}
          </div>

          <form
            onSubmit={dodajCennik}
            className="space-y-2.5 pt-4 border-t border-neutral-100 text-xs"
          >
            <div className="font-medium text-neutral-700">Dodaj nowy okres cennika</div>
            <div className="grid sm:grid-cols-6 gap-2.5">
              <input
                type="date"
                required
                value={cennikForm.od}
                onChange={(e) => setCennikForm({ ...cennikForm, od: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2"
              />
              <input
                type="date"
                required
                value={cennikForm.do}
                onChange={(e) => setCennikForm({ ...cennikForm, do: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2"
              />
              <input
                type="number"
                step="0.01"
                required
                placeholder="Doba (zł)"
                value={cennikForm.stawka_doby}
                onChange={(e) => setCennikForm({ ...cennikForm, stawka_doby: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2"
              />
              <input
                type="number"
                step="0.01"
                required
                placeholder="Kaucja (zł)"
                value={cennikForm.kaucja_podstawowa}
                onChange={(e) =>
                  setCennikForm({ ...cennikForm, kaucja_podstawowa: e.target.value })
                }
                className="rounded-xl border border-neutral-200 px-3 py-2"
              />
              <input
                type="number"
                step="0.01"
                required
                placeholder="Opł. adm."
                value={cennikForm.oplata_administracyjna}
                onChange={(e) =>
                  setCennikForm({ ...cennikForm, oplata_administracyjna: e.target.value })
                }
                className="rounded-xl border border-neutral-200 px-3 py-2"
              />
              <button
                type="submit"
                disabled={zapisywanie}
                className="rounded-xl bg-neutral-900 px-3 py-2 font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                Dodaj
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. KONTA 2FA PRACOWNIKÓW (PEŁNY CRUD) */}
      {zakladka === "PRACOWNICY" && (
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-5">
          <div className="divide-y divide-neutral-100 text-xs">
            {listaPracownikow.map((p) => {
              const toJa = p.id_pracownika === aktualnyPracownikId;
              return (
                <div
                  key={p.id_pracownika}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-medium ${
                          p.aktywne ? "text-neutral-900" : "text-neutral-400 line-through"
                        }`}
                      >
                        {p.imie} {p.nazwisko}
                      </span>
                      <span className="font-mono text-neutral-400">({p.login})</span>
                      {!p.aktywne && (
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-500">
                          Nieaktywne
                        </span>
                      )}
                      {toJa && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                          Twoje konto
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      {ETYKIETY_ROL[p.rola as RolaUzytkownika] || p.rola}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => otworzEdycjePracownika(p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" /> Edytuj
                    </button>
                    {!toJa && (
                      <>
                        <button
                          type="button"
                          disabled={zapisywanie}
                          onClick={() => void przelaczAktywnoscPracownika(p)}
                          title={p.aktywne ? "Dezaktywuj konto" : "Aktywuj konto"}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                        >
                          <Power className="h-3 w-3" />
                          {p.aktywne ? "Dezaktywuj" : "Aktywuj"}
                        </button>
                        <button
                          type="button"
                          disabled={zapisywanie}
                          onClick={() => void usunPracownika(p)}
                          title="Usuń konto pracownika"
                          className="inline-flex items-center justify-center rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={dodajPracownika}
            className="space-y-2.5 pt-4 border-t border-neutral-100 text-xs"
          >
            <div className="font-medium text-neutral-700">Dodaj konto pracownika (z 2FA TOTP)</div>
            <div className="grid sm:grid-cols-6 gap-2.5">
              <input
                required
                placeholder="Imię"
                value={pracForm.imie}
                onChange={(e) => setPracForm({ ...pracForm, imie: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2"
              />
              <input
                required
                placeholder="Nazwisko"
                value={pracForm.nazwisko}
                onChange={(e) => setPracForm({ ...pracForm, nazwisko: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2"
              />
              <input
                required
                placeholder="Login"
                value={pracForm.login}
                onChange={(e) => setPracForm({ ...pracForm, login: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2 font-mono"
              />
              <select
                value={pracForm.rola}
                onChange={(e) => setPracForm({ ...pracForm, rola: e.target.value })}
                className="rounded-xl border border-neutral-200 bg-white px-3 py-2"
              >
                <option value="PRACOWNIK_PUNKTU">Pracownik punktu</option>
                <option value="SPECJALISTA_ROZLICZEN">Specjalista</option>
                <option value="KIEROWNIK">Kierownik</option>
              </select>
              <input
                required
                minLength={8}
                placeholder="Hasło startowe"
                value={pracForm.haslo}
                onChange={(e) => setPracForm({ ...pracForm, haslo: e.target.value })}
                className="rounded-xl border border-neutral-200 px-3 py-2 font-mono"
              />
              <button
                type="submit"
                disabled={zapisywanie}
                className="rounded-xl bg-neutral-900 px-3 py-2 font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                Dodaj konto
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 4. SŁOWNIKI SYSTEMOWE (PUNKTY / LEASINGODAWCY / ORGANY — PEŁNY CRUD) */}
      {zakladka === "SLOWNIKI" && (
        <div className="space-y-4">
          <div className="inline-flex rounded-xl bg-neutral-100 p-1 text-xs font-medium">
            {[
              { id: "PUNKTY" as const, label: `Punkty obsługi (${listaPunktow.length})` },
              { id: "LEASING" as const, label: `Leasingodawcy (${listaLeasingow.length})` },
              { id: "ORGANY" as const, label: `Organy (${listaOrganow.length})` },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  wyczyscKomunikaty();
                  setSlownikTab(s.id);
                }}
                className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                  slownikTab === s.id
                    ? "bg-white text-neutral-900 shadow-xs"
                    : "text-neutral-500 hover:text-neutral-900"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* 4a. Punkty obsługi */}
          {slownikTab === "PUNKTY" && (
            <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-5 text-xs">
              <div className="space-y-2">
                {listaPunktow.map((p) =>
                  edycjaPunktuId === p.id_punktu ? (
                    <form
                      key={p.id_punktu}
                      onSubmit={(e) => void zapiszEdycjePunktu(e, p.id_punktu)}
                      className="grid sm:grid-cols-4 gap-2 rounded-xl border border-neutral-300 bg-neutral-50 p-3"
                    >
                      <input
                        required
                        placeholder="Kod (np. RZ_DWORZEC)"
                        value={editPunktForm.kod}
                        onChange={(e) => setEditPunktForm({ ...editPunktForm, kod: e.target.value })}
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 font-mono uppercase"
                      />
                      <input
                        required
                        placeholder="Nazwa punktu"
                        value={editPunktForm.nazwa}
                        onChange={(e) =>
                          setEditPunktForm({ ...editPunktForm, nazwa: e.target.value })
                        }
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                      />
                      <input
                        required
                        placeholder="Adres"
                        value={editPunktForm.adres}
                        onChange={(e) =>
                          setEditPunktForm({ ...editPunktForm, adres: e.target.value })
                        }
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          disabled={zapisywanie}
                          className="flex-1 rounded-lg bg-neutral-900 px-2.5 py-1.5 font-medium text-white hover:bg-neutral-800 cursor-pointer"
                        >
                          Zapisz
                        </button>
                        <button
                          type="button"
                          onClick={() => setEdycjaPunktuId(null)}
                          className="rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-500 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div
                      key={p.id_punktu}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-neutral-50 px-4 py-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-neutral-900">{p.nazwa}</span>
                          <span className="font-mono text-[11px] text-neutral-400">{p.kod}</span>
                        </div>
                        <div className="text-neutral-500 mt-0.5">{p.adres}</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            wyczyscKomunikaty();
                            setEdycjaPunktuId(p.id_punktu);
                            setEditPunktForm({ kod: p.kod, nazwa: p.nazwa, adres: p.adres });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" /> Edytuj
                        </button>
                        <button
                          type="button"
                          disabled={zapisywanie}
                          onClick={() => void usunPunkt(p)}
                          title="Usuń punkt"
                          className="inline-flex items-center justify-center rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ),
                )}
              </div>

              <form
                onSubmit={dodajPunkt}
                className="grid sm:grid-cols-4 gap-2.5 pt-4 border-t border-neutral-100"
              >
                <input
                  required
                  placeholder="Kod (np. RZ_DWORZEC)"
                  value={punktForm.kod}
                  onChange={(e) => setPunktForm({ ...punktForm, kod: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2 font-mono uppercase"
                />
                <input
                  required
                  placeholder="Nazwa punktu"
                  value={punktForm.nazwa}
                  onChange={(e) => setPunktForm({ ...punktForm, nazwa: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2"
                />
                <input
                  required
                  placeholder="Adres"
                  value={punktForm.adres}
                  onChange={(e) => setPunktForm({ ...punktForm, adres: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2"
                />
                <button
                  type="submit"
                  disabled={zapisywanie}
                  className="rounded-xl bg-neutral-900 px-3 py-2 font-medium text-white hover:bg-neutral-800 cursor-pointer"
                >
                  Dodaj punkt
                </button>
              </form>
            </div>
          )}

          {/* 4b. Leasingodawcy */}
          {slownikTab === "LEASING" && (
            <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-5 text-xs">
              <div className="space-y-2">
                {listaLeasingow.map((l) =>
                  edycjaLeasingId === l.id_leasingodawcy ? (
                    <form
                      key={l.id_leasingodawcy}
                      onSubmit={(e) => void zapiszEdycjeLeasingu(e, l.id_leasingodawcy)}
                      className="grid sm:grid-cols-4 gap-2 rounded-xl border border-neutral-300 bg-neutral-50 p-3"
                    >
                      <input
                        required
                        placeholder="Nazwa"
                        value={editLeasingForm.nazwa}
                        onChange={(e) =>
                          setEditLeasingForm({ ...editLeasingForm, nazwa: e.target.value })
                        }
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                      />
                      <input
                        required
                        placeholder="NIP"
                        value={editLeasingForm.nip}
                        onChange={(e) =>
                          setEditLeasingForm({ ...editLeasingForm, nip: e.target.value })
                        }
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 font-mono"
                      />
                      <input
                        required
                        placeholder="Adres korespondencyjny"
                        value={editLeasingForm.adres_korespondencyjny}
                        onChange={(e) =>
                          setEditLeasingForm({
                            ...editLeasingForm,
                            adres_korespondencyjny: e.target.value,
                          })
                        }
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          disabled={zapisywanie}
                          className="flex-1 rounded-lg bg-neutral-900 px-2.5 py-1.5 font-medium text-white hover:bg-neutral-800 cursor-pointer"
                        >
                          Zapisz
                        </button>
                        <button
                          type="button"
                          onClick={() => setEdycjaLeasingId(null)}
                          className="rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-500 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div
                      key={l.id_leasingodawcy}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-neutral-50 px-4 py-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-neutral-900">{l.nazwa}</span>
                          <span className="font-mono text-[11px] text-neutral-400">
                            NIP {l.nip}
                          </span>
                        </div>
                        <div className="text-neutral-500 mt-0.5">{l.adres_korespondencyjny}</div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            wyczyscKomunikaty();
                            setEdycjaLeasingId(l.id_leasingodawcy);
                            setEditLeasingForm({
                              nazwa: l.nazwa,
                              nip: l.nip,
                              adres_korespondencyjny: l.adres_korespondencyjny,
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" /> Edytuj
                        </button>
                        <button
                          type="button"
                          disabled={zapisywanie}
                          onClick={() => void usunLeasing(l)}
                          title="Usuń leasingodawcę"
                          className="inline-flex items-center justify-center rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ),
                )}
              </div>

              <form
                onSubmit={dodajLeasing}
                className="grid sm:grid-cols-4 gap-2.5 pt-4 border-t border-neutral-100"
              >
                <input
                  required
                  placeholder="Nazwa firmy leasingowej"
                  value={leasingForm.nazwa}
                  onChange={(e) => setLeasingForm({ ...leasingForm, nazwa: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2"
                />
                <input
                  required
                  placeholder="NIP"
                  value={leasingForm.nip}
                  onChange={(e) => setLeasingForm({ ...leasingForm, nip: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2 font-mono"
                />
                <input
                  required
                  placeholder="Adres korespondencyjny"
                  value={leasingForm.adres_korespondencyjny}
                  onChange={(e) =>
                    setLeasingForm({ ...leasingForm, adres_korespondencyjny: e.target.value })
                  }
                  className="rounded-xl border border-neutral-200 px-3 py-2"
                />
                <button
                  type="submit"
                  disabled={zapisywanie}
                  className="rounded-xl bg-neutral-900 px-3 py-2 font-medium text-white hover:bg-neutral-800 cursor-pointer"
                >
                  Dodaj leasingodawcę
                </button>
              </form>
            </div>
          )}

          {/* 4c. Organy */}
          {slownikTab === "ORGANY" && (
            <div className="rounded-2xl border border-neutral-200/80 bg-white p-6 space-y-5 text-xs">
              <div className="space-y-2">
                {listaOrganow.map((o) =>
                  edycjaOrganuId === o.id_organu ? (
                    <form
                      key={o.id_organu}
                      onSubmit={(e) => void zapiszEdycjeOrganu(e, o.id_organu)}
                      className="grid sm:grid-cols-5 gap-2 rounded-xl border border-neutral-300 bg-neutral-50 p-3"
                    >
                      <input
                        required
                        placeholder="Nazwa organu"
                        value={editOrganForm.nazwa}
                        onChange={(e) =>
                          setEditOrganForm({ ...editOrganForm, nazwa: e.target.value })
                        }
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                      />
                      <select
                        value={editOrganForm.typ}
                        onChange={(e) =>
                          setEditOrganForm({ ...editOrganForm, typ: e.target.value })
                        }
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                      >
                        {TYPY_ORGANOW.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        placeholder="Adres korespondencyjny"
                        value={editOrganForm.adres_korespondencyjny}
                        onChange={(e) =>
                          setEditOrganForm({
                            ...editOrganForm,
                            adres_korespondencyjny: e.target.value,
                          })
                        }
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5"
                      />
                      <input
                        placeholder="Adres e-Doręczeń (opcj.)"
                        value={editOrganForm.adres_e_doreczen}
                        onChange={(e) =>
                          setEditOrganForm({
                            ...editOrganForm,
                            adres_e_doreczen: e.target.value,
                          })
                        }
                        className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 font-mono"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          disabled={zapisywanie}
                          className="flex-1 rounded-lg bg-neutral-900 px-2.5 py-1.5 font-medium text-white hover:bg-neutral-800 cursor-pointer"
                        >
                          Zapisz
                        </button>
                        <button
                          type="button"
                          onClick={() => setEdycjaOrganuId(null)}
                          className="rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-500 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div
                      key={o.id_organu}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-neutral-50 px-4 py-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-neutral-900">{o.nazwa}</span>
                          <span className="rounded-full bg-neutral-200/70 px-2 py-0.5 text-[10px] font-medium text-neutral-600">
                            {TYPY_ORGANOW.find((t) => t.value === o.typ)?.label || o.typ}
                          </span>
                        </div>
                        <div className="text-neutral-500 mt-0.5">
                          {o.adres_korespondencyjny}
                          {o.adres_e_doreczen ? ` · e-Doręczenia: ${o.adres_e_doreczen}` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            wyczyscKomunikaty();
                            setEdycjaOrganuId(o.id_organu);
                            setEditOrganForm({
                              nazwa: o.nazwa,
                              typ: o.typ,
                              adres_korespondencyjny: o.adres_korespondencyjny,
                              adres_e_doreczen: o.adres_e_doreczen ?? "",
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" /> Edytuj
                        </button>
                        <button
                          type="button"
                          disabled={zapisywanie}
                          onClick={() => void usunOrgan(o)}
                          title="Usuń organ"
                          className="inline-flex items-center justify-center rounded-lg border border-neutral-200 bg-white p-1.5 text-neutral-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ),
                )}
              </div>

              <form
                onSubmit={dodajOrgan}
                className="grid sm:grid-cols-5 gap-2.5 pt-4 border-t border-neutral-100"
              >
                <input
                  required
                  placeholder="Nazwa organu"
                  value={organForm.nazwa}
                  onChange={(e) => setOrganForm({ ...organForm, nazwa: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2"
                />
                <select
                  value={organForm.typ}
                  onChange={(e) => setOrganForm({ ...organForm, typ: e.target.value })}
                  className="rounded-xl border border-neutral-200 bg-white px-3 py-2"
                >
                  {TYPY_ORGANOW.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Adres korespondencyjny"
                  value={organForm.adres_korespondencyjny}
                  onChange={(e) =>
                    setOrganForm({ ...organForm, adres_korespondencyjny: e.target.value })
                  }
                  className="rounded-xl border border-neutral-200 px-3 py-2"
                />
                <input
                  placeholder="e-Doręczenia (opcj.)"
                  value={organForm.adres_e_doreczen}
                  onChange={(e) => setOrganForm({ ...organForm, adres_e_doreczen: e.target.value })}
                  className="rounded-xl border border-neutral-200 px-3 py-2 font-mono"
                />
                <button
                  type="submit"
                  disabled={zapisywanie}
                  className="rounded-xl bg-neutral-900 px-3 py-2 font-medium text-white hover:bg-neutral-800 cursor-pointer"
                >
                  Dodaj organ
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* 5. RODO I AUDYT (TYLKO ODCZYT — NIEZMIENNY DZIENNIK WN-04) */}
      {zakladka === "AUDYT" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Anonimizacja RODO
              </div>
              <p className="text-xs text-neutral-500">
                Usuwa dane identyfikacyjne osób bez aktywności w ostatnich {konfig.okres_retencji_lat} latach.
              </p>
              <button
                type="button"
                disabled={zapisywanie}
                onClick={uruchomRODO}
                className="rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50 cursor-pointer"
              >
                Uruchom anonimizację
              </button>
            </div>
            <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
                <Database className="h-4 w-4 text-neutral-500" />
                Kopia zapasowa PostgreSQL
              </div>
              <p className="text-xs text-neutral-500">
                Skrypt <code className="font-mono text-neutral-700">docker/scripts/backup.sh</code>{" "}
                wykonuje codzienny zrzut z 14-dniową retencją.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200/80 bg-white overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-100 text-neutral-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Czas</th>
                  <th className="px-5 py-3 font-medium">Użytkownik</th>
                  <th className="px-5 py-3 font-medium">Zdarzenie</th>
                  <th className="px-5 py-3 font-medium">Obiekt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {audyt.map((a) => (
                  <tr key={a.id_zdarzenia}>
                    <td className="px-5 py-2.5 tabular-nums text-neutral-400">{a.czas}</td>
                    <td className="px-5 py-2.5 text-neutral-700">{a.aktor}</td>
                    <td className="px-5 py-2.5 font-mono text-[11px] font-medium text-neutral-900">
                      {a.akcja}
                    </td>
                    <td className="px-5 py-2.5 font-mono text-[11px] text-neutral-400">
                      {a.tabela}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Edycja konta pracownika */}
      {edytowanyPracownik && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={zapiszEdycjePracownika}
            className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-neutral-900">Edycja konta pracownika</h2>
                <p className="text-xs text-neutral-500 mt-0.5 font-mono">
                  {edytowanyPracownik.login}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEdytowanyPracownik(null);
                  setModalBlad(null);
                }}
                className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-neutral-500 mb-1">Imię</label>
                <input
                  required
                  value={editPracForm.imie}
                  onChange={(e) => setEditPracForm({ ...editPracForm, imie: e.target.value })}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                  Nazwisko
                </label>
                <input
                  required
                  value={editPracForm.nazwisko}
                  onChange={(e) => setEditPracForm({ ...editPracForm, nazwisko: e.target.value })}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-neutral-500 mb-1">Login</label>
                <input
                  required
                  value={editPracForm.login}
                  onChange={(e) => setEditPracForm({ ...editPracForm, login: e.target.value })}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-neutral-500 mb-1">Rola</label>
                <select
                  disabled={edytowanyPracownik.id_pracownika === aktualnyPracownikId}
                  value={editPracForm.rola}
                  onChange={(e) => setEditPracForm({ ...editPracForm, rola: e.target.value })}
                  className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 disabled:opacity-60"
                >
                  <option value="PRACOWNIK_PUNKTU">Pracownik punktu</option>
                  <option value="SPECJALISTA_ROZLICZEN">Specjalista ds. rozliczeń</option>
                  <option value="KIEROWNIK">Kierownik</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                  Nowe hasło <span className="text-neutral-400">(zostaw puste bez zmian)</span>
                </label>
                <input
                  type="password"
                  minLength={8}
                  placeholder="Min. 8 znaków"
                  value={editPracForm.nowe_haslo}
                  onChange={(e) => setEditPracForm({ ...editPracForm, nowe_haslo: e.target.value })}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2"
                />
              </div>
              <label className="sm:col-span-2 flex items-center gap-2 rounded-xl bg-neutral-50 px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editPracForm.resetuj_2fa}
                  onChange={(e) =>
                    setEditPracForm({ ...editPracForm, resetuj_2fa: e.target.checked })
                  }
                />
                <KeyRound className="h-3.5 w-3.5 text-neutral-500" />
                <span className="text-neutral-700">Wygeneruj nowy sekret 2FA TOTP</span>
              </label>
            </div>

            {modalBlad && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
                {modalBlad}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => {
                  setEdytowanyPracownik(null);
                  setModalBlad(null);
                }}
                className="rounded-xl px-3.5 py-2 text-xs text-neutral-500 hover:text-neutral-900 cursor-pointer"
              >
                Anuluj
              </button>
              <button
                type="submit"
                disabled={zapisywanie}
                className="rounded-xl bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                {zapisywanie ? "Zapisywanie..." : "Zapisz zmiany"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
