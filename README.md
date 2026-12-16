# Giro

Diário musical para Android. Combine seu histórico exportado do Spotify com as escutas registradas pelo ListenBrainz e revisite artistas, faixas, álbuns e gêneros por dia, semana, mês ou ano.

[Baixar Giro 3.1.0 para Android](https://github.com/pilot22751/giro/raw/refs/tags/v3.1.0/downloads/Giro.apk)

## O que tem no Giro

- **Histórico combinado** para gráficos, rankings, recaps, jogos, chat e páginas de artistas, faixas e álbuns. A Biblioteca mostra o total por origem e a última sincronização. A faixa em andamento aparece separada quando o ListenBrainz a disponibiliza.
- **Cápsula do Tempo** com o mesmo dia em anos anteriores, marcos no seu ranking pessoal, faixas que saíram da sua rotação e artistas recém-descobertos. Guarde uma seleção musical e uma mensagem para reabrir em 7, 30 ou 90 dias.
- **Recaps visuais** por dia, semana, mês e ano, com arquivo por calendário e compartilhamento de resumo.
- **Oito jogos** baseados no histórico. Jogue Blind Ranking de artistas, faixas e álbuns, Quiz musical, Duelo de escutas, Reconheça a capa, Linha do tempo, Qual veio depois?, Memória musical e Palpite de minutos. Há desafios de três períodos, XP, níveis e conquistas guardados no aparelho.
- **Chat musical** com perguntas em português sobre participação, tempo ouvido, horários, álbuns, comparações entre datas e mudanças de posição nos rankings. O modo offline interpreta as consultas com regras locais. No Android, o modo NVIDIA pode interpretar e redigir respostas usando os cálculos do Giro.
- **Artistas, faixas e álbuns** com participação no histórico, primeiras e últimas escutas, rankings, favoritos e reproduções individuais. Na Biblioteca, veja os álbuns que você avaliou.
- **Análise** com relógio de 24 horas, mapa semanal, evolução diária e acumulada, gráficos por gênero, participação por artista e médias por dia. Os indicadores de pulos, modo aleatório e escuta offline usam os registros que incluem esses campos.
- **Imagens** de vários catálogos com miniaturas e cache local no Android. As páginas dos itens mostram a fonte. Na falta de um retrato, o Giro pode usar uma capa identificada como tal. Quando a associação é incerta, mantém a ilustração com iniciais.

## Começar

1. Instale o APK em Android 8 ou superior com o Android System WebView atualizado.
2. Experimente com os dados de exemplo ou abra **Biblioteca → Selecionar arquivos**.
3. Selecione o ZIP exportado do Spotify ou os JSON de histórico comum ou estendido. O estendido inclui álbuns e indicadores de reprodução.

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
- Nostalgia e seleção para reabrir mais tarde inspiradas por [Time Capsule](https://newsroom.spotify.com/2020-09-28/spotifys-refreshed-time-capsule-playlist-gives-listeners-a-dose-of-nostalgia/) e [Playlist in a Bottle](https://newsroom.spotify.com/2025-01-07/your-playlist-in-a-bottle-is-ready-its-time-to-unlock-the-2024-playlist-you-created/).
- Resumos semanais para compartilhar e estatísticas por período inspirados por [Tunesimo](https://apps.apple.com/pt/app/tunesimo/id1638906106) e [stats.fm](https://stats.fm/).
- Redescoberta de faixas e artistas e coleção pessoal inspiradas por [ListenBrainz](https://listenbrainz.org/explore/) e pelas [coleções do MusicBrainz](https://musicbrainz.org/doc/Collections).

## Compilar

Instale JDK 17 ou 21, Android SDK Platform 35, Android SDK Build-Tools 35.0.0, Bash, Zip e OpenSSL. Defina `ANDROID_SDK_ROOT` para o caminho do SDK e execute o comando abaixo.

```bash
./build.sh
```

O APK assinado é gravado em `build/Giro.apk`. Para fazer atualizações com a mesma assinatura, mantenha a chave em local privado. O script aceita `GIRO_KEYSTORE`, `GIRO_KEY_PASSWORD_FILE` e `GIRO_KEY_ALIAS` para uma assinatura existente.

Os testes dos jogos usam `node --test tests/*.test.cjs`. A suíte em `tests/android/ListenBrainzTest.java` usa JUnit 4.13.2 e Robolectric 4.14.1 com SDK 34 e respostas locais. Ela cobre migração, reimportação, escutas repetidas, duração, rastreamento da origem, falha de rede, paginação e escolha de retratos.

[Créditos dos retratos e da tipografia](CREDITOS.md)
