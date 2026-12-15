import { redirect } from "next/navigation";
import { db } from "@/db";
import { organ, leasingodawca, rodzaj_naruszenia } from "@/db/schema";
import { pobierzSesje } from "@/lib/auth/session";
import { mozePrzegladacZawiadomienia } from "@/domain/wspolne/rbac";
import { ZawiadomienieSplitScreen } from "@/components/zawiadomienie-split-screen";

export const dynamic = "force-dynamic";

export default async function NoweZawiadomieniePage() {
  const sesja = (await pobierzSesje())!;
  if (!mozePrzegladacZawiadomienia(sesja.rola)) {
    redirect("/panel/dashboard");
  }

  const [organy, leasingi, naruszenia] = await Promise.all([
    db.select().from(organ).orderBy(organ.id_organu),
    db.select().from(leasingodawca).orderBy(leasingodawca.id_leasingodawcy),
    db.select().from(rodzaj_naruszenia),
  ]);

  return (
    <ZawiadomienieSplitScreen
      organy={organy}
      leasingodawcy={leasingi}
      naruszenia={naruszenia}
    />
  );
}
