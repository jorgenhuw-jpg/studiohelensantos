/**
 * Marca um login feito explicitamente nesta execução do app.
 *
 * O Supabase emite `SIGNED_IN` também ao restaurar a sessão do armazenamento,
 * então o evento sozinho não serve para diferenciar "acabei de entrar" de
 * "abri o app com a sessão salva". O desbloqueio biométrico usa esta marca para
 * não pedir a biometria imediatamente depois de um login por e-mail/senha.
 */
let freshLogin = false;

export function markFreshLogin(): void {
  freshLogin = true;
}

/** Consome a marca (retorna `true` apenas uma vez por login). */
export function consumeFreshLogin(): boolean {
  const value = freshLogin;
  freshLogin = false;
  return value;
}

/** Limpa a marca ao sair da conta. */
export function clearFreshLogin(): void {
  freshLogin = false;
}
