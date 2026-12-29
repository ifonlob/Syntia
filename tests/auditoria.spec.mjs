import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

const desplazamiento = (dias) => {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return fecha.toLocaleDateString("sv-SE");
};

test("Auditoría: paginar con teclado no deja el foco en el documento", async ({
  page,
}) => {
  const db = await preparar(page);
  for (let i = 0; i < 11; i++) {
    db.entradasDiarias.push({
      id: `entrada-paginacion-${i}`,
      usuarioId: "auditoria",
      fecha: desplazamiento(i + 2),
      horasSueno: 8,
      nivelEnergia: 7,
      nivelEstres: 3,
    });
  }
  await page.goto("/#/historial");
  const siguiente = page.getByRole("button", { name: "Siguiente" });
  await expect(siguiente).toBeEnabled();
  await siguiente.focus();
  await siguiente.press("Enter");
  await expect(
    page.locator('[aria-live="polite"]').filter({ hasText: "Página 2 de 2" })
  ).toBeVisible();
  await expect(page.locator("#indicador-pagina-historial")).toBeFocused();
});

test("Auditoría: reintentar la búsqueda de entrada conserva una posición de foco", async ({
  page,
}) => {
  let fallos = 1;
  await preparar(page, {
    falla: (url, peticion) => {
      if (
        peticion.method() === "GET" &&
        url.pathname === "/entradasDiarias" &&
        fallos > 0
      ) {
        fallos--;
        return true;
      }
      return false;
    },
  });
  await page.goto("/#/nuevo-registro");
  const reintentar = page.getByRole("button", { name: "Reintentar búsqueda" });
  await expect(reintentar).toBeVisible();
  await reintentar.focus();
  await reintentar.press("Enter");
  await expect(page.getByLabel("Horas de sueño")).toBeEnabled();
  await expect(
    page.getByRole("heading", { name: "Entrada existente" })
  ).toBeFocused();
});

test("Auditoría: no muestra datos de otra cuenta y un cambio de sesión descarta el borrador", async ({
  page,
}) => {
  const db = await preparar(page);
  db.usuarios.push({
    id: "otra",
    nombreUsuario: "otra",
    email: "otra@example.test",
    fechaNacimiento: "1990-01-01",
  });
  db.entradasDiarias.push({
    id: "entrada-ajena",
    usuarioId: "otra",
    fecha: desplazamiento(0),
    horasSueno: 1,
    nivelEnergia: 1,
    nivelEstres: 10,
    notas: "Nota ajena",
  });
  db.mensajes.push({
    id: "msg-ajeno",
    usuarioId: "otra",
    nombre: "Otra",
    email: "otra@example.test",
    motivo: "otro",
    mensaje: "Mensaje ajeno que no debe aparecer.",
    creadoEn: new Date().toISOString(),
  });

  await page.goto("/#/historial");
  const historial = page.locator("#resultados-historial");
  await expect(
    historial.locator('[data-entrada-id="entrada-0"]')
  ).toBeVisible();
  await expect(
    historial.locator('[data-entrada-id="entrada-ajena"]')
  ).toHaveCount(0);
  await page.goto("/#/mensajes");
  await expect(
    page.getByText("Mensaje ajeno que no debe aparecer.")
  ).toHaveCount(0);
  await expect(
    page.getByText("Mensaje ficticio de la prueba de accesibilidad.")
  ).toBeVisible();

  await page.goto("/#/nuevo-registro");
  await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
  await page.getByLabel("Energía (1–10)").fill("9");
  await page.evaluate(() => {
    sessionStorage.setItem(
      "usuarioActivo",
      JSON.stringify({ id: "otra", nombreUsuario: "otra" })
    );
    document.dispatchEvent(new Event("cambio-sesion"));
  });
  await expect(page.getByLabel("Energía (1–10)")).toHaveValue("");
  expect(
    db.entradasDiarias.find((entrada) => entrada.id === "entrada-0")
      .nivelEnergia
  ).toBe(7);
});

test("Auditoría: durante el borrado de cuenta el foco está en el estado, no en el documento", async ({
  page,
}) => {
  await preparar(page);
  await page.route("http://localhost:3000/**", async (route) => {
    if (route.request().method() === "DELETE") {
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
    await route.fallback();
  });
  page.on("dialog", async (dialogo) => dialogo.accept());
  await page.goto("/#/perfil");
  const eliminar = page.getByRole("button", { name: "Eliminar cuenta" });
  await eliminar.focus();
  await eliminar.press("Enter");
  await expect(
    page
      .locator(".tarjeta-perfil__estado")
      .filter({ hasText: "Eliminando la cuenta…" })
  ).toBeFocused();
  await expect(page).toHaveURL(/#\/login$/);
});
