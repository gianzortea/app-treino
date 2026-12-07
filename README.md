# Ritmo

App pessoal de musculação em português, para Android e PC. HTML, CSS e módulos JavaScript sem dependências de execução. Três fichas editáveis de exemplo, sem histórico fictício.

## Instalação

![QR code para abrir o Ritmo no celular](Instalar.png)

No Android, abra [Ritmo](https://gianzortea.github.io/app-treino/) no Chrome. Espere **Pronto para usar offline** e use o menu ⋮ → Adicionar à tela inicial. Se o download for interrompido, acesse Ajustes → Instalação e uso offline → Verificar arquivos.

Desde a versão 1.5, o Ritmo procura versões novas ao abrir, ao voltar à tela, ao reconectar e a cada dois minutos enquanto visível. Depois do download verificado, aparece **Nova versão disponível** com **Atualizar** e **Depois**. O aviso aguarda a saída da tela do treino ou do editor. Para retomar, use **Ajustes → Procurar atualização**. O app também aplica a versão baixada ao fechar todas as janelas e reabrir. O aviso independe da sincronização de dados.

Se uma versão antiga pedir atualização ao sincronizar ou ler o QR, abra [Atualizar o Ritmo](https://gianzortea.github.io/app-treino/atualizar.html) com internet no mesmo navegador da instalação. Para a instalação local, use [Atualizar no localhost](http://localhost:8787/atualizar.html). Aguarde a confirmação e toque em **Abrir Ritmo atualizado**. Só é preciso gerar um novo convite se o celular estiver desconectado.

No Windows, com Node.js 24, abra **Iniciar.cmd**. O navegador abre em [localhost](http://localhost:8787). Mantenha a janela de comando aberta para usar OpenRouter. Em outros sistemas use `node server.mjs`. A versão publicada e localhost guardam dados separados, mesmo no mesmo PC.

### Lembretes no Android

Na primeira configuração, execute **Ativar lembretes.cmd** no PC com Node.js e GitHub CLI conectada ao repositório privado de dados. Autorize o utilitário oficial da Cloudflare na conta do plano Workers Free. O instalador publica o Worker e configura o acesso da família no repositório privado. Nas contas novas, pode ser preciso escolher um subdomínio gratuito em Workers & Pages e repetir a ativação.

No celular sincronizado, abra **Ajustes → Lembretes de treino**, marque os dias, escolha o horário e toque em **Ativar lembrete**. Permita as notificações e use **Enviar teste**. Cada aparelho tem sua própria agenda. O horário segue o fuso mostrado ao salvar. **Desativar** cancela a agenda desse aparelho.

O serviço verifica a agenda a cada minuto, guarda o destino de Web Push e envia um aviso genérico. A entrega depende da internet e das permissões do Android. O aparelho pode receber o aviso com o Ritmo fechado e o PC desligado. Consulte os [limites gratuitos da Cloudflare](https://developers.cloudflare.com/durable-objects/platform/pricing/).

### Vídeos do Instagram em exercícios próprios

Desde a versão 1.7, toque no exercício sem vídeo em **Hoje** ou **Exercícios** e escolha **Importar do Instagram**. Se a ficha tiver uma referência, use **Abrir no Instagram**. Quando o Instagram oferecer **Compartilhar → Baixar**, salve o vídeo e volte ao Ritmo. Toque em **Selecionar vídeo**, confira a prévia e escolha **Salvar offline**. Importe somente arquivos que você tem permissão de usar. O Ritmo não baixa vídeos diretamente de links.

O arquivo vale para todas as ocorrências do exercício neste aparelho. Para transferir só um vídeo, use **Salvar uma cópia** e selecione o arquivo no outro aparelho. Isso dispensa restaurar o backup ou desconectar a sincronização. O botão **Remover vídeo** libera espaço local sem alterar fichas, links ou registros.

## Treinos

Hoje mostra a próxima ficha e permite retomar uma sessão. Concluir marca o exercício. Em Detalhes, confirme as séries e cargas que deseja registrar. Descanso usa o relógio do aparelho, sem prometer alarmes em segundo plano. A duração é uma estimativa. Terminar parcial avança a sequência e registra pendências. Ajustar para hoje retira exercícios da sessão sem alterar a ficha. Treinos avulsos não avançam a sequência.

Para uma sequência personalizada, abra Fichas → Nova ficha → Sugestão local. Escolha as preferências, gere e revise as fichas. Ativar uma sequência substitui as fichas atuais, preservando as sessões. A sugestão local prioriza favoritos, vídeos e movimentos conhecidos. O catálogo usa categorias amplas de equipamentos. Exclua variações indisponíveis em Exercícios a evitar. Os exemplos e sugestões não substituem orientação profissional.

## Sincronização online opcional

O app abre imediatamente com os dados do aparelho. Para sincronizar entre PC e Android, exporte um backup das fichas existentes e conecte primeiro o PC. Escolha o endereço que pretende usar no PC, por exemplo localhost para usar o OpenRouter.

1. No PC, abra **Conectar → Configurar no PC**. Crie um token fine-grained exclusivo para o Ritmo. Em **Only select repositories**, marque apenas **gianzortea/app-treino-dados**. Em **Contents**, selecione **Read and write**. Não conceda outras permissões.
2. Cole o token e crie uma senha exclusiva de pelo menos 8 caracteres para o Ritmo. Guarde-a em um gerenciador de senhas. Aguarde **Sincronizado**. Se o PC já estiver sincronizado, mantenha o token restrito e a senha existentes.
3. No PC, abra **Sincronizado → Conectar celular**, confira o alcance do token no GitHub e selecione **Mostrar QR privado**.
4. No celular, abra **Conectar → Ler QR do PC** dentro do Ritmo. Permita a câmera, enquadre o código e digite a senha do Ritmo. Aguarde **Sincronizado**. Depois, o PC pode ficar desligado.

O convite é diferente do QR de instalação. É gerado no PC e lido no celular sem hospedagem, link ou serviço de leitura externo. Ele contém o mesmo token cifrado com AES-GCM. O app verifica o horário e aceita convites por dez minutos. Esse prazo não revoga cópias do token. Quem tiver uma cópia do QR e a senha pode recuperar a credencial fora do app. Mostre o QR pessoalmente e feche-o após a leitura. O Ritmo verifica a identidade e a privacidade do repositório, mas cabe a você verificar todas as permissões do token no GitHub.

Se o token vencer, use **Atualizar token** no PC e **Ler novo QR do PC** no celular. Em caso de perda de um aparelho ou exposição do convite, [revogue o token](https://github.com/settings/personal-access-tokens). Isso interrompe o acesso online de todos os aparelhos que o usam. A revogação não apaga cópias offline. As conexões antigas com tokens individuais continuam funcionando.

O app consulta o GitHub ao abrir, ao voltar à tela, ao reconectar e a cada dois minutos enquanto visível. Alterações locais aguardam cerca de quatro segundos. Durante o treino, a edição ou uma janela aberta, a verificação aguarda uma tela livre. Se fechar antes do envio, o app retoma na próxima abertura. Toque no indicador para verificar agora, renovar o acesso ou desconectar.

O arquivo criptografado leva fichas, sequência, preferências, cadastro de exercícios e sessões finalizadas. Registros com IDs diferentes são reunidos. Exclusões de fichas são propagadas entre aparelhos conectados. Quando duas alterações disputam o mesmo item, use **Revisar versões**. Rascunho, nomes dos perfis, treino aberto, chave OpenRouter e vídeos pessoais ficam locais. Os 64 vídeos do catálogo são baixados com o aplicativo.

Somente o repositório privado de dados recebe o arquivo, protegido com AES-GCM e senha derivada por PBKDF2. O GitHub mantém o histórico de versões. A senha não pode ser recuperada pelo GitHub. A chave e o acesso ficam no navegador para permitir sincronização automática. Use aparelhos e apps de confiança, pois sites na mesma origem compartilham permissões de armazenamento. O token e a chave de sincronização não entram no backup. O limite do arquivo remoto compactado e criptografado é de 950 KB. Em caso de erro, os dados locais continuam disponíveis.

### Corrigir a senha sem desconectar os aparelhos

No PC que já sincronizou, usando o mesmo navegador e endereço, abra **Sincronizado → Alterar senha**. Digite e confirme a nova senha de pelo menos oito caracteres. O olho mostra ou oculta cada campo. Use **Salvar nova senha** e aguarde **Senha alterada**. Não é necessário lembrar a senha anterior. Para uma conexão nova, gere outro QR e use a senha corrigida.

Os aparelhos que já têm o acesso salvo continuam sincronizando, inclusive se estavam offline durante a troca. Caso ainda usem uma versão anterior à 1.3, feche todas as janelas do Ritmo e reabra com internet. Não limpe os dados do navegador.

A primeira troca cria uma chave aleatória para os dados. O arquivo privado mantém uma cópia dessa chave protegida pela senha atual e outra pela chave original, para que instalações antigas possam migrar. A chave original continua capaz de abrir os dados se alguém tiver acesso ao arquivo criptografado. A troca corrige o acesso pelo app e não serve para revogar credenciais comprometidas. Em caso de exposição, revogue o token no GitHub.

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

As sete demonstrações incorporadas na versão 1.4 mantêm os identificadores originais. Os créditos também aparecem no player offline.

| Exercício | Fonte |
|---|---|
| Cadeira extensora | [Centers for Disease Control and Prevention, via Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Muscle_Strengthening_at_the_Gym_-_Leg_Extension.webm) |
| Cadeira abdutora e mesa flexora | Animações 3D originais criadas para o Ritmo |
| Agachamento sem carga | [Capt. Matthew Holfinger, DVIDS](https://www.dvidshub.net/video/548443/body-weight-squat) |
| Flexão de braços | [Cpl. David Delgadillo, DVIDS](https://www.dvidshub.net/video/590723/follow-me-fitness-normal-base-push-up) |
| Ponte no solo | [Petty Officer 2nd Class Robert Price, DVIDS](https://www.dvidshub.net/video/757660/one-minute-glute-bridge-challenge) |
| Prancha | [Staff Sgt. Randall Moose, DVIDS](https://www.dvidshub.net/video/825280/forearm-plank) |

As cinco gravações são obras federais em domínio público nos EUA. Os trechos foram selecionados, reenquadrados ou ajustados em brilho ou velocidade e convertidos para MP4 sem áudio. O material do CDC foi disponibilizado gratuitamente pela agência. O uso e os links não implicam endosso do CDC, ATSDR, HHS ou governo dos EUA ao Ritmo. Consulte as condições de uso do [CDC](https://www.cdc.gov/other/agencymaterials.html) e do [DVIDS](https://www.dvidshub.net/about/copyright).

The appearance of U.S. Department of War (DoW) visual information does not imply or constitute DoW endorsement.

O app inclui cópias locais de [qrcode-generator 2.0.4](https://www.npmjs.com/package/qrcode-generator/v/2.0.4) e [jsQR 1.4.0](https://www.npmjs.com/package/jsqr/v/1.4.0). As licenças ficam em `docs/vendor`.

[Workout Free Videos](https://github.com/namnq/workout-free-videos) fornece 57 vídeos sob CC0. As miniaturas foram extraídas dos vídeos. Nomes e orientações em português fazem parte deste app. A capa é uma ilustração fotográfica gerada por IA. Ícones [Lucide](https://lucide.dev/) e fonte [Manrope](https://fonts.google.com/specimen/Manrope). Licenças em docs.
