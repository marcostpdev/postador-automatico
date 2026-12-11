import { sql } from "drizzle-orm";
import { getDb } from "./db";

// Colunas novas de posts (atraso/exclusão do 1º comentário) criadas de
// forma idempotente na primeira vez que o robô ou a rota de posts roda
// depois do deploy. Sem isso, o SELECT de posts inteiro quebraria até
// alguém rodar a migração/setup na mão — e a fila guardada não pode
// ficar refém disso. As mesmas colunas estão na migração Drizzle e no
// DDL de /api/setup; aqui é só a rede de segurança em tempo de execução.
const STATEMENTS = [
  "ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_delay_minutes integer",
  "ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_at timestamp",
  "ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_id text",
  "ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_delete_after_minutes integer",
  "ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_delete_at timestamp",
  "ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_deleted_at timestamp",
  "CREATE INDEX IF NOT EXISTS posts_status_first_comment_idx ON posts (status, first_comment_at)",
  "CREATE INDEX IF NOT EXISTS posts_first_comment_delete_idx ON posts (first_comment_delete_at)",
  // Expiração do acesso de cada conta (aviso dos ~60 dias).
  "ALTER TABLE accounts ADD COLUMN IF NOT EXISTS token_expires_at timestamp",
  "ALTER TABLE accounts ADD COLUMN IF NOT EXISTS token_never_expires boolean NOT NULL DEFAULT false",
];

let pending: Promise<void> | null = null;

export function ensurePostCommentColumns(): Promise<void> {
  if (!pending) {
    pending = (async () => {
      const db: any = getDb();
      // Banco falso dos testes não tem execute(): nada a garantir lá.
      if (typeof db.execute !== "function") return;
      for (const stmt of STATEMENTS) {
        await db.execute(sql.raw(stmt));
      }
    })().catch((e) => {
      // Falhou (banco fora do ar etc.): libera para tentar de novo na
      // próxima chamada em vez de guardar o erro para sempre.
      pending = null;
      throw e;
    });
  }
  return pending;
}
