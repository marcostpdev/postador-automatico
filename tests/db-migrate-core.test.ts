import { describe, it, expect } from "vitest";
// @ts-ignore — núcleo em JavaScript compartilhado com o script de migração
import { TABLES, sameDatabase, describeDatabase } from "@/lib/db-migrate.mjs";

// Testes das peças puras do núcleo de migração (lib/db-migrate.mjs):
// a lista de tabelas/ordem de cópia e as comparações de URL que sustentam
// as travas de segurança (nunca vazar senha; nunca migrar para si mesmo).
describe("núcleo da migração: tabelas e URLs", () => {
  it("copia as 14 tabelas, pais antes dos filhos", () => {
    const names = TABLES.map((t: any) => t.name);
    expect(names).toHaveLength(14);
    expect(names[0]).toBe("settings");
    // page_group_pages depende de page_groups e pages
    expect(names.indexOf("page_groups")).toBeLessThan(names.indexOf("page_group_pages"));
    expect(names.indexOf("pages")).toBeLessThan(names.indexOf("page_group_pages"));
    // link_clicks depende de short_links; posts depende de pages
    expect(names.indexOf("short_links")).toBeLessThan(names.indexOf("link_clicks"));
    expect(names.indexOf("pages")).toBeLessThan(names.indexOf("posts"));
  });

  it("sameDatabase reconhece o mesmo banco mesmo com senha diferente", () => {
    const a = "postgresql://postgres:senha1@aws-0-us-east-2.pooler.supabase.com:6543/postgres";
    const b = "postgresql://postgres:senha2@aws-0-us-east-2.pooler.supabase.com:6543/postgres";
    expect(sameDatabase(a, b)).toBe(true);
  });

  it("sameDatabase diferencia host, porta, banco e usuário", () => {
    const base = "postgresql://postgres:s@host.exemplo.com:6543/postgres";
    expect(sameDatabase(base, "postgresql://postgres:s@outro.exemplo.com:6543/postgres")).toBe(false);
    expect(sameDatabase(base, "postgresql://postgres:s@host.exemplo.com:5432/postgres")).toBe(false);
    expect(sameDatabase(base, "postgresql://postgres:s@host.exemplo.com:6543/outro")).toBe(false);
    expect(sameDatabase(base, "postgresql://outro:s@host.exemplo.com:6543/postgres")).toBe(false);
  });

  it("sameDatabase trata a porta padrão 5432 como igual à omitida", () => {
    expect(
      sameDatabase("postgresql://u:s@h.exemplo.com/db", "postgresql://u:s@h.exemplo.com:5432/db")
    ).toBe(true);
  });

  it("describeDatabase nunca mostra a senha", () => {
    const out = describeDatabase(
      "postgresql://postgres:segredo-muito-secreto@aws-0.pooler.supabase.com:6543/postgres"
    );
    expect(out).not.toContain("segredo-muito-secreto");
    expect(out).toContain("postgres@aws-0.pooler.supabase.com:6543/postgres");
  });
});
