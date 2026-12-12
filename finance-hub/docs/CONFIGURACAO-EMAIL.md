# Envio de convites por e-mail

O convite sempre gera um **link** (válido por 14 dias, só para o e-mail convidado). Opcionalmente, o app
pede ao **Supabase Auth** que envie um e-mail com um link de acesso: quem recebe entra (ou cria a conta)
e cai direto na página do convite. Nenhuma chave de serviço é usada.

## 1. SMTP próprio (obrigatório em produção)
O SMTP padrão do Supabase só entrega para os e-mails da equipe do projeto e tem limite baixo por hora.
Em **Authentication → Emails → SMTP Settings**, configure um provedor (Resend, Amazon SES, Brevo, etc.).

## 2. URLs de redirecionamento
Em **Authentication → URL Configuration**:
- *Site URL*: `https://seu-app.vercel.app`
- *Redirect URLs*: `https://seu-app.vercel.app/**`

## 3. Modelos de e-mail (para o link funcionar em qualquer aparelho)
Em **Authentication → Emails → Templates**, nos modelos **Magic Link** e **Confirm signup**, troque o link por:

```html
<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">Entrar no Finance Hub</a>
```

O app já envia `RedirectTo` como `https://seu-app.vercel.app/auth/callback?next=/convite/<token>`; a rota
`/auth/callback` valida o `token_hash` (`verifyOtp`) e abre o convite. Sem essa troca, o link padrão só
funciona no mesmo navegador que fez o pedido — nesse caso, use o link copiado.

Para a recuperação de senha, o modelo **Reset Password** pode usar o mesmo formato com `type=recovery`.

## Limitação
Este fluxo não pôde ser testado ponta a ponta no ambiente de desenvolvimento (sem Supabase/SMTP reais).
Se o envio falhar, a tela de convite mostra o motivo e mantém o link para copiar.
