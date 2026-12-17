# Publicação npm com OIDC — SDK JS

O workflow `.github/workflows/publish.yml` valida PRs e `main`. A execução manual somente valida; não publica. `npm test` já executa o build pelo `pretest`, seguido pelos testes do loader com o runner nativo do Node. Não há nova dependência de testes.

A instalação usa `npm ci --legacy-peer-deps` para reproduzir o lockfile existente, que não inclui o peer webpack do `ts-loader`. O build deste pacote usa apenas `tsc`; nenhuma versão de dependência foi alterada para esta migração. Usar o mesmo parâmetro ao reproduzir a instalação localmente.

## Configuração inicial

Habilitar GitHub Actions em `mercadopago/sdk-js`, permitindo os quatro SHAs de actions oficiais declarados no workflow e usando runners hospedados pelo GitHub.

Quando a próxima versão estiver pronta, cadastrar um trusted publisher no npm para `@mercadopago/sdk-js`: organização `mercadopago`, repositório `sdk-js`, arquivo `publish.yml`, sem ambiente. Habilitar **Allow npm publish** para publicação direta. Não cadastrar token npm de escrita no GitHub.

A primeira publicação bem-sucedida precisa acontecer em até dois dias do cadastro da confiança. Caso a configuração expire, recriá-la perto da release. Depois de comprovar OIDC, revisar os consumidores de credenciais antigas antes de revogá-las e configurar o pacote para exigir 2FA e não aceitar tokens tradicionais.

## Release

1. Revisar e integrar a nova versão em `main`, mantendo `package.json` e `package-lock.json` consistentes. A versão `0.0.3` já foi publicada e não pode ser reutilizada.
2. Publicar uma GitHub Release no commit aprovado de `main`, com tag `<versão>` ou `v<versão>`. Marcar versões com sufixo como prerelease.
3. A Release dispara o fluxo completo: instalação pelo lockfile, build e testes, inspeção do pacote, publicação do mesmo tarball via OIDC e conferência da integridade e proveniência. Releases estáveis usam `latest`; prereleases usam `next`. Não há aprovação adicional de deployment.

Somente o job publicador recebe `id-token: write`; PRs não recebem essa permissão. As actions são fixadas por SHA. Não há cache de dependências nem credencial de checkout persistida. O job publicador não instala dependências do projeto nem executa seus scripts.

O pacote é criado **a partir da raiz**, após o build: suas entradas são `dist/index.js` e `dist/index.d.ts`. Isso difere do React, que publica seu diretório `dist/`. Os testes novos ficam excluídos do pacote por `.npmignore`; a documentação operacional fica em `.github/`, já excluído pela configuração existente.

O workflow valida versão, tag, vínculo do commit com o histórico de `main`, entradas públicas e integridade. Também rejeita versões existentes e arquivos de teste, configuração GitHub ou dependências dentro do pacote. Preservar as revisões da branch e o controle dos mantenedores sobre tags de release e alterações do workflow.

## Verificação e recuperação

Os testes usam um DOM controlado para verificar carregamento, reuso, chamadas concorrentes, SSR e propagação de erros. Eles não acessam o SDK remoto nem representam validação de checkout em um navegador real.

Builds, testes e `npm pack` não comprovam autorização OIDC. A comprovação exige uma publicação real de uma nova versão. O workflow confere a integridade SHA-512 publicada e a presença de proveniência; o tarball validado fica disponível no run por três dias.

Em caso de falha ou demora na confirmação, consultar primeiro a versão no registry. Se já existir, conferir integridade e proveniência no run original; não incrementar a versão nem repetir a publicação automaticamente. Se não existir, corrigir o problema e reexecutar o fluxo original da Release. O botão Run workflow continua sendo somente validação.

A GitHub Release passa a existir antes do pacote npm. Confirmar o sucesso no registry antes do comunicado aos integradores.

Este fluxo cobre o pacote npm `@mercadopago/sdk-js`, que carrega `https://sdk.mercadopago.com/js/v2`. A proveniência do loader não cobre o conteúdo remoto entregue nessa URL; o deploy desse bundle no Fury é separado.

Referência: [Trusted publishing for npm packages](https://docs.npmjs.com/trusted-publishers).
