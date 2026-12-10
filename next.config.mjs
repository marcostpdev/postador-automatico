/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // A rota temporária da virada de banco aplica as migrations Drizzle em
  // tempo de execução: os arquivos SQL precisam entrar no pacote dela.
  outputFileTracingIncludes: {
    "/api/admin/migrate-db": ["./drizzle/**/*"],
  },
};
export default nextConfig;
