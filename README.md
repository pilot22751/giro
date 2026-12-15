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

A aba **Biblioteca → Spotify** oferece consulta de escutas recentes com um Client ID da Web API. Cadastre `http://127.0.0.1:43827/callback` como URI de retorno e autorize a conta no navegador. Os dados da consulta ficam nessa aba. As estatísticas e os recaps usam os arquivos importados. [Política de desenvolvimento do Spotify](https://developer.spotify.com/policy)

No **Chat**, experimente “qual porcentagem dos meus streams foi de Beyoncé?” ou “como The Beatles subiu entre as semanas?”. Para comparar rankings de duas semanas específicas, informe duas datas com dia, mês e ano.

Para usar um modelo online no Android, abra **Chat → NVIDIA**, cole uma chave de API e marque **Usar NVIDIA nas respostas do Chat**. O modelo recomendado é `nvidia/nemotron-3.5-lightning-30b-a3b`. Atualizações do modelo padrão mantêm a chave já salva. **Testar conexão** faz uma consulta curta sem usar os dados do seu histórico. Em uma conversa online, o app envia a pergunta, um trecho da conversa e o resultado resumido usado na resposta. A chave fica criptografada no aparelho. [Obter chave de API no NVIDIA Build](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b)

## Sincronização automática sem notificações (3.0.4)

1. Crie uma conta no ListenBrainz (MusicBrainz), abra https://listenbrainz.org/settings/music-services/ e conecte o Spotify.
2. No Giro, entre em Biblioteca → Sincronização automática, informe o nome de usuário ListenBrainz e toque em Vincular histórico.
3. O Giro consulta os últimos 7 dias inicialmente; depois consulta novas escutas, com sobreposição de 48 horas, ao abrir o aplicativo e a cada cinco minutos enquanto estiver visível. O ListenBrainz pode receber escutas mesmo com o Giro fechado.
4. O histórico do ListenBrainz é público. A integração lê somente o usuário selecionado e não pede token ou senha nem transmite os arquivos locais.
5. A contagem de reproduções inclui registros sincronizados. Os minutos reais de reprodução não são disponibilizados pelo importador Spotify do ListenBrainz; por isso entram como zero até serem substituídos por um registro compatível da exportação. Os gráficos e jogos de minutos representam apenas o tempo conhecido, não o total. A conciliação por faixa e horário é aproximada e pode deixar duplicatas em casos ambíguos.
6. Desconectar interrompe novas consultas; registros salvos permanecem. Se apagar o histórico sem desconectar, a sincronização poderá importar novamente escutas recentes. Use o mesmo usuário para evitar misturar históricos.

A versão não solicita acesso às notificações, acessibilidade, SMS ou chamadas. A compilação de prévia usa uma chave diferente da versão original; para atualizar uma instalação existente sem apagar dados, compile com a chave original privada. Não desative o Play Protect.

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
