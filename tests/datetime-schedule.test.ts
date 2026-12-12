import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  parsePanelDateTime, panelInputToIso, pastScheduleError, toPanelInputValue,
  PAST_SCHEDULE_ERROR,
} from "@/lib/datetime";

// Regressão do bug de 2026-12-11: reagendar para 17:15 gravava 14:15 na
// fila, porque o horário sem fuso era lido como UTC pelo servidor.
describe("horário do painel é Brasília", () => {
  it("17:15 sem fuso é 17:15 em São Paulo (20:15Z), não 14:15", () => {
    const d = parsePanelDateTime("2026-12-11T17:15")!;
    expect(d.toISOString()).toBe("2026-12-11T20:15:00.000Z");
    expect(d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })).toBe("17:15");
  });

  it("ida e volta do campo de edição mantém 17:15", () => {
    expect(toPanelInputValue("2026-12-11T20:15:00.000Z")).toBe("2026-12-11T17:15");
    expect(panelInputToIso("2026-12-11T17:15")).toBe("2026-12-11T20:15:00.000Z");
    expect(toPanelInputValue(parsePanelDateTime("2026-12-11T17:15"))).toBe("2026-12-11T17:15");
  });

  it("ISO com fuso continua valendo pelo fuso informado", () => {
    expect(parsePanelDateTime("2026-12-11T17:15:00.000Z")!.toISOString()).toBe("2026-12-11T17:15:00.000Z");
    expect(parsePanelDateTime("2026-12-11T17:15:00-03:00")!.toISOString()).toBe("2026-12-11T20:15:00.000Z");
  });

  it("17:15 em outro fuso converte certo e a fila mostra em Brasília", () => {
    // 17:15 em Lisboa (inverno, UTC+0) = 17:15Z = 14:15 em Brasília.
    const lisboa = parsePanelDateTime("2026-12-11T17:15", "Europe/Lisbon")!;
    expect(lisboa.toISOString()).toBe("2026-12-11T17:15:00.000Z");
    expect(toPanelInputValue(lisboa)).toBe("2026-12-11T14:15");
    // 17:15 em Manaus (UTC-4) = 21:15Z = 18:15 em Brasília.
    const manaus = parsePanelDateTime("2026-12-11T17:15", "America/Manaus")!;
    expect(manaus.toISOString()).toBe("2026-12-11T21:15:00.000Z");
    expect(toPanelInputValue(manaus)).toBe("2026-12-11T18:15");
    // Fuso inválido cai para Brasília.
    expect(parsePanelDateTime("2026-12-11T17:15", "Fuso/Invalido")!.toISOString()).toBe("2026-12-11T20:15:00.000Z");
  });

  it("passado é recusado em qualquer fuso (compara o instante real)", () => {
    const now = new Date("2026-12-11T19:13:00.000Z"); // 16:13 em SP
    // 17:15 em Lisboa já passou (17:15Z < 19:13Z), embora 17:15 em Brasília não.
    expect(pastScheduleError(parsePanelDateTime("2026-12-11T17:15", "Europe/Lisbon"), now)).toBe(PAST_SCHEDULE_ERROR);
    expect(pastScheduleError(parsePanelDateTime("2026-12-11T17:15", "America/Sao_Paulo"), now)).toBeNull();
  });

  it("horário vencido é recusado e futuro próximo é aceito", () => {
    const now = new Date("2026-12-11T19:13:00.000Z"); // 16:13 em SP
    expect(pastScheduleError(parsePanelDateTime("2026-12-11T14:15"), now)).toBe(PAST_SCHEDULE_ERROR);
    expect(pastScheduleError(parsePanelDateTime("2026-12-11T17:15"), now)).toBeNull();
    expect(pastScheduleError(new Date(now.getTime() + 2 * 60000), now)).toBeNull();
  });
});

// --- API: reagendar/editar/agendar com banco falso ---
const publishPostsNowMock = vi.fn();
vi.mock("@/lib/robot", () => ({ publishPostsNow: (...args: any[]) => publishPostsNowMock(...args) }));
vi.mock("@/lib/auth", () => ({ requireAuth: async () => null, requireApiAuth: () => null }));

const h = vi.hoisted(() => {
  const state = { inserted: [] as any[], updated: [] as any[], nextId: 200 };
  const fakeDb = {
    insert: () => ({
      values: (v: any) => {
        state.inserted.push(v);
        const id = state.nextId++;
        return { returning: async () => [{ id }] };
      },
    }),
    select: () => {
      const chain: any = {
        from: () => chain, where: () => chain, orderBy: () => chain,
        limit: () => Promise.resolve([{ id: 1, status: "agendado" }]),
        then: (res: any, rej: any) => Promise.resolve([]).then(res, rej),
      };
      return chain;
    },
    update: () => ({
      set: (v: any) => {
        state.updated.push(v);
        return { where: async () => undefined };
      },
    }),
  };
  return { state, fakeDb };
});
vi.mock("@/lib/db", async () => {
  const schema = await import("@/lib/schema");
  return { getDb: () => h.fakeDb, schema };
});

