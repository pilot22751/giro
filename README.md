# Giro

Diário musical para Android. Importe seu histórico do Spotify e revisite artistas, faixas, álbuns e gêneros por dia, semana, mês ou ano.

[Baixar Giro.apk](https://github.com/pilot22751/giro/raw/refs/tags/v2.0.0/downloads/Giro.apk)

## O que tem no Giro

- **Artistas e faixas** com participação no histórico, primeiras e últimas escutas, sequência de dias, gráficos, rankings e reproduções individuais.
- **Análise** com relógio de 24 horas, mapa semanal, evolução mensal, comparação com o período anterior, rankings e indicadores de pulos, modo aleatório e escuta offline quando disponíveis.
- **Recaps e quizzes** gerados pelos registros selecionados, com acesso a períodos antigos pelo calendário.
- **Chat musical** com perguntas em português sobre porcentagens, tempo ouvido, horários e comparações. O cálculo usa os arquivos importados no aparelho.
- **Catálogo** com informações do MusicBrainz e retratos licenciados do Wikimedia Commons. O Giro mostra as iniciais quando o catálogo não tem um retrato verificável e permite salvar gêneros por artista.

## Começar

1. Instale o APK em Android 8 ou superior.
2. Experimente com os dados de exemplo ou abra **Biblioteca → Selecionar arquivos**.
3. Selecione o ZIP exportado do Spotify ou os JSON de histórico comum ou estendido. O estendido inclui álbuns e indicadores de reprodução.

A aba **Biblioteca → Spotify** oferece consulta de escutas recentes com um Client ID da Web API. Cadastre `http://127.0.0.1:43827/callback` como URI de retorno e autorize a conta no navegador. Os dados da consulta ficam nessa aba. As estatísticas e os recaps usam os arquivos importados. [Política de desenvolvimento do Spotify](https://developer.spotify.com/policy)

Em **Chat → Configurar IA**, uma chave da API OpenAI permite ativar a interpretação opcional de perguntas. Essa opção pode incorrer em cobrança na conta da chave. A pergunta é enviada à OpenAI para gerar um plano de consulta. O cálculo é feito no aplicativo. A chave é armazenada com o Android Keystore.

## Como os números são calculados

- A participação é a razão entre as reproduções ou o tempo ouvido do item e o total no recorte da pergunta.
- O relógio distribui os milissegundos por hora local, usando o fim e a duração registrada como estimativa de um intervalo contínuo.
- A data da primeira escuta vem da exportação do usuário. Quando o MusicBrainz oferece uma data de lançamento completa e compatível, o Giro mostra a distância entre as duas datas.
- O [formato de exportação do Spotify](https://support.spotify.com/us/article/understanding-my-data/) traz reproduções individuais. Posições globais entre os primeiros ouvintes não estão incluídas.
- Fotos e metadados carregados do catálogo dependem de internet. Os dados de reprodução são mantidos no SQLite local.

## Compilar

Instale JDK 17 ou 21, Android SDK Platform 35, Android SDK Build-Tools 35.0.0, Bash, Zip e OpenSSL. Defina `ANDROID_SDK_ROOT` para o caminho do SDK e execute:

```bash
./build.sh
```

O APK assinado é gravado em `build/Giro.apk`. Para fazer atualizações com a mesma assinatura, mantenha a chave em local privado. O script aceita `GIRO_KEYSTORE`, `GIRO_KEY_PASSWORD_FILE` e `GIRO_KEY_ALIAS` para uma assinatura existente.

[Créditos dos retratos e da tipografia](CREDITOS.md)
