import { describe, it, expect } from "vitest";
import { normalizeUrl, needsSsl } from "@/lib/db";

// O app aceita qualquer Postgres via DATABASE_URL (Neon, Supabase, local).
// Estes testes cobrem os dois ajustes de compatibilidade da URL:
// remover o parâmetro "pgbouncer" (de outro cliente) e ligar o SSL
// quando o provedor exige TLS mas a URL não traz sslmode.
describe("DATABASE_URL: compatibilidade com poolers", () => {
  it("remove o parâmetro pgbouncer e mantém o resto da URL", () => {
    const out = normalizeUrl(
      "postgresql://postgres.ref:senha@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true"
    );
    expect(out).not.toContain("pgbouncer");
    expect(out).toContain("pooler.supabase.com:6543/postgres");
  });

  it("não mexe numa URL comum do Neon", () => {
    const url =
      "postgresql://usuario:senha@ep-exemplo.us-east-1.aws.neon.tech/banco?sslmode=require";
    expect(normalizeUrl(url)).toBe(url);
  });

  it("URL inválida volta como veio (o driver acusa o erro depois)", () => {
    expect(normalizeUrl("não é uma url")).toBe("não é uma url");
    expect(needsSsl("não é uma url")).toBe(false);
  });

  it("pooler do Supabase sem sslmode precisa de SSL", () => {
    expect(
      needsSsl("postgresql://postgres.ref:senha@aws-0-sa-east-1.pooler.supabase.com:6543/postgres")
    ).toBe(true);
  });

  it("conexão direta do Supabase (db.<ref>.supabase.co) também precisa", () => {
    expect(needsSsl("postgresql://postgres:senha@db.abcdefgh.supabase.co:5432/postgres")).toBe(true);
  });

  it("Supabase com sslmode explícito respeita a URL", () => {
    expect(
      needsSsl("postgresql://postgres:senha@db.abcdefgh.supabase.co:5432/postgres?sslmode=require")
    ).toBe(false);
  });

  it("Neon e Postgres local não forçam SSL por aqui", () => {
    expect(needsSsl("postgresql://u:s@ep-x.aws.neon.tech:5432/db?sslmode=require")).toBe(false);
    expect(needsSsl("postgresql://u:s@localhost:5432/db")).toBe(false);
    expect(needsSsl("postgresql://u:s@127.0.0.1:55432/db")).toBe(false);
  });
});
