import { describe, it, expect } from "vitest";
import { nextRepeat, planNextRepeat, isDue, nextSlot, nextGridSlot, nextGridSlotZoned } from "@/lib/schedule";

describe("agendamento e repetição", () => {
  it("calcula a próxima repetição somando os dias", () => {
    const d = new Date("2026-12-10T10:00:00");
    expect(nextRepeat(d, 7).toISOString()).toBe(new Date("2026-12-17T10:00:00").toISOString());
  });
  it("não repete sem intervalo ou depois do limite", () => {
    const d = new Date("2026-12-10T10:00:00");
    expect(planNextRepeat({ scheduledAt: d, everyDays: null })).toBeNull();
    expect(planNextRepeat({ scheduledAt: d, everyDays: 30, until: new Date("2026-12-20") })).toBeNull();
    expect(planNextRepeat({ scheduledAt: d, everyDays: 5, until: new Date("2026-12-20") })?.getDate()).toBe(15);
  });
  it("detecta post vencido", () => {
    const now = new Date("2026-12-10T12:00:00");
    expect(isDue(new Date("2026-12-10T11:59:00"), now)).toBe(true);
    expect(isDue(new Date("2026-12-10T12:01:00"), now)).toBe(false);
  });
  it("grade de horários: próximo horário livre", () => {
    const from = new Date("2026-12-10T10:00:00");
    const slot = nextSlot(["09:00", "12:30", "19:00"], from);
    expect(slot.getHours()).toBe(12); expect(slot.getMinutes()).toBe(30);
    const slot2 = nextSlot(["09:00"], new Date("2026-12-10T20:00:00"));
    expect(slot2.getDate()).toBe(11); expect(slot2.getHours()).toBe(9);
  });
});

describe("grade por página (nextGridSlot)", () => {
  // 2026-12-10 é quinta-feira (dia 4); 11 = sexta (5); 17 = quinta seguinte.
  it("slot hoje, mais tarde", () => {
    const from = new Date("2026-12-10T10:00:00");
    const slot = nextGridSlot({ "4": ["09:00", "19:00"] }, from);
    expect(slot.getDate()).toBe(10); expect(slot.getHours()).toBe(19); expect(slot.getMinutes()).toBe(0);
  });
  it("slot só amanhã", () => {
    const from = new Date("2026-12-10T10:00:00");
    const slot = nextGridSlot({ "5": ["09:00"] }, from);
    expect(slot.getDate()).toBe(11); expect(slot.getHours()).toBe(9);
  });
  it("slot só na semana seguinte", () => {
    const from = new Date("2026-12-10T10:00:00");
    const slot = nextGridSlot({ "4": ["08:00"] }, from);
    expect(slot.getDate()).toBe(17); expect(slot.getHours()).toBe(8);
  });
  it("sem slots, devolve o próprio instante", () => {
    const from = new Date("2026-12-10T10:00:00");
    expect(nextGridSlot({}, from).getTime()).toBe(from.getTime());
    expect(nextGridSlot({ "4": [] }, from).getTime()).toBe(from.getTime());
  });
});

describe("grade com fuso (nextGridSlotZoned)", () => {
  it("America/Sao_Paulo: segunda 09:00 local = 12:00Z", () => {
    const from = new Date("2026-12-07T11:00:00Z"); // segunda, 08:00 em SP
    const slot = nextGridSlotZoned({ "1": ["09:00"] }, from, "America/Sao_Paulo");
    expect(slot.toISOString()).toBe("2026-12-07T12:00:00.000Z");
  });
  it("Europe/Lisbon: segunda 09:00 local = 09:00Z no inverno", () => {
    const from = new Date("2026-12-07T08:00:00Z"); // segunda, 08:00 em Lisboa
    const slot = nextGridSlotZoned({ "1": ["09:00"] }, from, "Europe/Lisbon");
    expect(slot.toISOString()).toBe("2026-12-07T09:00:00.000Z");
  });
  it("Europe/Lisbon: depois do horário, vai para a semana seguinte", () => {
    const from = new Date("2026-12-07T10:00:00Z");
    const slot = nextGridSlotZoned({ "1": ["09:00"] }, from, "Europe/Lisbon");
    expect(slot.toISOString()).toBe("2026-12-14T09:00:00.000Z");
  });
  it("fuso inválido cai para nextGridSlot", () => {
    const from = new Date("2026-12-10T10:00:00");
    const slot = nextGridSlotZoned({ "4": ["19:00"] }, from, "Fuso/Invalido");
    expect(slot.getHours()).toBe(19);
  });
});
