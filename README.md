# Giro

Diário musical para Android. Importe seu histórico do Spotify e revisite artistas, faixas, álbuns e gêneros por dia, semana, mês ou ano.

[Baixar Giro 3.0.2 para Android](https://github.com/pilot22751/giro/raw/refs/tags/v3.0.2/downloads/Giro.apk)

## O que tem no Giro

- **Cápsula do Tempo** com o mesmo dia em anos anteriores, marcos no seu ranking pessoal, faixas que saíram da sua rotação e artistas recém-descobertos. Guarde uma seleção musical e uma mensagem para reabrir em 7, 30 ou 90 dias.
- **Recaps visuais** por dia, semana, mês e ano, com arquivo por calendário e compartilhamento de resumo.
- **Oito jogos** baseados no histórico. Jogue Blind Ranking de artistas, faixas e álbuns, Quiz musical, Duelo de escutas, Reconheça a capa, Linha do tempo, Qual veio depois?, Memória musical e Palpite de minutos. Há desafios de três períodos, XP, níveis e conquistas guardados no aparelho.
- **Chat musical** com perguntas em português sobre participação, tempo ouvido, horários, álbuns, comparações entre datas e mudanças de posição nos rankings. O modo offline interpreta as consultas com regras locais. No Android, o modo NVIDIA pode interpretar e redigir respostas usando os cálculos do Giro.
- **Artistas, faixas e álbuns** com participação no histórico, primeiras e últimas escutas, rankings, favoritos e reproduções individuais. Na Biblioteca, veja os álbuns que você avaliou.
- **Análise** com relógio de 24 horas, mapa semanal, evolução diária e acumulada, gráficos por gênero, participação por artista e médias por dia. Os indicadores de pulos, modo aleatório e escuta offline usam os registros que incluem esses campos.
- **Imagens** com capas do Cover Art Archive, metadados do MusicBrainz e Wikidata e retratos licenciados do Wikimedia Commons. O Giro gera miniaturas quando o catálogo não tem uma imagem verificável.

## Começar

1. Instale o APK em Android 8 ou superior com o Android System WebView atualizado.
2. Experimente com os dados de exemplo ou abra **Biblioteca → Selecionar arquivos**.
3. Selecione o ZIP exportado do Spotify ou os JSON de histórico comum ou estendido. O estendido inclui álbuns e indicadores de reprodução.

A aba **Biblioteca → Spotify** oferece consulta de escutas recentes com um Client ID da Web API. Cadastre `http://127.0.0.1:43827/callback` como URI de retorno e autorize a conta no navegador. Os dados da consulta ficam nessa aba e não são usados para métricas, conforme a política da Web API. Os gráficos usam os arquivos importados e, na versão experimental, as novas escutas observadas localmente pelo Android. [Política de desenvolvimento do Spotify](https://developer.spotify.com/policy)

No **Chat**, experimente “qual porcentagem dos meus streams foi de Beyoncé?” ou “como The Beatles subiu entre as semanas?”. Para comparar rankings de duas semanas específicas, informe duas datas com dia, mês e ano.

Para usar um modelo online no Android, abra **Chat → NVIDIA**, cole uma chave de API e marque **Usar NVIDIA nas respostas do Chat**. O modelo recomendado é `nvidia/nemotron-3.5-lightning-30b-a3b`. Atualizações do modelo padrão mantêm a chave já salva. **Testar conexão** faz uma consulta curta sem usar os dados do seu histórico. Em uma conversa online, o app envia a pergunta, um trecho da conversa e o resultado resumido usado na resposta. A chave fica criptografada no aparelho. [Obter chave de API no NVIDIA Build](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b)

## Registro automático local (experimental)

1. No Android, abra **Biblioteca → Registro automático no Android → Ativar registro**.
2. Na tela de configurações do sistema, autorize o acesso às notificações para Giro. Essa permissão é necessária para consultar as sessões de mídia ativas. O Giro não lê o texto de notificações nem grava áudio; observa apenas a sessão do Spotify.
3. Ouça uma música no Spotify no próprio aparelho por pelo menos 30 segundos e troque de faixa. As novas escutas serão salvas no SQLite e os gráficos são atualizados ao abrir o app ou em até 15 segundos com o Giro visível.
4. Para parar, desative o registro no Giro ou revogue a permissão no Android.

O tempo registrado é uma estimativa conservadora dos intervalos de reprodução observados pelo aparelho. O serviço não recupera escutas antigas, não acompanha necessariamente Spotify Connect, outras plataformas, podcasts ou aparelhos, e pode perder dados se o Android suspender ou matar o processo. Importações posteriores substituem registros locais quando a correspondência é inequívoca dentro das tolerâncias de tempo e duração; divergências podem exigir revisão manual. Não é uma contagem oficial de streams.

**Instalação da prévia:** o APK experimental gerado sem a chave original terá assinatura diferente e não atualizará a instalação existente. Não desinstale o Giro atual sem antes preservar seus arquivos de histórico e outros dados. Para uma atualização normal, compile com a chave privada original (não a publique no GitHub). A versão principal permanece intocada.

## Como os números são calculados

- A participação é a razão entre as reproduções ou o tempo ouvido do item e o total no recorte da pergunta.
- O relógio distribui os milissegundos por hora local, usando o fim e a duração registrada como estimativa de um intervalo contínuo.
- A data da primeira escuta vem da exportação do usuário. Quando o MusicBrainz oferece uma data de lançamento completa e compatível, o Giro mostra a distância entre as duas datas.
- O [formato de exportação do Spotify](https://support.spotify.com/us/article/understanding-my-data/) traz reproduções individuais. Posições globais entre os primeiros ouvintes não estão incluídas.
- A busca inicial de fotos e metadados depende dos catálogos online e pode ser pausada na Biblioteca. Os dados de reprodução ficam no SQLite local. O Chat e os jogos de histórico usam os registros armazenados. O jogo de capas usa imagens que já podem ser carregadas.

## Referências

- Nostalgia e seleção para reabrir mais tarde inspiradas por [Time Capsule](https://newsroom.spotify.com/2020-09-28/spotifys-refreshed-time-capsule-playlist-gives-listeners-a-dose-of-nostalgia/) e [Playlist in a Bottle](https://newsroom.spotify.com/2025-01-07/your-playlist-in-a-bottle-is-ready-its-time-to-unlock-the-2024-playlist-you-created/).
- Resumos semanais para compartilhar e estatísticas por período inspirados por [Tunesimo](https://apps.apple.com/pt/app/tunesimo/id1638906106) e [stats.fm](https://stats.fm/).
- Redescoberta de faixas e artistas e coleção pessoal inspiradas por [ListenBrainz](https://listenbrainz.org/explore/) e pelas [coleções do MusicBrainz](https://musicbrainz.org/doc/Collections).

## Compilar

Instale JDK 17 ou 21, Android SDK Platform 35, Android SDK Build-Tools 35.0.0, Bash, Zip e OpenSSL. Defina `ANDROID_SDK_ROOT` para o caminho do SDK e execute:

```bash
./build.sh
```

O APK assinado é gravado em `build/Giro.apk`. Para fazer atualizações com a mesma assinatura, mantenha a chave em local privado. O script aceita `GIRO_KEYSTORE`, `GIRO_KEY_PASSWORD_FILE` e `GIRO_KEY_ALIAS` para uma assinatura existente.

[Créditos dos retratos e da tipografia](CREDITOS.md)
