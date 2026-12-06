# Ritmo

App pessoal de musculação em português, para Android e PC. HTML, CSS e módulos JavaScript sem dependências de execução. Três fichas editáveis de exemplo, sem histórico fictício.

## Instalação

![QR code para abrir o Ritmo no celular](Instalar.png)

No Android, abra [Ritmo](https://gianzortea.github.io/app-treino/) no Chrome. Espere **Pronto para usar offline** e use o menu ⋮ → Adicionar à tela inicial. Se o download for interrompido, acesse Ajustes → Instalação e uso offline → Verificar arquivos. Feche todas as janelas e reabra para ativar atualizações.

No Windows, com Node.js 24, abra **Iniciar.cmd**. O navegador abre em [localhost](http://localhost:8787). Mantenha a janela de comando aberta para usar OpenRouter. Em outros sistemas use `node server.mjs`. A versão publicada e localhost guardam dados separados, mesmo no mesmo PC.

## Treinos

Hoje mostra a próxima ficha e permite retomar uma sessão. Concluir marca o exercício. Em Detalhes, confirme as séries e cargas que deseja registrar. Descanso usa o relógio do aparelho, sem prometer alarmes em segundo plano. A duração é uma estimativa. Terminar parcial avança a sequência e registra pendências. Ajustar para hoje retira exercícios da sessão sem alterar a ficha. Treinos avulsos não avançam a sequência.

Para uma sequência personalizada, abra Fichas → Nova ficha → Sugestão local. Escolha as preferências, gere e revise as fichas. Ativar uma sequência substitui as fichas atuais, preservando as sessões. A sugestão local prioriza favoritos, vídeos e movimentos conhecidos. O catálogo usa categorias amplas de equipamentos. Exclua variações indisponíveis em Exercícios a evitar. Os exemplos e sugestões não substituem orientação profissional.

## Sincronização online opcional

O app abre imediatamente com os dados do aparelho. Para sincronizar entre PC e Android, comece no aparelho que já tem as fichas desejadas. Exporte um backup antes de conectar.

1. Em **Conectar** ou **Ajustes → Sincronização online**, abra o link para criar um token fine-grained na conta dona do repositório. Use um token exclusivo por aparelho. Em **Only select repositories**, marque apenas **gianzortea/app-treino-dados**. Em **Contents**, selecione **Read and write**. Não conceda acesso a todos os repositórios.
2. Cole o token no Ritmo e crie uma senha longa e exclusiva para criptografar os dados. Guarde-a em um gerenciador de senhas. Essa senha não é a do GitHub. Aguarde **Sincronizado**.
3. Repita no segundo aparelho com outro token e a mesma senha. No PC, configure o endereço que pretende usar, por exemplo localhost para o OpenRouter.

O app consulta o GitHub ao abrir, ao voltar à tela, ao reconectar e a cada dois minutos enquanto visível. Alterações locais aguardam cerca de quatro segundos. Durante o treino, a edição ou uma janela aberta, a verificação aguarda uma tela livre. Se fechar antes do envio, o app retoma na próxima abertura. Toque no indicador para verificar agora, atualizar um token vencido ou desconectar. Para revogar acesso em um aparelho perdido, exclua seu token no GitHub.

O arquivo criptografado leva fichas, sequência, preferências, cadastro de exercícios e sessões finalizadas. Registros com IDs diferentes são reunidos. Exclusões de fichas são propagadas entre aparelhos conectados. Quando duas alterações disputam o mesmo item, use **Revisar versões**. Rascunho, nomes dos perfis, treino aberto, chave OpenRouter e vídeos pessoais ficam locais. Os 57 vídeos do catálogo são baixados com o aplicativo.

Somente o repositório privado de dados recebe o arquivo, protegido com AES-GCM e senha derivada por PBKDF2. O GitHub mantém o histórico de versões. A senha não pode ser recuperada pelo GitHub. A chave e o acesso ficam no navegador para permitir sincronização automática. Use aparelhos e apps de confiança, pois sites na mesma origem compartilham permissões de armazenamento. O token e a chave de sincronização não entram no backup. O limite do arquivo remoto compactado e criptografado é de 950 KB. Em caso de erro, os dados locais continuam disponíveis.

## Dados e cópias de segurança

Os dois perfis locais compartilham fichas, preferências e histórico, sem autenticação. Sem conectar a sincronização, os dados continuam apenas no aparelho. Para transferência manual, use Ajustes → Exportar e transfira o arquivo JSON de forma privada. Restaurar um backup desliga a sincronização no aparelho até que seja conectado novamente.

- **Fichas** leva as metas. Para exportar apenas uma, use o menu da ficha.
- **Fichas e registros** inclui sessões finalizadas e preferências. Na importação, escolha o que fazer com cada ficha e se quer adotar as preferências. Para reproduzir a ordem do PC, escolha Substituir sequência inteira. Registros já existentes são mantidos.
- **Backup completo** inclui rascunho, sessão em andamento e vídeos próprios. Restaurar substitui todos os dados após confirmação. MP4 e WebM até 20 MB por vídeo e 80 MB ao todo. Prefira MP4 H.264. Vídeos do catálogo vêm com o app.

Os arquivos não são criptografados. Guarde backups frequentes em local privado. Se mudar o domínio, a porta ou o navegador, transfira os dados por backup. Limpar dados do site pode apagar os registros. Apps no mesmo domínio compartilham a segurança da origem. Use apenas código confiável nesse domínio.

## OpenRouter no PC

Em Ajustes → OpenRouter, informe uma chave com limite de gastos ou configure a variável de ambiente `OPENROUTER_API_KEY` antes de iniciar. No Windows, a chave inserida no app é criptografada para o usuário atual pela DPAPI do sistema, em `%LOCALAPPDATA%\Ritmo\openrouter.dpapi`. Nos outros sistemas, prefira a variável de ambiente, pois o arquivo local é protegido apenas pelas permissões do usuário. Nunca salve a chave no repositório. O app não inclui a chave em backups. A variável de ambiente tem prioridade.

O serviço aceita chamadas apenas do endereço local. Escolha um modelo que ofereça saídas estruturadas. Cada geração requer confirmação do resumo enviado. O provedor pode cobrar e processa os dados exibidos. Exercícios próprios e nomes pessoais ficam fora da solicitação. Sem chave, rede ou resposta válida, use as sugestões locais.

## Desenvolvimento e publicação

- Execute `node --test test/*.test.mjs`.
- Após editar os arquivos estáticos, execute `node release.mjs` para atualizar os hashes do download offline. Confira com `node release.mjs --check`. Nunca coloque arquivos particulares em docs.
- Publique a pasta docs da branch main no GitHub Pages. Também pode copiar docs para um servidor estático HTTPS com os tipos MIME corretos. O serviço Node deve ficar restrito ao PC.
- O service worker verifica SHA-256 no download. Arquivos do app e dados pessoais ficam em bases IndexedDB separadas. Não depende do CacheStorage.

## Créditos

[Workout Free Videos](https://github.com/namnq/workout-free-videos) fornece 57 vídeos sob CC0. As miniaturas foram extraídas dos vídeos. Nomes e orientações em português fazem parte deste app. A capa é uma ilustração fotográfica gerada por IA. Ícones [Lucide](https://lucide.dev/) e fonte [Manrope](https://fonts.google.com/specimen/Manrope). Licenças em docs.
