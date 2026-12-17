# Giro

Diário musical para Android. Combine seu histórico exportado do Spotify com as escutas registradas pelo ListenBrainz e revisite artistas, faixas, álbuns e gêneros por dia, semana, mês ou ano.

## Giro 4.1 Teste

[Baixar APK de teste](downloads/Giro-4.1-teste.apk) · Android 8 ou superior

O pacote `fm.giro.personal.preview` usa assinatura de teste e instala ao lado do Giro 4. Mantenha a instalação anterior. Importe o ZIP e reconecte o ListenBrainz para ver seu histórico real. Versões anteriores sem exportador não conseguem transferir o perfil diretamente.

- **Biblioteca → Meu Giro** reúne o mapa por país e continente, oito conquistas, uma seleção para redescobrir músicas, o DNA anual, o tema AMOLED e o backup. Dados de exemplo e dados reais são separados.
- O mapa consulta até dez artistas por vez mediante ação do usuário. O país associado pelo MusicBrainz pode diferir do local de nascimento. A lista inclui países pequenos sem contorno no mapa simplificado. Base cartográfica de domínio público [Natural Earth](https://www.naturalearthdata.com/).
- O backup JSON sem criptografia contém dados pessoais, inclusive notas, referências a faixas, perfil, avaliações, favoritos, cápsulas e progresso. Guarde em local privado. A restauração substitui o perfil do modo correspondente após confirmação. Histórico completo, chat, chaves e conexões ficam de fora.
- A sincronização silenciosa do ListenBrainz é opcional. Quando ativada, o Android agenda consultas aproximadamente a cada hora em rede sem franquia e com bateria suficiente. A permissão de reinicialização mantém a agenda. O horário depende do sistema.
- **Seu universo → Previsões** compara janelas de 7, 30 e 90 dias. A cobertura indica dias com registros. **Idade musical** mantém até 5 mil datas localmente.
- Pergunte ao chat “Qual foi minha maior mudança de gosto?”, “Qual música representa cada ano?” ou “Crie uma playlist de 2022”. A seleção é local e não altera o Spotify.

Inclui as proteções do canal local da prévia 4.0.2. Houve relato de alerta de antivírus na versão 4.0.0. Esta compilação não passou por análise do Defender. Mantenha as proteções ativas e não instale arquivos sinalizados.

SHA-256 da prévia `20fd191c5b510ac173e971d33c1834f8839899b66681017799df74c2c9fbb304`

Para reproduzir a prévia com o SDK indicado em `build.sh`, execute `bash build-preview.sh`. O APK sai em `build/Giro-4.1-teste.apk`. Preserve a chave de teste e sua senha fora do repositório para atualizar a mesma instalação. Execute os testes com `node --test tests/*.test.cjs`.

## Histórico da versão 4.0.0

**Mantenha o Giro 3.2 instalado.** A chave de assinatura anterior não estava disponível. O Giro 4 usa outro pacote Android (`fm.giro.plus`) e abre ao lado do anterior. Importe novamente o ZIP e reconecte o ListenBrainz em Biblioteca. XP, favoritos, cápsulas, configurações e chaves do app antigo permanecem nele.

### Início → Seu universo

- DNA e personalidade musical, recordes, índice de obsessão, projeção de ranking para 90 dias e apostas nas próximas favoritas. As projeções usam o histórico recente e as classificações seguem regras locais.
- Idade média de faixas distintas com ano conhecido. No Android, consulte até dez por lote no MusicBrainz. A cobertura depende do catálogo e os resultados ficam na sessão.
- Escutas neste horário em outros anos, aniversários, eras automáticas, seleção da vida em texto compartilhável e antigas favoritas há pelo menos um ano sem tocar.
- Giro Roast, simulação sem um artista e relatório semanal. O início mostra avisos de aniversários e da semana concluída ao abrir o app. Não há notificações em segundo plano.

### Chat

Experimente “Gráfico de minutos por artista este mês” ou “Como seria sem SZA?”. Os gráficos usam rankings por artista, faixa, álbum ou gênero. Em **Memória**, ative o armazenamento local das últimas 20 mensagens de texto e de uma preferência. Experimente “Lembre que gosto de samba” e “Do que eu gosto?”. Desativar apaga os dados salvos da conversa.

### Jogos

Cinco modos com quatro dificuldades e XP. **Palavra musical** tem seis tentativas. **Em um segundo** usa dois ou mais arquivos de áudio escolhidos no aparelho, com até 40 MB cada. O nível Médio toca um segundo. **Disco ausente** usa seu histórico ou uma seleção de álbuns do MusicBrainz no Android. **Capa pixelada** aumenta a resolução a cada pista e exige capas disponíveis. **Verdade ou mentira** usa suas reproduções.

SHA-256 do APK `1ba98ca0f053b885affea5d2ad893eaceb860045615e9fdfc328a0251ec604ad`

## Novidades no Giro 3.2

- **Início** traz o ritmo de escuta, artistas em alta e acesso direto ao recap visual. Toque na data para ver o calendário de escutas. Selecione um dia com música para rever o resumo.
- **Busca** encontra artistas, músicas e álbuns em todo o histórico pela lupa ou com `Ctrl+K`. Em **Explorar**, ordene o ranking e filtre favoritos. No Android, filtre as reproduções pela origem.
- **Análise → Comparar** mostra quem subiu, caiu, entrou ou saiu do ranking. Alterne entre artistas, faixas e álbuns e entre minutos e reproduções. Em períodos parciais, confira o intervalo usado na comparação.
- **Recaps → Cápsula do Tempo → Minhas fases** mostra quem liderou cada mês. Escolha um ano, encontre descobertas e faixas que ficaram mais de 90 dias sem tocar, refaça a seleção ou guarde-a com uma mensagem.
- **Biblioteca → Meu espaço** reúne seu perfil local, um destaque fixado, os artistas da semana e uma prévia do texto para compartilhar. Dá para escrever uma opinião ao avaliar um álbum.
- **Chat offline** responde a perguntas como “Qual foi minha maior sequência de dias ouvindo música?” e “Qual foi meu mês recorde?”.
- **Sincronização** prioriza correspondências exatas quando há repetições próximas e reconhece uma escuta que volta com dados mais completos. A busca de capas também leva em conta edições deluxe e remasterizadas.

## Como escolher a dificuldade nos jogos da versão 3.2

Em **Jogos**, toque em **Escolher modo**, selecione o nível e toque em **Iniciar partida**. Cada jogo começa no **Médio** e lembra a última escolha neste dispositivo. O Blind Ranking mantém cinco posições nas categorias artistas, faixas e álbuns.

| Jogo | Fácil | Médio | Difícil | Impossível |
| --- | --- | --- | --- | --- |
| Artista secreto | Até 2 letras por palavra e 2 pistas | Iniciais e 2 pistas | Iniciais e 1 pista | Só iniciais |
| Mais ou menos | 5 vidas | 3 vidas | 2 vidas | 1 vida |
| Quiz musical e Qual veio depois? | Até 2 alternativas | Até 4 | Até 5 | Até 6 |
| Reconheça a capa | Inteira, até 2 opções | Inteira, até 4 | Recorte de 1,6×, até 5 | Recorte de 2,4×, até 6 |
| Memória musical | 3 pares | 4 ou 6 pares | 7 pares | 8 pares |
| Linha do tempo | Até 3 datas | Até 5 | Até 6 | Até 7 |
| Palpite de minutos | 30%, mínimo de 3 min | 18%, mínimo de 2 min | 8%, mínimo de 1 min | Minuto exato |
| Duelo de escutas | Diferenças grandes | Variadas | Próximas | As menores diferenças relativas |

Se houver poucas músicas, datas ou imagens disponíveis, as rodadas podem ter menos alternativas ou exigir um período maior. Experimente **Tudo**. O jogo de minutos descarta dias com durações ausentes.

## O que tem no Giro

- **Histórico combinado** para gráficos, rankings, recaps, jogos, chat e páginas de artistas, faixas e álbuns. A Biblioteca mostra o total por origem e a última sincronização. A faixa em andamento aparece separada quando o ListenBrainz a disponibiliza.
- **Cápsula do Tempo** com o mesmo dia em anos anteriores, marcos no seu ranking pessoal, faixas que saíram da sua rotação e artistas recém-descobertos. Guarde uma seleção musical e uma mensagem para reabrir em 7, 30, 90 ou 365 dias.
- **Recaps visuais** por dia, semana, mês e ano, com arquivo por calendário e compartilhamento de resumo.
- **Quinze jogos** baseados no histórico. Jogue Blind Ranking de artistas, faixas e álbuns, Quiz musical, Duelo de escutas, Reconheça a capa, Linha do tempo, Qual veio depois?, Memória musical, Palpite de minutos, Artista secreto e Mais ou menos, além dos cinco modos da versão 4. Há desafios de três períodos, XP, níveis e conquistas guardados no aparelho.
- **Chat musical** com perguntas em português sobre participação, tempo ouvido, horários, álbuns, comparações entre datas e mudanças de posição nos rankings. O modo offline interpreta as consultas com regras locais. No Android, o modo NVIDIA pode interpretar e redigir respostas usando os cálculos do Giro.
- **Artistas, faixas e álbuns** com participação no histórico, primeiras e últimas escutas, rankings, favoritos e reproduções individuais. Na Biblioteca, veja os álbuns que você avaliou.
- **Análise** com relógio de 24 horas, mapa semanal, evolução diária e acumulada, gráficos por gênero, participação por artista e médias por dia. Os indicadores de pulos, modo aleatório e escuta offline usam os registros que incluem esses campos.
- **Imagens** de vários catálogos com miniaturas e cache local no Android. As páginas dos itens mostram a fonte. Na falta de um retrato, o Giro pode usar uma capa identificada como tal. Quando a associação é incerta, mantém a ilustração com iniciais.

## Começar

1. Instale o APK em Android 8 ou superior com o Android System WebView atualizado.
2. Experimente com os dados de exemplo ou abra **Biblioteca → Selecionar arquivos**.
3. Selecione o ZIP exportado do Spotify ou os JSON de histórico comum ou estendido. O estendido inclui álbuns e indicadores de reprodução.

### Usar no navegador

Sirva a pasta `assets` com um servidor HTTP local. Na raiz do projeto, execute `python3 -m http.server 8000 --bind 127.0.0.1 --directory assets` e abra [o Giro local](http://127.0.0.1:8000/). Use um navegador atualizado com IndexedDB e suporte a `DecompressionStream("deflate-raw")` para ZIP compactado.

Use **Importar** para escolher os JSON ou um ZIP padrão sem senha. O limite no navegador é de 64 MiB por JSON e 256 MiB de JSON descompactado por ZIP. Para ZIP64 ou arquivos divididos, selecione os JSON extraídos. O histórico fica no IndexedDB do navegador nesse endereço. Se o navegador bloquear o armazenamento, os dados novos ficam apenas na aba atual. Mantenha os originais. As integrações de sincronização do ListenBrainz e Chat com NVIDIA estão no Android.

### Atualizar pelo ListenBrainz

1. No Android, abra **Biblioteca → ListenBrainz → Conectar Spotify no ListenBrainz**. Entre com sua conta MusicBrainz e autorize a importação de escutas do Spotify em [Serviços de música](https://listenbrainz.org/settings/music-services/). As escutas do perfil ficam públicas no ListenBrainz.
2. Volte ao Giro, digite o **nome de usuário do ListenBrainz** e toque em **Conectar e sincronizar**. O Giro lê o perfil público. Essa configuração dispensa uma chave de API, um Client ID e o envio do seu ZIP ao ListenBrainz.
3. Acompanhe os totais por origem ou use **Sincronizar agora**. O Giro consulta o serviço ao abrir e aproximadamente a cada minuto em primeiro plano. O registro pelo ListenBrainz pode demorar e depende da conexão entre os serviços. Com o app fechado, o ListenBrainz continua coletando as faixas que o Spotify disponibiliza. Ao voltar ao Giro, ele atualiza a biblioteca local.

A primeira busca parte de dois dias antes da última reprodução do arquivo. Sem arquivo, começa pelos últimos 30 dias. Para incluir escutas mais antigas ou que chegaram com atraso, abra **Como as escutas entram no histórico → Buscar todo o histórico do ListenBrainz**. A sincronização percorre páginas em lotes e pode continuar depois de uma interrupção. Apenas escutas identificadas como Spotify entram na conta. Confira o nome de usuário antes de conectar. **Desconectar** interrompe as consultas e mantém as escutas locais. **Apagar histórico** também desativa a sincronização. Essas ações preservam os dados no serviço externo.

**Biblioteca → Spotify** permite consultar diretamente até 50 reproduções recentes com um Client ID da Web API. Essa consulta opcional fica nessa aba. Para usá-la, cadastre `http://127.0.0.1:43827/callback` como URI de retorno e autorize a conta no navegador. [Política de desenvolvimento do Spotify](https://developer.spotify.com/policy)

### Retratos e capas

No APK, a busca usa TheAudioDB, Deezer, MusicBrainz, Cover Art Archive, Wikidata e Wikimedia Commons. O iTunes Search ajuda a identificar o álbum de faixas sem esse dado. Fanart.tv e Last.fm exigem chaves próprias em **Biblioteca → Imagens do catálogo → Chaves dos catálogos**. A chave premium da TheAudioDB é opcional. As chaves ficam criptografadas no aparelho. A versão HTML simples consulta a TheAudioDB e usa as imagens de demonstração.

As consultas de imagens usam nomes e identificadores do catálogo. Ao pausar a busca, o Android ainda pode mostrar imagens disponíveis no cache. A cobertura depende das fontes e das cotas. Toque em **Buscar imagem** na página de um item sem retrato ou capa para tentar de novo.

### Chat

No **Chat**, experimente “qual porcentagem dos meus streams foi de Beyoncé?” ou “como The Beatles subiu entre as semanas?”. Para comparar rankings de duas semanas específicas, informe duas datas com dia, mês e ano.

Para usar um modelo online no Android, abra **Chat → NVIDIA**, cole uma chave de API e marque **Usar NVIDIA nas respostas do Chat**. O modelo recomendado é `nvidia/nemotron-3.5-lightning-30b-a3b`. Atualizações do modelo padrão mantêm a chave já salva. **Testar conexão** faz uma consulta curta sem usar os dados do seu histórico. Em uma conversa online, o app envia a pergunta, um trecho da conversa e o resultado resumido usado na resposta. A chave fica criptografada no aparelho. [Obter chave de API no NVIDIA Build](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b)

## Como os números são calculados

- Cada reprodução do ListenBrainz tem uma identidade local baseada no horário e na faixa. A mesma escuta recebida outra vez mantém uma única entrada. Para combinar com o arquivo, o Giro procura uma correspondência pelo identificador Spotify e horário de término com tolerância de 12 segundos. Se faltar o identificador, usa artista, título e até 5 segundos de diferença. Para o histórico antigo com precisão de minuto, usa o mesmo minuto. Empates entre candidatos equivalentes ficam separados. Metadados divergentes ou horários muito distantes podem impedir a conciliação.
- O arquivo tem prioridade sobre a estimativa. Quando o ListenBrainz fornece apenas a duração de catálogo, o tempo pode incluir trechos que você pulou. O Giro sinaliza a estimativa e a substitui pelo tempo ouvido ao reconhecer o evento no arquivo. Sem duração, a escuta soma uma reprodução e nenhum minuto. A música em andamento só entra no histórico após o registro.
- A participação é a razão entre as reproduções ou o tempo ouvido do item e o total no recorte da pergunta.
- O relógio distribui os milissegundos por hora local, usando o fim e a duração registrada como estimativa de um intervalo contínuo.
- A primeira escuta é o registro mais antigo disponível no histórico combinado. Quando o MusicBrainz oferece uma data de lançamento completa e compatível, o Giro mostra a distância entre as duas datas.
- O [formato de exportação do Spotify](https://support.spotify.com/us/article/understanding-my-data/) traz reproduções individuais. Posições globais entre os primeiros ouvintes não estão incluídas.
- A busca inicial de fotos e metadados depende dos catálogos online e pode ser pausada na Biblioteca. Os dados de reprodução ficam no SQLite local. O Chat e os jogos de histórico usam os registros armazenados. O jogo de capas usa imagens que já podem ser carregadas.

## Referências

- [API de histórico e faixa em andamento do ListenBrainz](https://listenbrainz.readthedocs.io/en/latest/users/api/core.html) e [importador do Spotify](https://github.com/metabrainz/listenbrainz-server/blob/master/listenbrainz/listens_importer/spotify.py).
- Nostalgia e seleção para reabrir mais tarde inspiradas por [Time Capsule](https://newsroom.spotify.com/2020-09-28/spotifys-refreshed-time-capsule-playlist-gives-listeners-a-dose-of-nostalgia/), [Music Evolution](https://newsroom.spotify.com/2024-12-04/everything-you-need-to-know-about-your-music-evolution/) e [Playlist in a Bottle](https://newsroom.spotify.com/2025-01-07/your-playlist-in-a-bottle-is-ready-its-time-to-unlock-the-2024-playlist-you-created/).
- Resumos semanais para compartilhar e estatísticas por período inspirados por [Tunesimo](https://apps.apple.com/pt/app/tunesimo/id1638906106) e [rankings do stats.fm](https://support-new.stats.fm/hc/en-us/articles/59061649002265-Top-tracks-artists-and-albums).
- Redescoberta de faixas e artistas e coleção pessoal inspiradas por [ListenBrainz](https://listenbrainz.org/explore/) e pelas [coleções do MusicBrainz](https://musicbrainz.org/doc/Collections).

## Compilar

Instale JDK 17 ou 21, Android SDK Platform 35, Android SDK Build-Tools 35.0.0, Bash, Zip e OpenSSL. Defina `ANDROID_SDK_ROOT` para o caminho do SDK e execute o comando abaixo.

```bash
./build.sh
```

O APK assinado é gravado em `build/Giro.apk`. Para fazer atualizações com a mesma assinatura, mantenha a chave em local privado. O script aceita `GIRO_KEYSTORE`, `GIRO_KEY_PASSWORD_FILE` e `GIRO_KEY_ALIAS` para uma assinatura existente.

Os testes de lógica, jogos e importação no navegador usam `node --test tests/*.test.cjs`. A suíte em `tests/android/` usa JUnit 4.13.2 e Robolectric 4.14.1 com SDK 34 e respostas locais. Ela cobre migração, reimportação, escutas repetidas, duração, rastreamento da origem, falha de rede, paginação e escolha de retratos.

[Créditos dos retratos e da tipografia](CREDITOS.md)
