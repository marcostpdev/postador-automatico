import { describe, expect, it } from "vitest";
import { TOAST_DURATION_MS, publishNowToastText, scheduledToastText } from "../lib/toast";

describe("toast de confirmação", () => {
  it("fica visível só ~1,5s", () => {
    expect(TOAST_DURATION_MS).toBe(1500);
  });

  it("texto do agendamento com a quantidade de posts", () => {
    expect(scheduledToastText(1)).toBe("✅ Post agendado com sucesso");
    expect(scheduledToastText(5)).toBe("✅ 5 posts agendados com sucesso");
  });

  it("Publicar Agora reflete o resultado real", () => {
    expect(publishNowToastText({ publishNow: { published: 1 } })).toBe("✅ Post publicado");
    expect(publishNowToastText({ publishNow: { published: 1, scheduledLater: 4 } }))
      .toBe("✅ Post publicado · 4 agendado(s) pelo intervalo");
    expect(publishNowToastText({ publishNow: { scheduledLater: 5 } }))
      .toBe("5 agendado(s) pelo intervalo");
    expect(publishNowToastText({ publishNow: { pending: 2 } }))
      .toBe("2 na fila para o próximo ciclo");
    expect(publishNowToastText({ created: [1] })).toBe("✅ Na fila para publicar agora");
  });

  it("falha nunca vira toast que some (fica no alerta fixo)", () => {
    expect(publishNowToastText({ publishNow: { published: 1, failed: 1 } })).toBeNull();
    expect(publishNowToastText({ publishNow: { failed: 2 } })).toBeNull();
    expect(publishNowToastText({ publishNow: {} })).toBeNull();
  });
});
