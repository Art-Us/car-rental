import { redirect } from "next/navigation";
import { db } from "@/db";
import { organ, leasingodawca, rodzaj_naruszenia } from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { pobierzKonfiguracjeRegul } from "@/db/repo/konfiguracja.repo";
import { mozePrzegladacZawiadomienia } from "@/domain/wspolne/rbac";
import { ZawiadomienieSplitScreen } from "@/components/zawiadomienie-split-screen";

export const dynamic = "force-dynamic";

export default async function NoweZawiadomieniePage() {
  const sesja = (await pobierzSesje())!;
  if (!mozePrzegladacZawiadomienia(sesja.rola)) {
    redirect("/panel/dashboard");
  }

  const [organy, leasingi, naruszenia, konfig] = await Promise.all([
    db.select().from(organ).orderBy(organ.id_organu),
    db.select().from(leasingodawca).orderBy(leasingodawca.id_leasingodawcy),
    db.select().from(rodzaj_naruszenia),
    pobierzKonfiguracjeRegul(),
  ]);

  return (
    <ZawiadomienieSplitScreen
      organy={organy}
      leasingodawcy={leasingi}
      naruszenia={naruszenia}
      domyslneDniOdpowiedzi={konfig.domyslne_dni_odpowiedzi}
      buforMinuty={konfig.bufor_dopasowania_minuty}
    />
  );
}
