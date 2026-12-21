# Chamô Admin (reconstrução)

Painel administrativo independente do app principal, ligado ao projeto Supabase `knnlrtnvvbzfmrtklsjf`.

## Segurança
- Front-end usa somente a chave pública/publishable do Supabase.
- Nunca inserir `service_role` no navegador.
- Login por Supabase Auth com e-mail e senha.
- Administradores adicionais entram por convite de um administrador ativo.
- O convite para novo e-mail exige confirmação por e-mail; a permissão só é ativada após o primeiro login confirmado.
- Autorização verificada no servidor pela tabela `chamo_admin_users`, não por metadados editáveis pelo usuário.
- Repasses manuais exigem comprovante/referência.
- A tela de armazenamento é somente leitura.

## Áreas
Visão geral, documentos/selfies, validação de veículos, contas, solicitações de serviços/corridas/entregas, financeiro, repasses manuais, suporte, armazenamento e gestão de administradores.

## Deploy
Arquivos estáticos. Não precisa de build. Publicar `index.html`, `app.js` e `styles.css` na raiz do projeto Vercel `chamo-admin`.
