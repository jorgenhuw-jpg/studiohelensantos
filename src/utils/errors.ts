const MESSAGES: Array<[RegExp, string]> = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail antes de entrar.'],
  [/provider is not enabled/i, 'Este login social ainda não está habilitado no Supabase.'],
  [/unsupported provider/i, 'Provedor de login não suportado.'],
  [/user already registered/i, 'Já existe uma conta com este e-mail.'],
  [/password should be at least/i, 'A senha é muito curta.'],
  [/email address .* is invalid/i, 'E-mail inválido.'],
  [/for security purposes/i, 'Muitas tentativas. Aguarde alguns instantes e tente novamente.'],
  [/network request failed/i, 'Sem conexão com a internet. Verifique sua rede.'],
  [/fetch failed/i, 'Não foi possível conectar ao servidor. Tente novamente.'],
  [/auth session missing/i, 'Sessão expirada. Entre novamente.'],
  [/duplicate key value .*users_cpf_unique/i, 'Este CPF já está cadastrado.'],
  [/duplicate key value .*users_email_unique/i, 'Este e-mail já está cadastrado.'],
  [/passkey_disabled/i, 'Passkeys não estão habilitadas neste projeto.'],
  [/too_many_passkeys/i, 'Você atingiu o limite de chaves de acesso. Remova uma antes de cadastrar outra.'],
  [/webauthn_credential_exists/i, 'Esta chave de acesso já está cadastrada neste aparelho.'],
  [/webauthn_credential_not_found/i, 'Chave de acesso não encontrada. Cadastre novamente.'],
  [/webauthn_challenge_expired/i, 'A verificação expirou. Tente novamente.'],
  [/webauthn_verification_failed/i, 'Não foi possível validar a chave de acesso. Tente novamente.'],
  [/notallowed|not allowed|timed out/i, 'Operação cancelada ou tempo esgotado. Tente novamente.'],
  [/invalidstate/i, 'Esta chave de acesso já está cadastrada neste aparelho.'],
  [/notsupported|securityerror|secure context/i, 'Este navegador ou conexão não permite chaves de acesso. Use HTTPS ou o app instalado.'],
  [/error_ceremony_aborted/i, 'Operação cancelada.'],
  [/captcha/i, 'Verificação de segurança expirada ou inválida. Recarregue a página e tente novamente.'],
  [/cancelled by user/i, 'Operação cancelada.'],
  [/user cancelled/i, 'Operação cancelada.'],
];

function map(message: string): string {
  const found = MESSAGES.find(([pattern]) => pattern.test(message));
  return found ? found[1] : message;
}

export function getErrorMessage(
  error: unknown,
  fallback = 'Algo deu errado. Tente novamente.',
): string {
  if (!error) return fallback;

  if (typeof error === 'string') {
    const message = error.trim();
    return message ? map(message) : fallback;
  }

  if (error instanceof Error && error.message) {
    return map(error.message);
  }

  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return map(message);
  }

  return fallback;
}

/** Erros do Postgres chegam com `code`; 23505 = unique violation. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { code?: string; message?: string; details?: string };
  if (candidate.code !== '23505') return false;
  if (!constraint) return true;
  const haystack = `${candidate.message ?? ''} ${candidate.details ?? ''}`;
  return haystack.includes(constraint);
}