import { POST as postsPOST } from "@/app/api/posts/route";
import { POST as bulkEditPOST } from "@/app/api/posts/bulk-edit/route";
import { PATCH as postPATCH } from "@/app/api/posts/[id]/route";

function req(body: any) {
  return new Request("https://app.exemplo.com/api/posts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
const futureInput = () => toPanelInputValue(new Date(Date.now() + 2 * 3600000));
const pastInput = () => toPanelInputValue(new Date(Date.now() - 3600000));

describe("API de agendar/reagendar", () => {
  beforeEach(() => {
    publishPostsNowMock.mockReset();
    publishPostsNowMock.mockResolvedValue({ published: 1, failed: 0, pending: 0, comments: 0, details: [] });
    h.state.inserted = [];
    h.state.updated = [];
  });

  it("reagendar lote para o horário digitado grava esse horário (sem -3h)", async () => {
    const nova = futureInput();
    const res = await bulkEditPOST(req({ ids: [1], scheduledAt: nova }));
    expect(res.status).toBe(200);
    expect(h.state.updated).toHaveLength(1);
    expect(toPanelInputValue(h.state.updated[0].scheduledAt)).toBe(nova);
  });

  it("reagendar lote para horário vencido é recusado e não grava", async () => {
    const res = await bulkEditPOST(req({ ids: [1], scheduledAt: pastInput() }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(PAST_SCHEDULE_ERROR);
    expect(h.state.updated).toHaveLength(0);
  });

  it("editar uma página para horário vencido é recusado; futuro próximo aceita", async () => {
    const bad = await postPATCH(req({ scheduledAt: pastInput() }), { params: Promise.resolve({ id: "1" }) });
    expect(bad.status).toBe(400);
    expect(h.state.updated).toHaveLength(0);

    const soon = new Date(Date.now() + 2 * 60000);
    const ok = await postPATCH(req({ scheduledAt: soon.toISOString() }), { params: Promise.resolve({ id: "1" }) });
    expect(ok.status).toBe(200);
    expect(new Date(h.state.updated[0].scheduledAt).getTime()).toBe(soon.getTime());
  });

  it("agendar no passado é recusado na API e não cria post", async () => {
    const res = await postsPOST(req({
      pageIds: [1], message: "Oi!",
      scheduledAt: new Date(Date.now() - 3600000).toISOString(),
    }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(PAST_SCHEDULE_ERROR);
    expect(h.state.inserted).toHaveLength(0);
  });

  it("agendar item (lote/CSV/compartilhar) vencido também é recusado sem criar nada", async () => {
    const res = await postsPOST(req({
      pageIds: [1],
      items: [
        { message: "Futuro", scheduledAt: new Date(Date.now() + 3600000).toISOString() },
        { message: "Vencido", scheduledAt: pastInput() },
      ],
    }));
    expect(res.status).toBe(400);
    expect(h.state.inserted).toHaveLength(0);
  });

  it("agendar futuro próximo é aceito e grava o horário digitado", async () => {
    const nova = futureInput();
    const res = await postsPOST(req({ pageIds: [1], message: "Oi!", scheduledAt: nova }));
    expect(res.status).toBe(200);
    expect(toPanelInputValue(h.state.inserted[0].scheduledAt)).toBe(nova);
  });

  it("Publicar Agora continua funcionando mesmo com horário vencido no payload", async () => {
    const res = await postsPOST(req({
      pageIds: [1], publishNow: true,
      items: [{ message: "Oi!", link: "https://exemplo.com", scheduledAt: pastInput() }],
    }));
    expect(res.status).toBe(200);
    expect(h.state.inserted).toHaveLength(1);
    expect(publishPostsNowMock).toHaveBeenCalledTimes(1);
  });
});

// Regressão 2026-12-11 20:58: digitou 21:15 para reagendar e o lote
// continuou 14:15 (Falha). Nenhum fuso do seletor transforma 21:15 em
// 14:15; o que acontecia era o fuso lembrado no navegador ler 21:15 em
// outro fuso, cair como vencido e o reagendamento não aplicar.
describe("reagendar 21:15 em Brasília", () => {
  it("21:15 digitado grava e mostra 21:15 em Brasília", () => {
    const iso = panelInputToIso("2026-12-11T21:15")!;
    expect(iso).toBe("2026-12-12T00:15:00.000Z");
    expect(toPanelInputValue(iso)).toBe("2026-12-11T21:15");
    expect(parsePanelDateTime(iso)!.toISOString()).toBe(iso);
  });

  it("21:15 lido em fuso a leste cairia vencido às 20:58 de Brasília", () => {
    const now = new Date("2026-12-11T23:58:00.000Z"); // 20:58 em SP
    expect(pastScheduleError(parsePanelDateTime("2026-12-11T21:15"), now)).toBeNull();
    expect(pastScheduleError(parsePanelDateTime("2026-12-11T21:15", "Europe/Madrid"), now)).toBe(PAST_SCHEDULE_ERROR);
  });
});
