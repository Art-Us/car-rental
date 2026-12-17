import { NextResponse } from "next/server";
import { odczytajZdjeciePojazdu } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> },
) {
  const { file } = await context.params;
  try {
    const { bufor, contentType, nazwaPliku } = odczytajZdjeciePojazdu(file);
    return new NextResponse(new Uint8Array(bufor), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${nazwaPliku}"`,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Nie znaleziono zdjęcia pojazdu.";
    return NextResponse.json({ error: msg }, { status: 404 });
  }
}
