import { redirect } from "next/navigation";

// O Guia mora agora na aba Guia de Configurações; esta rota antiga
// continua funcionando e só redireciona pra lá.
export default function Guia() {
  redirect("/configuracoes?aba=guia");
}
